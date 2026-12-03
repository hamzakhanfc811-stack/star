import { supabase } from "../supabase.js";

/* =========================================================
   STAR SUPABASE SESSION PROTECTION
   ========================================================= */

let sessionRefreshPromise = null;

async function ensureValidSupabaseSession() {
  try {
    const {
      data: { session },
      error,
    } = await supabase.auth.getSession();

    if (error) {
      console.warn("STAR Supabase session check failed:", error);
      return null;
    }

    if (!session) return null;

    const expiresAt = Number(session.expires_at || 0) * 1000;
    const now = Date.now();
    const refreshBuffer = 60 * 1000;

    if (expiresAt > 0 && expiresAt - now > refreshBuffer) {
      return session;
    }

    if (!sessionRefreshPromise) {
      sessionRefreshPromise = supabase.auth
        .refreshSession()
        .then(({ data, error }) => {
          if (error) {
            console.warn("STAR Supabase token refresh failed:", error);
            return null;
          }

          return data?.session || null;
        })
        .catch((error) => {
          console.warn("STAR Supabase token refresh exception:", error);
          return null;
        })
        .finally(() => {
          sessionRefreshPromise = null;
        });
    }

    return await sessionRefreshPromise;
  } catch (error) {
    console.warn("STAR Supabase session protection failed:", error);
    return null;
  }
}

/* =========================================================
   FORMAT HELPERS
   ========================================================= */

function formatNumber(value) {
  const number = Number(value || 0);
  return Number.isFinite(number) ? number : 0;
}

function formatDuration(seconds) {
  const totalSeconds = Math.max(0, Math.round(Number(seconds || 0)));

  if (!Number.isFinite(totalSeconds)) return "00:00";

  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const remainder = totalSeconds % 60;

  if (hours > 0) {
    return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(
      2,
      "0"
    )}:${String(remainder).padStart(2, "0")}`;
  }

  return `${String(minutes).padStart(2, "0")}:${String(remainder).padStart(
    2,
    "0"
  )}`;
}

function formatViewCount(count) {
  const numeric = formatNumber(count);

  if (numeric >= 1000000) {
    return `${(numeric / 1000000).toFixed(1).replace(/\.0$/, "")}M views`;
  }

  if (numeric >= 1000) {
    return `${(numeric / 1000).toFixed(1).replace(/\.0$/, "")}K views`;
  }

  return `${numeric} views`;
}

function timeAgoFromDate(value) {
  if (!value) return "Just now";

  const then = new Date(value).getTime();
  if (Number.isNaN(then)) return "Just now";

  const diffMs = Math.max(0, Date.now() - then);
  const diffMinutes = Math.max(1, Math.round(diffMs / 60000));

  if (diffMinutes < 60) {
    return `${diffMinutes} minute${diffMinutes === 1 ? "" : "s"} ago`;
  }

  const diffHours = Math.round(diffMinutes / 60);

  if (diffHours < 24) {
    return `${diffHours} hour${diffHours === 1 ? "" : "s"} ago`;
  }

  const diffDays = Math.round(diffHours / 24);

  if (diffDays < 30) {
    return `${diffDays} day${diffDays === 1 ? "" : "s"} ago`;
  }

  const diffMonths = Math.round(diffDays / 30);
  return `${diffMonths} month${diffMonths === 1 ? "" : "s"} ago`;
}

/* =========================================================
   FETCH CATEGORIES
   ========================================================= */

export async function fetchCategories() {
  try {
    await ensureValidSupabaseSession();

    const { data, error } = await supabase
      .from("categories")
      .select("id, name")
      .order("name");

    if (error) throw error;
    if (!data || data.length === 0) return [];

    return data
      .filter((category) => category?.id && category?.name)
      .map((category) => ({
        id: category.id,
        name: category.name,
      }));
  } catch (error) {
    console.warn("STAR categories query failed:", error);
    return [];
  }
}

/* =========================================================
   NORMALIZE VIDEO
   ========================================================= */

export function normalizeVideoRecord(video) {
  const masterVideo = video || {};
  const channelRelation = masterVideo.channels || masterVideo.channel || null;
  const ownerProfileRelation =
    masterVideo.owner_profile || masterVideo.profile || null;

  const channelName =
    channelRelation?.name ||
    masterVideo.channel_name ||
    ownerProfileRelation?.full_name ||
    masterVideo.channelName ||
    "STAR Creator";

  const categoryName =
    masterVideo.categories?.name ||
    masterVideo.category ||
    "General";

  const categoryId =
    masterVideo.category_id ||
    masterVideo.categories?.id ||
    null;

  const thumbnail =
    masterVideo.thumbnail_url ||
    masterVideo.thumbnail ||
    "";

  const channelAvatar =
    channelRelation?.avatar_url ||
    ownerProfileRelation?.avatar_url ||
    masterVideo.channel_avatar_url ||
    masterVideo.channelAvatar ||
    masterVideo.avatar ||
    "";

  const playbackId =
    typeof masterVideo.mux_playback_id === "string" &&
    /^[A-Za-z0-9_-]+$/.test(masterVideo.mux_playback_id)
      ? masterVideo.mux_playback_id
      : "";

  const playbackUrl = playbackId
    ? `https://stream.mux.com/${playbackId}.m3u8`
    : "";

  return {
    ...masterVideo,
    id: masterVideo.id,
    title: masterVideo.title || "Untitled video",
    channelName,
    channel: channelName,
    thumbnail,
    thumbnailUrl: thumbnail,
    channelAvatar,
    avatar: channelAvatar,
    duration: Number(masterVideo.duration) || 0,
    durationFormatted: formatDuration(masterVideo.duration),
    views: formatViewCount(masterVideo.view_count),
    viewCount: formatNumber(masterVideo.view_count),
    timeAgo: timeAgoFromDate(
      masterVideo.published_at || masterVideo.created_at
    ),
    verified: Boolean(masterVideo.verified),
    description: masterVideo.description || "",
    isShort: Boolean(getExplicitVideoType(masterVideo)),
    category: categoryName,
    categoryId,
    videoUrl: playbackUrl,
    playbackUrl,
  };
}

