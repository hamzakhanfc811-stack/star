import { isSupabaseConfigured, supabase } from "../supabase.js";

const HISTORY_LIMIT = 100;
const VIDEO_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function getWatchHistoryKey(userId) {
  return `star-profile-watch-history:${userId}`;
}

function parseHistory(value, key) {
  if (!value) {
    return [];
  }

  try {
    const history = JSON.parse(value);
    return Array.isArray(history) ? history : [];
  } catch (error) {
    console.warn(`STAR could not read watch history (${key}):`, error);
    return [];
  }
}

function getWatchedAtTimestamp(video) {
  const timestamp = Date.parse(video?.watchedAt);
  return Number.isFinite(timestamp)
    ? timestamp
    : Number.NEGATIVE_INFINITY;
}

function deduplicateWatchHistory(history) {
  const latestByVideoId = new Map();

  for (const video of Array.isArray(history) ? history : []) {
    if (
      video?.id === undefined ||
      video?.id === null ||
      !String(video.id).trim()
    ) {
      continue;
    }

    const current = latestByVideoId.get(video.id);
    if (
      !current ||
      getWatchedAtTimestamp(video) > getWatchedAtTimestamp(current)
    ) {
      latestByVideoId.set(video.id, video);
    }
  }

  return [...latestByVideoId.values()].sort((left, right) => {
    const leftTimestamp = getWatchedAtTimestamp(left);
    const rightTimestamp = getWatchedAtTimestamp(right);

    if (leftTimestamp === rightTimestamp) {
      return 0;
    }

    return leftTimestamp > rightTimestamp ? -1 : 1;
  });
}

export function readWatchHistory(userId) {
  if (!userId) {
    return [];
  }

  const key = getWatchHistoryKey(userId);

  try {
    const stored = localStorage.getItem(key);
    if (stored !== null) {
      return deduplicateWatchHistory(parseHistory(stored, key));
    }

    return [];
  } catch (error) {
    console.error("STAR watch history storage error:", error);
    return [];
  }
}

export function recordWatchedVideo(video, userId) {
  if (!video?.id || !userId) {
    return [];
  }

  const key = getWatchHistoryKey(userId);
  const updatedVideo = {
    ...video,
    watchedAt: new Date().toISOString(),
  };
  const history = deduplicateWatchHistory([
    updatedVideo,
    ...readWatchHistory(userId).filter(
      (item) => item.id !== video.id
    ),
  ]).slice(0, HISTORY_LIMIT);

  try {
    localStorage.setItem(key, JSON.stringify(history));
  } catch (error) {
    console.error("STAR watch history storage error:", error);
  }

  return history;
}

async function backfillLocalWatchHistory(userId, history) {
  const localRecords = deduplicateWatchHistory(history).filter(
    (video) =>
      VIDEO_ID_PATTERN.test(video?.id || "") &&
      Number.isFinite(getWatchedAtTimestamp(video))
  );

  if (!localRecords.length) {
    return;
  }

  const videoIds = [...new Set(localRecords.map((video) => video.id))];
  const { data: existingRecords, error: existingError } = await supabase
    .from("watch_history")
    .select("video_id, watched_at")
    .eq("user_id", userId)
    .in("video_id", videoIds);

  if (existingError) {
    throw existingError;
  }

  const existingWatchedAtByVideoId = new Map(
    (existingRecords || []).map((record) => [record.video_id, record.watched_at])
  );

  const { data: existingVideos, error: videosError } = await supabase
    .from("videos")
    .select("id")
    .in("id", videoIds);

  if (videosError) {
    throw videosError;
  }

  const validVideoIds = new Set(
    (existingVideos || []).map((video) => video.id)
  );
  const records = localRecords
    .filter((video) => validVideoIds.has(video.id))
    .map((video) => {
      const localTimestamp = getWatchedAtTimestamp(video);
      const existingTimestamp = Date.parse(
        existingWatchedAtByVideoId.get(video.id) || ""
      );
      const watchedTimestamp = Number.isFinite(existingTimestamp)
        ? Math.max(localTimestamp, existingTimestamp)
        : localTimestamp;

      return {
        user_id: userId,
        video_id: video.id,
        watched_at: new Date(watchedTimestamp).toISOString(),
      };
    });

  if (!records.length) {
    return;
  }

  const { error: upsertError } = await supabase
    .from("watch_history")
    .upsert(records, {
      onConflict: "user_id,video_id",
    });

  if (upsertError) {
    throw upsertError;
  }
}

export async function fetchWatchHistoryForUser(userId) {
  const localHistory = readWatchHistory(userId);
  if (!userId || !isSupabaseConfigured) {
    return localHistory;
  }

  try {
    await backfillLocalWatchHistory(userId, localHistory);
  } catch (error) {
    console.error("STAR local watch history backfill failed:", error);
  }

  const { data, error } = await supabase
    .from("watch_history")
    .select(`
      watched_at,
      video:videos!watch_history_video_id_fkey(
        id,
        title,
        description,
        thumbnail_url,
        mux_playback_id,
        duration,
        is_short,
        channel_id,
        view_count,
        like_count,
        dislike_count,
        comment_count,
        published_at,
        created_at,
        channels:channels!videos_channel_id_fkey(id, name, avatar_url, handle)
      )
    `)
    .eq("user_id", userId)
    .order("watched_at", { ascending: false })
    .limit(HISTORY_LIMIT);

  if (error) {
    throw error;
  }

  const history = (data || [])
    .filter((record) => record.video?.id)
    .map(({ video, watched_at: watchedAt }) => {
      const channelName = video.channels?.name || "STAR Creator";
      const channelAvatar = video.channels?.avatar_url || "";

      return {
        ...video,
        thumbnail: video.thumbnail_url || "",
        thumbnailUrl: video.thumbnail_url || "",
        isShort: Boolean(video.is_short),
        channelName,
        channel: channelName,
        channelAvatar,
        avatar: channelAvatar,
        watchedAt,
      };
    });

  return history.length ? history : localHistory;
}

export async function persistWatchedVideo(video, userId) {
  if (!video?.id || !userId || !isSupabaseConfigured) {
    return;
  }

  const { error } = await supabase
    .from("watch_history")
    .upsert(
      {
        user_id: userId,
        video_id: video.id,
        watched_at: new Date().toISOString(),
      },
      { onConflict: "user_id,video_id" }
    );

  if (error) {
    throw error;
  }
}

export async function recordWatchHistoryForCurrentUser(video) {
  if (!video?.id) {
    return [];
  }

  const {
    data: { session },
    error: sessionError,
  } = await supabase.auth.getSession();

  if (sessionError) {
    throw sessionError;
  }

  const userId = session?.user?.id;
  if (!userId) {
    return [];
  }

  const history = recordWatchedVideo(video, userId);
  window.dispatchEvent(
    new CustomEvent("star:profile-history-updated", {
      detail: { userId, history },
    })
  );

  if (isSupabaseConfigured) {
    try {
      await persistWatchedVideo(video, userId);
    } catch (error) {
      console.error("STAR watch history sync failed:", error);
    }
  }

  return history;
}
