
import { supabase, isSupabaseConfigured } from "../supabase.js";

const VIEWER_KEY_STORAGE_KEY = "star.analytics.viewer-key.v1";
const HEARTBEAT_INTERVAL_MS = 12000;
const EVENT_RETRY_DELAYS_MS = [500, 1500];
const MAX_VIDEO_VIEW_IDS = 100;

const VALID_SOURCES = new Set([
  "feed",
  "search",
  "channel",
  "related",
  "external",
  "direct",
  "unknown",
]);

let telemetryQueue = Promise.resolve();
const viewCountListeners = new Set();

function createUUID() {
  if (typeof crypto === "undefined") return null;

  if (typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }

  if (typeof crypto.getRandomValues === "function") {
    const bytes = crypto.getRandomValues(new Uint8Array(16));

    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;

    const hex = [...bytes].map((byte) =>
      byte.toString(16).padStart(2, "0")
    ).join("");

    return [
      hex.slice(0, 8),
      hex.slice(8, 12),
      hex.slice(12, 16),
      hex.slice(16, 20),
      hex.slice(20),
    ].join("-");
  }

  return null;
}

async function getOrCreateViewerKey() {
  try {
    const storedKey = localStorage.getItem(
      VIEWER_KEY_STORAGE_KEY
    );

    if (
      typeof storedKey === "string" &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(storedKey)
    ) {
      return storedKey;
    }
  } catch {
    // Storage may be unavailable.
  }

  const viewerKey = createUUID();

  if (!viewerKey) {
    throw new Error("Browser UUID generation is unavailable.");
  }

  try {
    localStorage.setItem(
      VIEWER_KEY_STORAGE_KEY,
      viewerKey
    );
  } catch {
    console.warn(
      "[STAR ANALYTICS] Viewer key persistence failed."
    );
  }

  return viewerKey;
}

const viewerKeyPromise = getOrCreateViewerKey();

function getDeviceClass() {
  if (typeof navigator === "undefined") {
    return "unknown";
  }

  const userAgent = navigator.userAgent || "";
  const platform = navigator.platform || "";

  const mobileHint = navigator.userAgentData?.mobile;

  if (mobileHint === true) {
    return "mobile";
  }

  if (/ipad|tablet|playbook|silk/i.test(userAgent)) {
    return "tablet";
  }

  if (
    /macintosh|macintel/i.test(platform + " " + userAgent) &&
    navigator.maxTouchPoints > 1
  ) {
    return "tablet";
  }

  if (
    /android/i.test(userAgent) &&
    !/mobile/i.test(userAgent)
  ) {
    return "tablet";
  }

  if (
    /mobi|iphone|ipod|android|windows phone|iemobile/i.test(
      userAgent
    )
  ) {
    return "mobile";
  }

  if (userAgent || platform) {
    return "desktop";
  }

  return "unknown";
}

function normalizeSource(source) {
  return typeof source === "string" &&
    VALID_SOURCES.has(source)
    ? source
    : "unknown";
}

async function getErrorDetails(error) {
  const response = error?.context;
  let responseCode = null;

  if (response && typeof response.clone === "function") {
    try {
      const body = await response.clone().json();
      responseCode = body?.error?.code || body?.code || null;
    } catch {
      responseCode = null;
    }
  }

  return {
    status: response?.status || null,
    code: responseCode || error?.code || "request_failed",
    message: error?.message || "Analytics request failed.",
  };
}

function sendEvent(payload) {
  if (!isSupabaseConfigured) {
    return Promise.resolve();
  }

  telemetryQueue = telemetryQueue
    .then(async () => {
      for (
        let attempt = 0;
        ;
        attempt += 1
      ) {
        try {
          const { data, error } =
            await supabase.functions.invoke("analytics", {
              body: {
                action: "track",
                ...payload,
              },
            });

          if (error) {
            const details = await getErrorDetails(error);

            const retryable =
              details.status === null ||
              details.status === 408 ||
              details.status === 429 ||
              details.status >= 500;

            if (
              retryable &&
              attempt < EVENT_RETRY_DELAYS_MS.length
            ) {
              await new Promise((resolve) =>
                setTimeout(
                  resolve,
                  EVENT_RETRY_DELAYS_MS[attempt]
                )
              );
              continue;
            }

            console.warn(
              "[STAR ANALYTICS] Event was not accepted:",
              details
            );
            return;
          }

          if (data?.data?.accepted !== true) {
            console.warn(
              "[STAR ANALYTICS] Analytics service did not accept event:",
              payload.kind
            );
            return;
          }

          console.info("[STAR ANALYTICS] Event accepted:", {
            kind: payload.kind,
            qualifiedView: data?.data?.qualified_view === true,
            viewCounted: data?.data?.view_counted === true,
            watchTimeMs: data?.data?.watch_time_ms,
          });

          if (data?.data?.view_counted === true) {
            viewCountListeners.forEach((listener) => {
              listener(String(payload.videoId));
            });
          }

          return;
        } catch (error) {
          const details = await getErrorDetails(error);

          if (attempt < EVENT_RETRY_DELAYS_MS.length) {
            await new Promise((resolve) =>
              setTimeout(
                resolve,
                EVENT_RETRY_DELAYS_MS[attempt]
              )
            );
            continue;
          }

          console.warn(
            "[STAR ANALYTICS] Event request failed:",
            details
          );
          return;
        }
      }
    })
    .catch((error) => {
      console.warn(
        "[STAR ANALYTICS] Queue failed:",
        error
      );
    });

  return telemetryQueue;
}