/* =========================================================
   FETCH PUBLIC VIDEOS
   ========================================================= */

function getExplicitVideoType(video = {}) {
  const candidates = [
    video?.is_short,
    video?.isShort,
    video?.shorts,
    video?.short_form,
    video?.video_type,
    video?.content_type,
    video?.type,
  ];

  for (const candidate of candidates) {
    if (typeof candidate === "boolean") return candidate;

    if (typeof candidate === "string") {
      const normalized = candidate.trim().toLowerCase();

      if (["short", "shorts", "short-form"].includes(normalized)) {
        return true;
      }

      if (["long", "video", "regular", "long-form"].includes(normalized)) {
        return false;
      }
    }
  }

  return null;
}

function isShortVideo(video = {}) {
  const explicitType = getExplicitVideoType(video);
  if (explicitType !== null) return Boolean(explicitType);
  return false;
}

export async function fetchPublicVideos({
  limit = 24,
  categoryId = null,
  channelId = null,
  videoId = null,
  shortsOnly = false,
  excludeShorts = false,
} = {}) {
  try {
    await ensureValidSupabaseSession();

    let query = supabase
      .from("videos")
      .select(`
        *,
        channels:channel_id(
          id,
          name,
          avatar_url,
          handle,
          owner_user_id
        ),
        owner_profile:owner_user_id(
          id,
          full_name,
          avatar_url,
          username
        )
      `)
      .eq("visibility", "public")
      .in("status", ["ready", "published"])
      .neq("status", "deleted")
      .is("deleted_at", null)
      .not("mux_playback_id", "is", null)
      .neq("mux_playback_id", "")
      .order("published_at", {
        ascending: false,
        nullsFirst: false,
      })
      .limit(limit);

    if (categoryId) query = query.eq("category_id", categoryId);
    if (channelId) query = query.eq("channel_id", channelId);
    if (videoId) query = query.eq("id", videoId);

    const { data, error } = await query;

    if (error) {
      console.error("STAR public videos query failed:", error);
      throw error;
    }

    if (!data || data.length === 0) return [];

    let filtered = data;

    if (shortsOnly || excludeShorts) {
      filtered = filtered.filter((video) => {
        const matchesShorts = isShortVideo(video);
        return shortsOnly ? matchesShorts : !matchesShorts;
      });
    }

    return filtered.map(normalizeVideoRecord);
  } catch (error) {
    console.error("STAR public videos feed error:", error);
    throw error;
  }
}

/* =========================================================
   ILIKE ESCAPE HELPER
   ========================================================= */

function escapeIlikeValue(value) {
  return String(value || "")
    .replace(/\\/g, "\\\\")
    .replace(/%/g, "\\%")
    .replace(/_/g, "\\_");
}

/* =========================================================
   SEARCH SUGGESTIONS
   ========================================================= */

export async function fetchSearchSuggestions(searchQuery = "", limit = 8) {
  const trimmed = String(searchQuery || "").trim();

  const safeLimit = Math.max(1, Math.min(Number(limit) || 8, 20));

  if (!trimmed) return [];

  try {
    await ensureValidSupabaseSession();

    const escapedQuery = escapeIlikeValue(trimmed);
    const searchPattern = `%${escapedQuery}%`;

    const { data, error } = await supabase
      .from("videos")
      .select(`
        id,
        title,
        view_count,
        published_at,
        created_at,
        visibility,
        status,
        mux_playback_id
      `)
      .eq("visibility", "public")
      .in("status", ["ready", "published"])
      .neq("status", "deleted")
      .is("deleted_at", null)
      .not("mux_playback_id", "is", null)
      .neq("mux_playback_id", "")
      .ilike("title", searchPattern)
      .not("title", "is", null)
      .order("view_count", { ascending: false })
      .limit(Math.max(safeLimit * 5, 40));

    if (error) throw error;
    if (!data || data.length === 0) return [];

    const queryLower = trimmed.toLocaleLowerCase();
    const escapedRegexQuery = queryLower.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const wordRegex = new RegExp(`(?:^|\\s)${escapedRegexQuery}`, "i");

    const ranked = data
      .map((video) => {
        const title = String(video?.title || "").trim();
        if (!title) return null;

        const titleLower = title.toLocaleLowerCase();
        let relevance = 0;

        if (titleLower === queryLower) relevance = 100000;
        else if (titleLower.startsWith(queryLower)) relevance = 80000;
        else if (wordRegex.test(titleLower)) relevance = 70000;
        else if (titleLower.includes(queryLower)) relevance = 50000;

        const views = Number(video?.view_count || 0);

        const publishedTime = new Date(
          video?.published_at || video?.created_at || 0
        ).getTime();

        const ageDays =
          publishedTime > 0
            ? Math.max(0, (Date.now() - publishedTime) / 86400000)
            : 3650;

        const freshness = 1 / Math.pow(ageDays + 2, 0.35);
        const popularity = Math.log10(Math.max(1, views + 1)) * 1000;

        return {
          id: video.id,
          text: title,
          type: "video",
          score: relevance + popularity + freshness,
        };
      })
      .filter(Boolean)
      .sort((a, b) => b.score - a.score);

    const seen = new Set();
    const result = [];

    for (const item of ranked) {
      const key = item.text.toLocaleLowerCase();
      if (seen.has(key)) continue;

      seen.add(key);
      result.push({
        id: item.id,
        text: item.text,
        type: "video",
      });

      if (result.length >= safeLimit) break;
    }

    return result;
  } catch (error) {
    console.warn("STAR search suggestions failed:", error);
    return [];
  }
}

/* =========================================================
   TRENDING STAR CONTENT
   ========================================================= */