export function subscribeToVideoViewChanges(listener) {
  if (typeof listener !== "function") {
    throw new TypeError("A video view change listener is required.");
  }

  viewCountListeners.add(listener);

  return () => {
    viewCountListeners.delete(listener);
  };
}

export async function fetchVideoViewCounts(
  videoIds,
  channelId = null
) {
  const ids = [
    ...new Set(
      (Array.isArray(videoIds) ? videoIds : [])
        .filter(
          (id) => typeof id === "string" && id.length > 0
        )
    ),
  ];

  if (ids.length > MAX_VIDEO_VIEW_IDS) {
    throw new Error(
      `At most ${MAX_VIDEO_VIEW_IDS} video IDs can be requested at once.`
    );
  }

  if (ids.length === 0 && !channelId) {
    return { counts: {}, channelViews: null };
  }

  if (!isSupabaseConfigured) {
    throw new Error("Supabase is not configured.");
  }

  const { data, error } = await supabase.functions.invoke(
    "analytics",
    {
      body: {
        action: "video_views",
        ...(ids.length ? { videoIds: ids } : {}),
        ...(channelId ? { channelId } : {}),
      },
    }
  );

  if (error) throw error;

  const result = data?.data;

  if (!result || !Array.isArray(result.video_views)) {
    throw new Error(
      "Analytics service returned invalid video view counts."
    );
  }

  const counts = {};

  result.video_views.forEach((row) => {
    if (
      typeof row?.video_id === "string" &&
      Number.isFinite(Number(row.views))
    ) {
      counts[row.video_id] = Math.max(
        0,
        Number(row.views)
      );
    }
  });

  return {
    counts,
    channelViews:
      result.channel_views == null
        ? null
        : Math.max(0, Number(result.channel_views) || 0),
  };
}

export function trackPlaybackStateChange(
  tracker,
  isPlaying,
  positionSeconds
) {
  if (!tracker) return;

  if (isPlaying) {
    tracker.play(positionSeconds);
  } else {
    tracker.pause(positionSeconds);
  }
}

export function createPlaybackTracker(
  videoId,
  source = "unknown"
) {
  if (!videoId || !isSupabaseConfigured) {
    return null;
  }

  const sessionId = createUUID();

  if (!sessionId) {
    console.warn(
      "[STAR ANALYTICS] Could not create playback session."
    );
    return null;
  }

  const normalizedSource = normalizeSource(source);
  const device = getDeviceClass();

  let started = false;
  let playing = false;
  let finished = false;
  let lastProgressAt = 0;
  let pendingPauseTimer = null;
  let pendingPausePosition = null;
  let pauseEnqueued = false;
  let eventQueue = Promise.resolve();

  const enqueue = (kind, positionSeconds) => {
    const positionMs = Number.isFinite(positionSeconds)
      ? Math.max(
          0,
          Math.min(
            86400000,
            Math.floor(positionSeconds * 1000)
          )
        )
      : 0;

    const eventId = createUUID();

    if (!eventId) return eventQueue;

    eventQueue = eventQueue.then(async () => {
      const viewerKey = await viewerKeyPromise;

      return sendEvent({
        kind,
        sessionId,
        eventId,
        videoId: String(videoId),
        viewerKey,
        positionMs,
        source: normalizedSource,
        device,
      });
    });

    return eventQueue;
  };

  const flushPendingPause = () => {
    if (pendingPauseTimer === null) return;

    clearTimeout(pendingPauseTimer);
    pendingPauseTimer = null;

    const position = pendingPausePosition;
    pendingPausePosition = null;

    enqueue("pause", position);
    pauseEnqueued = true;
  };

  return {
    play(positionSeconds) {
      if (finished || playing) return;

      flushPendingPause();
      playing = true;

      if (!started) {
        started = true;
        enqueue("start", positionSeconds);
      } else {
        enqueue("resume", positionSeconds);
        pauseEnqueued = false;
      }

      lastProgressAt = Date.now();
    },

    progress(positionSeconds) {
      if (
        finished ||
        !playing ||
        Date.now() - lastProgressAt < HEARTBEAT_INTERVAL_MS
      ) {
        return;
      }

      lastProgressAt = Date.now();
      enqueue("progress", positionSeconds);
    },

    pause(positionSeconds) {
      if (finished || !started || !playing) return;

      playing = false;
      pendingPausePosition = positionSeconds;

      pendingPauseTimer = setTimeout(() => {
        pendingPauseTimer = null;

        const pausePosition = pendingPausePosition;
        pendingPausePosition = null;

        if (!finished) {
          enqueue("pause", pausePosition);
          pauseEnqueued = true;
        }
      }, 250);
    },

    complete(positionSeconds) {
      if (finished || !started) return;

      if (pendingPauseTimer !== null) {
        clearTimeout(pendingPauseTimer);
        pendingPauseTimer = null;
        pendingPausePosition = null;
      } else if (!playing && pauseEnqueued) {
        enqueue("resume", positionSeconds);
        pauseEnqueued = false;
      } else if (!playing) {
        return;
      }

      finished = true;
      playing = false;
      enqueue("complete", positionSeconds);
    },

    dispose(positionSeconds) {
      if (finished) return;

      flushPendingPause();
      finished = true;

      if (started && playing) {
        playing = false;
        enqueue("pause", positionSeconds);
      }
    },
  };
}