export async function fetchTrendingSearchSuggestions(limit = 24) {
  const safeLimit = Math.max(6, Math.min(Number(limit) || 24, 50));

  try {
    await ensureValidSupabaseSession();

    const { data, error } = await supabase
      .from("videos")
      .select(`
        id,
        title,
        view_count,
        published_at,
        created_at,
        visibility,
        status,
        mux_playback_id
      `)
      .eq("visibility", "public")
      .in("status", ["ready", "published"])
      .neq("status", "deleted")
      .is("deleted_at", null)
      .not("mux_playback_id", "is", null)
      .neq("mux_playback_id", "")
      .not("title", "is", null)
      .order("view_count", { ascending: false })
      .limit(Math.max(safeLimit * 2, 40));

    if (error) throw error;
    if (!data || data.length === 0) return [];

    const now = Date.now();

    const ranked = data
      .map((video) => {
        const title = String(video?.title || "").trim();
        if (!title) return null;

        const views = Number(video?.view_count || 0);

        const publishedTime = new Date(
          video?.published_at || video?.created_at || 0
        ).getTime();

        const ageDays =
          publishedTime > 0
            ? Math.max(0, (now - publishedTime) / 86400000)
            : 3650;

        const popularity = Math.log10(Math.max(1, views + 1));
        const freshness = 1 / Math.pow(ageDays + 2, 0.45);

        return {
          id: video.id,
          text: title,
          type: "video",
          score: popularity * freshness,
        };
      })
      .filter(Boolean)
      .sort((a, b) => b.score - a.score);

    const seen = new Set();

    return ranked
      .filter((item) => {
        const key = item.text.toLocaleLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .slice(0, safeLimit)
      .map((item) => ({
        id: item.id,
        text: item.text,
        type: "video",
      }));
  } catch (error) {
    console.warn("STAR trending content query failed:", error);
    return [];
  }
}

/* =========================================================
   RECENT SEARCHES
   ========================================================= */

const STAR_RECENT_SEARCHES_KEY = "star_recent_searches";

export function getRecentSearches(limit = 6) {
  try {
    if (typeof window === "undefined") return [];

    const stored = window.localStorage.getItem(STAR_RECENT_SEARCHES_KEY);
    if (!stored) return [];

    const parsed = JSON.parse(stored);
    if (!Array.isArray(parsed)) return [];

    return parsed
      .map((item) => String(item || "").trim())
      .filter(Boolean)
      .slice(0, limit);
  } catch (error) {
    console.warn("STAR recent searches read failed:", error);
    return [];
  }
}

export function saveRecentSearch(searchQuery, limit = 8) {
  const query = String(searchQuery || "").trim();
  if (!query) return;

  try {
    if (typeof window === "undefined") return;

    const current = getRecentSearches(limit);

    const filtered = current.filter(
      (item) => item.toLowerCase() !== query.toLowerCase()
    );

    const next = [query, ...filtered].slice(0, limit);

    window.localStorage.setItem(
      STAR_RECENT_SEARCHES_KEY,
      JSON.stringify(next)
    );
  } catch (error) {
    console.warn("STAR recent search save failed:", error);
  }
}

export function removeRecentSearch(searchQuery) {
  const query = String(searchQuery || "").trim();
  if (!query) return [];

  try {
    if (typeof window === "undefined") return [];

    const current = getRecentSearches();

    const next = current.filter(
      (item) => item.toLowerCase() !== query.toLowerCase()
    );

    window.localStorage.setItem(
      STAR_RECENT_SEARCHES_KEY,
      JSON.stringify(next)
    );

    return next;
  } catch (error) {
    console.warn("STAR recent search remove failed:", error);
    return [];
  }
}

export function clearRecentSearches() {
  try {
    if (typeof window === "undefined") return;
    window.localStorage.removeItem(STAR_RECENT_SEARCHES_KEY);
  } catch (error) {
    console.warn("STAR recent searches clear failed:", error);
  }
}

/* =========================================================
   SEARCH RESULTS
   ========================================================= */

export async function fetchSearchResults(searchQuery, limit = 12) {
  const trimmed = String(searchQuery || "").trim();
  if (!trimmed) return [];

  try {
    await ensureValidSupabaseSession();

    const { data: searchRows, error: searchError } =
      await supabase.rpc("search_star_videos", {
        search_text: trimmed,
        result_limit: limit,
      });

    if (searchError) throw searchError;
    if (!searchRows || searchRows.length === 0) return [];

    const ids = [
      ...new Set(
        searchRows
          .map((video) => video?.id)
          .filter((id) => typeof id === "string")
      ),
    ];

    if (ids.length === 0) return [];

    const { data: publicVideos, error: videosError } = await supabase
      .from("videos")
      .select(`
        id,
        title,
        description,
        duration,
        view_count,
        published_at,
        created_at,
        thumbnail_url,
        mux_playback_id,
        visibility,
        status,
        category_id,
        channel_id,
        owner_user_id,
        channels:channel_id(
          id,
          name,
          avatar_url,
          handle,
          owner_user_id
        ),
        owner_profile:owner_user_id(
          id,
          full_name,
          avatar_url,
          username
        )
      `)
      .in("id", ids)
      .eq("visibility", "public")
      .in("status", ["ready", "published"])
      .neq("status", "deleted")
      .is("deleted_at", null)
      .not("mux_playback_id", "is", null)
      .neq("mux_playback_id", "");

    if (videosError) throw videosError;

    const publicVideoMap = new Map(
      (publicVideos || []).map((video) => [video.id, video])
    );

    return ids
      .map((id) => publicVideoMap.get(id))
      .filter(Boolean)
      .map(normalizeVideoRecord);
  } catch (error) {
    console.error("STAR title search failed:", error);
    throw error;
  }
}

/* =========================================================
   CURRENT USER PROFILE
   ========================================================= */

export async function fetchProfileForCurrentUser() {
  try {
    await ensureValidSupabaseSession();

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) return null;

    const [{ data: profile, error: profileError }, { data: channel, error: channelError }] =
      await Promise.all([
        supabase
          .from("profiles")
          .select("id, full_name, username, avatar_url, bio, created_at")
          .eq("id", user.id)
          .maybeSingle(),
        supabase
          .from("channels")
          .select("id, name, handle, avatar_url")
          .eq("owner_user_id", user.id)
          .maybeSingle(),
      ]);

    if (profileError) throw profileError;
    if (channelError) throw channelError;

    const fallbackDisplayName =
      profile?.full_name ||
      channel?.name ||
      user.user_metadata?.full_name ||
      user.email?.split("@")[0] ||
      "STAR User";

    const fallbackHandle =
      profile?.username ||
      channel?.handle ||
      user.user_metadata?.username ||
      user.email?.split("@")[0] ||
      "";

    const fallbackAvatar =
      profile?.avatar_url ||
      channel?.avatar_url ||
      user.user_metadata?.avatar_url ||
      user.user_metadata?.avatar ||
      user.user_metadata?.picture ||
      "";

    const usernameText = fallbackHandle
      ? `@${String(fallbackHandle).replace(/^@/, "")}`
      : "";

    return {
      id: profile?.id || user.id,
      name: fallbackDisplayName,
      username: usernameText,
      avatar: fallbackAvatar,
      bio: profile?.bio || "",
      joined: profile?.created_at
        ? new Date(profile.created_at).toLocaleDateString("en-US", {
            month: "long",
            year: "numeric",
          })
        : "",
    };
  } catch (error) {
    console.warn("STAR profile lookup failed:", error);
    return null;
  }
}

export async function fetchLikedVideosForCurrentUser(limit = 100) {
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError) throw userError;
  if (!user) return [];

  const safeLimit = Math.max(1, Math.min(Number(limit) || 100, 500));

  const { data: likes, error: likesError } = await supabase
    .from("video_likes")
    .select("video_id, created_at")
    .eq("user_id", user.id)
    .eq("reaction", "like")
    .order("created_at", { ascending: false })
    .limit(safeLimit);

  if (likesError) throw likesError;

  const likeRows = likes || [];
  const videoIds = [
    ...new Set(likeRows.map((like) => like.video_id).filter(Boolean)),
  ];

  if (!videoIds.length) return [];

  const { data: videos, error: videosError } = await supabase
    .from("videos")
    .select(`
      *,
      channels:channel_id(
        id,
        name,
        avatar_url,
        handle,
        owner_user_id
      ),
      owner_profile:owner_user_id(
        id,
        full_name,
        avatar_url,
        username
      )
    `)
    .in("id", videoIds)
    .eq("visibility", "public")
    .in("status", ["ready", "published"])
    .not("mux_playback_id", "is", null)
    .neq("mux_playback_id", "");

  if (videosError) throw videosError;

  const videoById = new Map(
    (videos || []).map((video) => [video.id, video])
  );

  return likeRows
    .map((like) => {
      const video = videoById.get(like.video_id);
      if (!video) return null;

      return {
        ...normalizeVideoRecord(video),
        likedAt: like.created_at,
      };
    })
    .filter(Boolean);
}

export async function fetchVideoReactionForCurrentUser(videoId) {
  if (!videoId) return null;

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError) throw userError;
  if (!user) return null;

  const { data, error } = await supabase
    .from("video_likes")
    .select("reaction")
    .eq("video_id", videoId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (error) throw error;

  return data?.reaction || null;
}

export async function setVideoReactionForCurrentUser(videoId, reaction) {
  if (!videoId) {
    throw new Error("A video is required to save a reaction.");
  }

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError) throw userError;
  if (!user) throw new Error("Please sign in to react to this video.");

  if (reaction !== null && !["like", "dislike"].includes(reaction)) {
    throw new Error("This video reaction is not supported.");
  }

  const query = supabase.from("video_likes");

  const { error } = reaction
    ? await query.upsert(
        {
          video_id: videoId,
          user_id: user.id,
          reaction,
        },
        { onConflict: "video_id,user_id" }
      )
    : await query
        .delete()
        .eq("video_id", videoId)
        .eq("user_id", user.id);

  if (error) throw error;
}

export async function updateUserProfile({
  fullName,
  username,
  bio,
  avatarFile,
  avatarUrl,
}) {
  const nextFullName = String(fullName ?? "").trim();
  const nextUsername = String(username ?? "").trim().replace(/^@/, "");
  const nextBio = String(bio ?? "").trim();

  if (!nextFullName) throw new Error("Display name is required.");
  if (!nextUsername) throw new Error("Username is required.");

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    throw new Error("Please sign in to edit your STAR profile.");
  }

  let uploadedAvatarUrl = avatarUrl || null;

  if (avatarFile) {
    const safeName = (avatarFile.name || "profile-avatar")
      .replace(/\s+/g, "-")
      .replace(/[^a-zA-Z0-9._-]/g, "");

    const objectPath = `${user.id}/${Date.now()}-${safeName || "avatar"}`;

    const { error: uploadError } = await supabase.storage
      .from("avatars")
      .upload(objectPath, avatarFile, {
        upsert: true,
        contentType: avatarFile.type || "image/png",
      });

    if (uploadError) {
      throw new Error(
        uploadError.message || "Unable to upload your profile image."
      );
    }

    const { data: publicUrlData } = supabase.storage
      .from("avatars")
      .getPublicUrl(objectPath);

    uploadedAvatarUrl = publicUrlData?.publicUrl || uploadedAvatarUrl;
  }

  const [{ data: updatedProfile, error: profileError }, { data: channelData, error: channelLookupError }] =
    await Promise.all([
      supabase
        .from("profiles")
        .upsert(
          {
            id: user.id,
            full_name: nextFullName,
            username: nextUsername,
            bio: nextBio || null,
            avatar_url: uploadedAvatarUrl || null,
          },
          { onConflict: "id" }
        )
        .select("id, full_name, username, avatar_url, bio, created_at")
        .single(),
      supabase
        .from("channels")
        .select("id")
        .eq("owner_user_id", user.id)
        .maybeSingle(),
    ]);

  if (profileError) throw profileError;
  if (channelLookupError) throw channelLookupError;

  if (channelData) {
    const { error: channelUpdateError } = await supabase
      .from("channels")
      .update({
        name: nextFullName,
        handle: nextUsername,
        description: nextBio || null,
        avatar_url: uploadedAvatarUrl || null,
        updated_at: new Date().toISOString(),
      })
      .eq("owner_user_id", user.id);

    if (channelUpdateError) throw channelUpdateError;
  } else {
    const { error: channelInsertError } = await supabase
      .from("channels")
      .insert({
        owner_user_id: user.id,
        name: nextFullName,
        handle: nextUsername,
        description: nextBio || null,
        avatar_url: uploadedAvatarUrl || null,
      });

    if (channelInsertError) throw channelInsertError;
  }

  return {
    id: updatedProfile.id,
    name: updatedProfile.full_name || "STAR User",
    username: updatedProfile.username
      ? `@${updatedProfile.username}`
      : "@staruser",
    avatar: updatedProfile.avatar_url || "",
    bio: updatedProfile.bio || "",
    joined: updatedProfile.created_at
      ? new Date(updatedProfile.created_at).toLocaleDateString("en-US", {
          month: "long",
          year: "numeric",
        })
      : "",
  };
}

/* =========================================================
   USER VIDEOS
   ========================================================= */

export async function fetchUserVideosForProfile(userId) {
  if (!userId) return [];

  try {
    await ensureValidSupabaseSession();

    const { data, error } = await supabase
      .from("videos")
      .select(`
        id,
        title,
        description,
        duration,
        view_count,
        published_at,
        created_at,
        thumbnail_url,
        mux_playback_id,
        visibility,
        category_id,
        channel_id,
        owner_user_id,
        channels:channel_id(
          id,
          name,
          avatar_url,
          handle,
          owner_user_id
        ),
        owner_profile:owner_user_id(
          id,
          full_name,
          avatar_url,
          username
        )
      `)
      .eq("owner_user_id", userId)
      .eq("visibility", "public")
      .in("status", ["ready", "published"])
      .not("mux_playback_id", "is", null)
      .neq("mux_playback_id", "")
      .order("published_at", {
        ascending: false,
        nullsFirst: false,
      })
      .limit(12);

    if (error) throw error;
    if (!data || data.length === 0) return [];

    return data.map(normalizeVideoRecord);
  } catch (error) {
    console.warn("STAR user videos query failed:", error);
    throw error;
  }
}

/* =========================================================
   CHANNEL DATA
   ========================================================= */

function normalizeChannelRecord(data) {
  if (!data) return null;

  return {
    id: data.id,
    ownerUserId: data.owner_user_id,
    name: data.name || "STAR Creator",
    username: data.handle ? `@${data.handle}` : "",
    avatar: data.avatar_url || "",
    banner: data.banner_url || "",
    description: data.description || "",
    subscribers: Number(data.subscriber_count || 0).toLocaleString(),
    following: "—",
    videosCount: "—",
    country: "",
    joined: data.created_at
      ? `Joined ${new Date(data.created_at).toLocaleDateString("en-US", {
          month: "long",
          year: "numeric",
        })}`
      : "",
  };
}

export async function fetchPublicChannelById(channelId) {
  if (!channelId) return null;

  try {
    await ensureValidSupabaseSession();

    const { data, error } = await supabase
      .from("channels")
      .select(
        "id, owner_user_id, name, handle, description, avatar_url, banner_url, subscriber_count, created_at"
      )
      .eq("id", channelId)
      .maybeSingle();

    if (error) {
      console.warn("STAR public channel query failed:", error);
      throw error;
    }

    return normalizeChannelRecord(data);
  } catch (error) {
    console.warn("STAR public channel lookup failed:", error);
    throw error;
  }
}

export async function fetchChannelForCurrentUser() {
  try {
    await ensureValidSupabaseSession();

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) return null;

    const { data, error } = await supabase
      .from("channels")
      .select(
        "id, owner_user_id, name, handle, description, avatar_url, banner_url, subscriber_count, created_at"
      )
      .eq("owner_user_id", user.id)
      .maybeSingle();

    if (error) throw error;

    return normalizeChannelRecord(data);
  } catch (error) {
    console.warn("STAR channel lookup failed:", error);
    return null;
  }
}

export const CHANNEL_BANNER_MAX_FILE_SIZE = 8 * 1024 * 1024;

const CHANNEL_BANNER_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export function validateChannelBannerFile(file) {
  if (!file) return "Choose an image to upload.";

  if (!CHANNEL_BANNER_MIME_TYPES.has(file.type)) {
    return "Choose a JPEG, PNG, or WebP image.";
  }

  if (file.size > CHANNEL_BANNER_MAX_FILE_SIZE) {
    return "Banner images must be 8 MB or smaller.";
  }

  return "";
}

export const CHANNEL_AVATAR_MAX_FILE_SIZE = CHANNEL_BANNER_MAX_FILE_SIZE;

export function validateChannelAvatarFile(file) {
  if (!file) return "Choose an image to upload.";

  if (!CHANNEL_BANNER_MIME_TYPES.has(file.type)) {
    return "Choose a JPEG, PNG, or WebP image.";
  }

  if (file.size > CHANNEL_AVATAR_MAX_FILE_SIZE) {
    return "Logo images must be 8 MB or smaller.";
  }

  return "";
}

export async function updateChannelAvatarForCurrentUser(channelId, file) {
  if (!channelId) throw new Error("A channel is required.");

  const validationError = validateChannelAvatarFile(file);
  if (validationError) throw new Error(validationError);

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError) throw userError;
  if (!user) throw new Error("Please sign in to edit this channel.");

  const extensionByType = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
  };
  const randomId =
    typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const uploadedPath = `${user.id}/${channelId}/avatar-${randomId}.${extensionByType[file.type]}`;

  const { error: uploadError } = await supabase.storage
    .from("channel-banners")
    .upload(uploadedPath, file, {
      contentType: file.type,
      upsert: false,
    });

  if (uploadError) throw uploadError;

  const { data: publicUrlData } = supabase.storage
    .from("channel-banners")
    .getPublicUrl(uploadedPath);
  const avatarUrl = publicUrlData?.publicUrl || "";

  if (!avatarUrl) {
    throw new Error("Unable to create a public logo URL.");
  }

  const { data, error } = await supabase
    .from("channels")
    .update({
      avatar_url: avatarUrl,
      updated_at: new Date().toISOString(),
    })
    .eq("id", channelId)
    .eq("owner_user_id", user.id)
    .select("id, avatar_url")
    .maybeSingle();

  if (error) throw error;
  if (!data) throw new Error("You do not have permission to edit this channel.");

  return data.avatar_url || "";
}

export async function updateChannelBannerForCurrentUser(channelId, file = null) {
  if (!channelId) throw new Error("A channel is required.");

  if (file) {
    const validationError = validateChannelBannerFile(file);
    if (validationError) throw new Error(validationError);
  }

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError) throw userError;
  if (!user) throw new Error("Please sign in to edit this channel.");

  let uploadedPath = null;
  let bannerUrl = null;

  if (file) {
    const extensionByType = {
      "image/jpeg": "jpg",
      "image/png": "png",
      "image/webp": "webp",
    };
    const randomId =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

    uploadedPath = `${user.id}/${channelId}/${randomId}.${extensionByType[file.type]}`;

    const { error: uploadError } = await supabase.storage
      .from("channel-banners")
      .upload(uploadedPath, file, {
        contentType: file.type,
        upsert: false,
      });

    if (uploadError) throw uploadError;

    const { data: publicUrlData } = supabase.storage
      .from("channel-banners")
      .getPublicUrl(uploadedPath);
    bannerUrl = publicUrlData?.publicUrl || null;

    if (!bannerUrl) {
      await supabase.storage.from("channel-banners").remove([uploadedPath]);
      throw new Error("Unable to create a public banner URL.");
    }
  }

  try {
    const { data, error } = await supabase
      .from("channels")
      .update({
        banner_url: bannerUrl,
        updated_at: new Date().toISOString(),
      })
      .eq("id", channelId)
      .eq("owner_user_id", user.id)
      .select("id, banner_url")
      .maybeSingle();

    if (error) throw error;
    if (!data) throw new Error("You do not have permission to edit this channel.");

    return data.banner_url || "";
  } catch (error) {
    if (uploadedPath) {
      await supabase.storage.from("channel-banners").remove([uploadedPath]);
    }
    throw error;
  }
}

/* =========================================================
   CHANNEL SUBSCRIPTIONS
   ========================================================= */

async function getAuthenticatedUser() {
  await ensureValidSupabaseSession();

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error) throw error;

  if (!user) {
    throw new Error("Please sign in to manage subscriptions.");
  }

  return user;
}

export async function fetchChannelSubscriptionStatus(
  channelId,
  channelOwnerUserId
) {
  if (!channelId) {
    throw new Error("A channel is required.");
  }

  await ensureValidSupabaseSession();

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError) throw userError;

  const isOwner = Boolean(
    user && channelOwnerUserId && user.id === channelOwnerUserId
  );

  if (!user || isOwner) {
    return {
      isOwner,
      isSubscribed: false,
    };
  }

  const { data, error } = await supabase
    .from("subscriptions")
    .select("id")
    .eq("subscriber_user_id", user.id)
    .eq("channel_id", channelId)
    .maybeSingle();

  if (error) throw error;

  return {
    isOwner: false,
    isSubscribed: Boolean(data),
  };
}

export async function subscribeToChannel(channelId) {
  if (!channelId) {
    throw new Error("A channel is required.");
  }

  const user = await getAuthenticatedUser();

  const { data: channel, error: channelError } = await supabase
    .from("channels")
    .select("id, owner_user_id")
    .eq("id", channelId)
    .maybeSingle();

  if (channelError) throw channelError;

  if (!channel) {
    throw new Error("This channel is unavailable.");
  }

  if (channel.owner_user_id === user.id) {
    throw new Error("You cannot subscribe to your own channel.");
  }

  const { error } = await supabase
    .from("subscriptions")
    .insert({
      subscriber_user_id: user.id,
      channel_id: channelId,
    });

  // Unique constraint protects against duplicate subscriptions.
  if (error?.code === "23505") {
    return { subscribed: true };
  }

  if (error) throw error;

  return { subscribed: true };
}

export async function unsubscribeFromChannel(channelId) {
  if (!channelId) {
    throw new Error("A channel is required.");
  }

  const user = await getAuthenticatedUser();

  const { error } = await supabase
    .from("subscriptions")
    .delete()
    .eq("subscriber_user_id", user.id)
    .eq("channel_id", channelId);

  if (error) throw error;

  return { subscribed: false };
}