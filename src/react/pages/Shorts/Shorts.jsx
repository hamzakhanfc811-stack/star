import { useCallback, useEffect, useRef, useState } from "react";
import VideoPlayer from "../../components/VideoPlayer/VideoPlayer.jsx";
import { requireAuthentication } from "../../../lib/auth.js";
import { fetchPublicVideos } from "../../../lib/starData.js";
import {
  getShortChannels,
  getShortUser,
  getShortViewerState,
  setShortLike,
  setShortSubscription,
} from "./shortsData.js";
import {
  ShortsCommentsSheet,
  ShortsSaveSheet,
} from "./ShortsSheets.jsx";
import "./Shorts.css";

const VIDEO_SELECTOR = ".star-video-player-video";
const SWIPE_THRESHOLD = 65;
const NAVIGATION_LOCK_MS = 650;
const WHEEL_RESET_MS = 700;
const TAP_DELAY_MS = 260;
const TAP_SUPPRESSION_MS = 450;

function formatCount(value) {
  const count = Number(value);

  if (!Number.isFinite(count) || count <= 0) return "0";
  if (count >= 1_000_000) {
    return `${(count / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  }
  if (count >= 1_000) {
    return `${(count / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  }

  return new Intl.NumberFormat().format(count);
}

function getShortId(short, index) {
  return short?.id || short?.mux_playback_id || short?.playbackId || index;
}

function Icon({ name, size = 22 }) {
  const paths = {
    back: <path d="m15 18-6-6 6-6M9 12h11" />,
    search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>,
    more: <><circle cx="5" cy="12" r="1.5" /><circle cx="12" cy="12" r="1.5" /><circle cx="19" cy="12" r="1.5" /></>,
    play: <path d="m8 5 12 7-12 7V5Z" />,
    pause: <><path d="M8 5h3v14H8zM15 5h3v14h-3z" /></>,
    mute: <><path d="M11 5 6 9H3v6h3l5 4V5Z" /><path d="m16 9 5 6m0-6-5 6" /></>,
    volume: <><path d="M11 5 6 9H3v6h3l5 4V5Z" /><path d="M15 9a5 5 0 0 1 0 6m3-9a9 9 0 0 1 0 12" /></>,
    heart: <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z" />,
    comment: <path d="M20 11.5a7.5 7.5 0 0 1-8 7.5 8.7 8.7 0 0 1-3.5-.7L4 20l1.5-3.7A7.4 7.4 0 0 1 4 11.5 7.5 7.5 0 0 1 12 4a7.5 7.5 0 0 1 8 7.5Z" />,
    save: <path d="M6 4h12v17l-6-3.8L6 21V4Z" />,
    share: <><circle cx="18" cy="5" r="2.5" /><circle cx="6" cy="12" r="2.5" /><circle cx="18" cy="19" r="2.5" /><path d="m8.2 10.8 7.6-4.6m-7.6 6.8 7.6 4.6" /></>,
    create: <><path d="M12 5v14M5 12h14" /></>,
    close: <path d="m6 6 12 12M18 6 6 18" />,
  };
  const filled = name === "heart";

  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  );
}

function Shorts({ onBack }) {
  const [shorts, setShorts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeIndex, setActiveIndex] = useState(0);
  const [muted, setMuted] = useState(true);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLandscape, setIsLandscape] = useState(false);
  const [playbackUnavailable, setPlaybackUnavailable] = useState(false);
  const [retryToken, setRetryToken] = useState(0);
  const [viewerState, setViewerState] = useState({
    userId: null,
    liked: false,
    subscribed: false,
  });
  const [actionBusy, setActionBusy] = useState("");
  const [moreOpen, setMoreOpen] = useState(false);
  const [activeSheet, setActiveSheet] = useState("");
  const [shareFeedback, setShareFeedback] = useState("");
  const [heartVisible, setHeartVisible] = useState(false);

  const playerRef = useRef(null);
  const mainRef = useRef(null);
  const progressRef = useRef(null);
  const moreButtonRef = useRef(null);
  const moreMenuRef = useRef(null);
  const playbackPausedRef = useRef(false);
  const navigationLockRef = useRef(false);
  const navigationTimerRef = useRef(null);
  const wheelGestureRef = useRef(false);
  const wheelResetTimerRef = useRef(null);
  const touchStartRef = useRef(null);
  const suppressTapRef = useRef(false);
  const feedbackTimerRef = useRef(null);
  const heartTimerRef = useRef(null);
  const tapTimerRef = useRef(null);
  const tapSuppressionTimerRef = useRef(null);
  const initialShortIdRef = useRef(
    typeof window === "undefined"
      ? ""
      : new URLSearchParams(window.location.search).get("short") || ""
  );

  const activeShort = shorts[activeIndex] || null;
  const activeShortId = getShortId(activeShort, activeIndex);
  const activePlaybackId =
    activeShort?.mux_playback_id ||
    activeShort?.playbackId ||
    "";
  const channel = activeShort?.shortChannel || {};
  const channelName =
    channel.name ||
    activeShort?.channelName ||
    "STAR Creator";
  const channelHandle =
    channel.handle ||
    activeShort?.channelHandle ||
    activeShort?.handle ||
    "star";
  const channelAvatar =
    channel.avatar_url ||
    activeShort?.channelAvatar ||
    activeShort?.avatar_url ||
    activeShort?.avatar ||
    "";
  const isLiked = viewerState.liked;
  const isSubscribed = viewerState.subscribed;
  const likeCount = Number(
    activeShort?.like_count ??
      activeShort?.likes_count ??
      activeShort?.likes ??
      0
  ) || 0;
  const commentCount = Number(
    activeShort?.comment_count ??
      activeShort?.comments_count ??
      activeShort?.comments ??
      0
  ) || 0;

  const getVideo = useCallback(
    () => playerRef.current?.querySelector(VIDEO_SELECTOR) || null,
    []
  );

  const showFeedback = useCallback((message) => {
    setShareFeedback(message);
    window.clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = window.setTimeout(() => {
      setShareFeedback("");
    }, 2200);
  }, []);

  const togglePlayback = useCallback(() => {
    const video = getVideo();
    if (!video) return;

    if (video.paused) {
      playbackPausedRef.current = false;
      video.play().catch((error) => {
        console.warn("STAR Shorts playback could not start:", error);
        showFeedback("Playback could not start.");
      });
    } else {
      playbackPausedRef.current = true;
      video.pause();
    }
  }, [getVideo, showFeedback]);

  const retryPlayback = useCallback(() => {
    playbackPausedRef.current = false;
    setPlaybackUnavailable(false);
    setRetryToken((current) => current + 1);
  }, []);

  const navigate = useCallback((direction) => {
    if (navigationLockRef.current || activeSheet || moreOpen) return;

    setActiveIndex((currentIndex) => {
      const nextIndex = currentIndex + direction;
      if (nextIndex < 0 || nextIndex >= shorts.length) {
        return currentIndex;
      }

      playbackPausedRef.current = false;
      setMoreOpen(false);
      setHeartVisible(false);
      return nextIndex;
    });

    navigationLockRef.current = true;
    window.clearTimeout(navigationTimerRef.current);
    navigationTimerRef.current = window.setTimeout(() => {
      navigationLockRef.current = false;
    }, NAVIGATION_LOCK_MS);
  }, [activeSheet, moreOpen, shorts.length]);

  const goNext = useCallback(() => navigate(1), [navigate]);
  const goPrevious = useCallback(() => navigate(-1), [navigate]);

  const handleWheel = useCallback((event) => {
    event.preventDefault();
    if (Math.abs(event.deltaY) < 24) return;

    window.clearTimeout(wheelResetTimerRef.current);
    if (!wheelGestureRef.current) {
      wheelGestureRef.current = true;
      event.deltaY > 0 ? goNext() : goPrevious();
    }

    wheelResetTimerRef.current = window.setTimeout(() => {
      wheelGestureRef.current = false;
    }, WHEEL_RESET_MS);
  }, [goNext, goPrevious]);

  useEffect(() => {
    const main = mainRef.current;
    if (!main) return undefined;

    main.addEventListener("wheel", handleWheel, { passive: false });
    return () => main.removeEventListener("wheel", handleWheel);
  }, [handleWheel]);

  const handleTouchStart = useCallback((event) => {
    const target = event.target;
    const touch = event.touches[0];

    if (
      target instanceof Element &&
      target.closest(
        "button, a, input, textarea, .star-shorts-action-rail, .star-shorts-topbar, .star-shorts-more-menu, .star-shorts-bottom-info"
      )
    ) {
      touchStartRef.current = null;
      return;
    }

    if (event.touches.length !== 1 || !touch) {
      touchStartRef.current = null;
      return;
    }

    touchStartRef.current = {
      x: touch.clientX,
      y: touch.clientY,
    };
  }, []);

  const handleTouchEnd = useCallback((event) => {
    const start = touchStartRef.current;
    if (!start) return;

    const touch = event.changedTouches[0];
    touchStartRef.current = null;
    if (!touch) return;

    const deltaX = touch.clientX - start.x;
    const deltaY = touch.clientY - start.y;
    const isVerticalSwipe =
      Math.abs(deltaY) >= SWIPE_THRESHOLD &&
      Math.abs(deltaY) > Math.abs(deltaX) * 1.2;

    if (!isVerticalSwipe) return;

    suppressTapRef.current = true;
    window.clearTimeout(tapTimerRef.current);
    tapTimerRef.current = null;
    window.clearTimeout(tapSuppressionTimerRef.current);
    tapSuppressionTimerRef.current = window.setTimeout(() => {
      suppressTapRef.current = false;
    }, TAP_SUPPRESSION_MS);

    if (deltaY < 0) {
      goNext();
    } else {
      goPrevious();
    }
  }, [goNext, goPrevious]);

  const handleLike = useCallback(async (forceLiked = null) => {
    if (!activeShort?.id || actionBusy === "like") return;
    if (!await requireAuthentication()) return;

    setActionBusy("like");
    try {
      const user = await getShortUser();
      if (!user) {
        throw new Error("A signed-in user is required to like a Short.");
      }

      const nextLiked = forceLiked === null ? !viewerState.liked : forceLiked;
      if (nextLiked !== viewerState.liked) {
        await setShortLike(activeShort.id, user.id, nextLiked);
        setViewerState((current) => ({
          ...current,
          userId: user.id,
          liked: nextLiked,
        }));
      }
    } catch (error) {
      console.error("STAR Shorts like action failed:", error);
      showFeedback("Like couldn’t be updated. Please try again.");
    } finally {
      setActionBusy("");
    }
  }, [activeShort, actionBusy, showFeedback, viewerState.liked]);

  const handleSubscribe = useCallback(async () => {
    const channelId = activeShort?.channel_id;
    if (!channelId || actionBusy === "subscribe") return;
    if (!await requireAuthentication()) return;

    setActionBusy("subscribe");
    try {
      const user = await getShortUser();
      if (!user) {
        throw new Error("A signed-in user is required to subscribe.");
      }

      const nextSubscribed = !viewerState.subscribed;
      await setShortSubscription(channelId, user.id, nextSubscribed);
      setViewerState((current) => ({
        ...current,
        userId: user.id,
        subscribed: nextSubscribed,
      }));
    } catch (error) {
      console.error("STAR Shorts subscription action failed:", error);
      showFeedback("Subscription couldn’t be updated. Please try again.");
    } finally {
      setActionBusy("");
    }
  }, [actionBusy, activeShort, showFeedback, viewerState.subscribed]);

  const handleVideoTap = useCallback((event) => {
    const target = event.target;
    if (suppressTapRef.current) {
      suppressTapRef.current = false;
      window.clearTimeout(tapSuppressionTimerRef.current);
      return;
    }

    if (
      target instanceof Element &&
      target.closest("button, a")
    ) {
      return;
    }

    if (tapTimerRef.current) {
      window.clearTimeout(tapTimerRef.current);
      tapTimerRef.current = null;
      window.clearTimeout(heartTimerRef.current);
      setHeartVisible(true);
      heartTimerRef.current = window.setTimeout(() => {
        setHeartVisible(false);
      }, 850);
      handleLike(true);
      return;
    }

    tapTimerRef.current = window.setTimeout(() => {
      tapTimerRef.current = null;
      togglePlayback();
    }, TAP_DELAY_MS);
  }, [handleLike, togglePlayback]);

  const handleShare = useCallback(async () => {
    if (!activeShort) return;

    const shareUrl = new URL(window.location.href);
    if (activeShort.id) {
      shareUrl.searchParams.set("short", activeShort.id);
    }

    const shareData = {
      title: activeShort.title || "STAR Short",
      text: `Watch ${activeShort.title || "this Short"} on STAR`,
      url: shareUrl.href,
    };

    try {
      if (typeof navigator.share === "function") {
        await navigator.share(shareData);
        return;
      }

      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareData.url);
      } else {
        const input = document.createElement("textarea");
        input.value = shareData.url;
        input.setAttribute("readonly", "");
        input.style.position = "fixed";
        input.style.opacity = "0";
        document.body.append(input);
        input.select();
        const copied = document.execCommand("copy");
        input.remove();
        if (!copied) {
          throw new Error("Clipboard access is unavailable.");
        }
      }

      showFeedback("Short link copied.");
    } catch (error) {
      if (error?.name !== "AbortError") {
        console.error("STAR Shorts share failed:", error);
        showFeedback("This Short couldn’t be shared.");
      }
    }
  }, [activeShort, showFeedback]);

  const openCreate = useCallback(async () => {
  if (!await requireAuthentication()) {
    return;
  }

  window.dispatchEvent(new CustomEvent("star:open-create"));
}, []);
  const openSearch = useCallback(() => {
    window.dispatchEvent(
      new CustomEvent("star:search", { detail: { query: "" } })
    );
  }, []);

  const openMenuOption = useCallback((action) => {
    setMoreOpen(false);

    if (action === "share") {
      handleShare();
    } else if (action === "save") {
      requireAuthentication().then((authenticated) => {
        if (authenticated) {
          setActiveSheet("save");
        }
      });
    } else if (action === "create") {
      openCreate();
    } else if (action === "back") {
      onBack?.();
    }
  }, [handleShare, onBack, openCreate]);

  useEffect(() => {
    if (!moreOpen) return undefined;

    const closeOnOutsidePointer = (event) => {
      if (
        moreMenuRef.current?.contains(event.target) ||
        moreButtonRef.current?.contains(event.target)
      ) {
        return;
      }

      setMoreOpen(false);
    };

    document.addEventListener("pointerdown", closeOnOutsidePointer);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsidePointer);
    };
  }, [moreOpen]);

  useEffect(() => {
    let mounted = true;

    const loadShorts = async () => {
      try {
        setLoading(true);
        let data = await fetchPublicVideos({
          limit: 20,
          shortsOnly: true,
        });
        const requestedId = initialShortIdRef.current;

        if (
          requestedId &&
          !data.some((short) => String(short.id) === requestedId)
        ) {
          try {
            const linkedShort = await fetchPublicVideos({
              limit: 1,
              shortsOnly: true,
              videoId: requestedId,
            });
            if (linkedShort[0]) {
              data = [linkedShort[0], ...data];
            }
          } catch (linkError) {
            console.error("STAR linked Short failed to load:", linkError);
          }
        }

        let channelById = {};
        try {
          channelById = await getShortChannels(
            (data || []).map((short) => short.channel_id)
          );
        } catch (channelError) {
          console.error("STAR Shorts creator details failed to load:", channelError);
        }

        if (mounted) {
          const enrichedShorts = (data || []).map((short) => ({
            ...short,
            shortChannel: channelById[short.channel_id] || null,
          }));
          const requestedIndex = requestedId
            ? enrichedShorts.findIndex(
                (short) => String(short.id) === requestedId
              )
            : -1;

          setShorts(enrichedShorts);
          setActiveIndex(Math.max(0, requestedIndex));
        }
      } catch (error) {
        console.error("STAR Shorts feed failed:", error);
        if (mounted) {
          setShorts([]);
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    };

    loadShorts();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!activeShort?.id) return undefined;
    let mounted = true;

    setViewerState({
      userId: null,
      liked: false,
      subscribed: false,
    });

    const loadViewerState = async () => {
      try {
        const user = await getShortUser();
        const state = await getShortViewerState(
          activeShort.id,
          activeShort.channel_id,
          user?.id
        );
        if (mounted) {
          setViewerState({
            userId: user?.id || null,
            ...state,
          });
        }
      } catch (error) {
        console.error("STAR Shorts viewer state failed to load:", error);
        if (mounted) {
          showFeedback("Your Short interactions couldn’t be loaded.");
        }
      }
    };

    loadViewerState();
    return () => {
      mounted = false;
    };
  }, [activeShort?.channel_id, activeShort?.id, showFeedback]);

  useEffect(() => {
    const container = playerRef.current;
    if (!container) return undefined;

    let boundVideo = null;

    const syncOrientation = () => {
      if (
        !boundVideo ||
        !boundVideo.videoWidth ||
        !boundVideo.videoHeight
      ) {
        return;
      }

      setPlaybackUnavailable(false);
      setIsLandscape(boundVideo.videoWidth / boundVideo.videoHeight > 1);
    };

    const syncProgress = () => {
      if (!progressRef.current || !boundVideo) return;
      const { currentTime, duration } = boundVideo;
      const progress =
        Number.isFinite(duration) && duration > 0
          ? Math.min(currentTime / duration, 1)
          : 0;
      progressRef.current.style.transform = `scaleX(${progress})`;
    };

    const startActiveVideo = () => {
      if (!playbackPausedRef.current) {
        boundVideo?.play().catch(() => {});
      }
    };

    const handlePlay = () => setIsPlaying(true);
    const handlePause = () => setIsPlaying(false);
    const handleVideoError = () => setPlaybackUnavailable(true);

    const detach = () => {
      if (!boundVideo) return;
      boundVideo.removeEventListener("loadedmetadata", syncOrientation);
      boundVideo.removeEventListener("resize", syncOrientation);
      boundVideo.removeEventListener("timeupdate", syncProgress);
      boundVideo.removeEventListener("canplay", startActiveVideo);
      boundVideo.removeEventListener("play", handlePlay);
      boundVideo.removeEventListener("pause", handlePause);
      boundVideo.removeEventListener("error", handleVideoError);
      boundVideo = null;
    };

    const attach = () => {
      const video = getVideo();
      if (video) {
        video.muted = muted;
        video.controls = false;
        video.playsInline = true;
      }

      if (video === boundVideo) return;
      detach();
      if (!video) return;

      boundVideo = video;
      video.addEventListener("loadedmetadata", syncOrientation);
      video.addEventListener("resize", syncOrientation);
      video.addEventListener("timeupdate", syncProgress);
      video.addEventListener("canplay", startActiveVideo);
      video.addEventListener("play", handlePlay);
      video.addEventListener("pause", handlePause);
      video.addEventListener("error", handleVideoError);

      syncOrientation();
      syncProgress();
      setIsPlaying(!video.paused);

      if (video.readyState >= 2) {
        startActiveVideo();
      }
    };

    attach();
    const observer = new MutationObserver(attach);
    observer.observe(container, { childList: true, subtree: true });

    return () => {
      observer.disconnect();
      detach();
    };
  }, [activeIndex, getVideo, loading, muted, shorts.length]);

  useEffect(() => {
    setPlaybackUnavailable(false);
    setIsLandscape(false);
    setIsPlaying(false);

    if (!activePlaybackId) {
      setPlaybackUnavailable(true);
      return undefined;
    }

    const timeout = window.setTimeout(() => {
      const video = getVideo();
      if (!video || video.readyState === 0 || video.error) {
        setPlaybackUnavailable(true);
      }
    }, 12000);

    return () => window.clearTimeout(timeout);
  }, [activePlaybackId, activeShortId, getVideo, retryToken]);

  useEffect(() => {
    const handleKeyboard = (event) => {
      if (!activeShort || event.repeat) return;
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
      ) {
        return;
      }

      if (event.key === "ArrowDown" || event.key === "PageDown") {
        event.preventDefault();
        goNext();
      } else if (event.key === "ArrowUp" || event.key === "PageUp") {
        event.preventDefault();
        goPrevious();
      } else if (event.code === "Space") {
        if (target instanceof HTMLElement && ["BUTTON", "A"].includes(target.tagName)) {
          return;
        }
        event.preventDefault();
        togglePlayback();
      } else if (event.key === "Escape") {
        setMoreOpen(false);
        setActiveSheet("");
      }
    };

    window.addEventListener("keydown", handleKeyboard);
    return () => window.removeEventListener("keydown", handleKeyboard);
  }, [activeShort, goNext, goPrevious, togglePlayback]);

  useEffect(() => {
    return () => {
      window.clearTimeout(navigationTimerRef.current);
      window.clearTimeout(wheelResetTimerRef.current);
      window.clearTimeout(feedbackTimerRef.current);
      window.clearTimeout(heartTimerRef.current);
      window.clearTimeout(tapTimerRef.current);
      window.clearTimeout(tapSuppressionTimerRef.current);
    };
  }, []);

  if (loading) {
    return (
      <section className="star-shorts-page star-shorts-loading-page">
        <div className="star-shorts-loading">
          <div className="star-shorts-spinner" />
          <span>Preparing Shorts</span>
        </div>
      </section>
    );
  }

  if (!shorts.length) {
    return (
      <section className="star-shorts-page star-shorts-empty-page">
        <button
          type="button"
          className="star-shorts-back"
          onClick={onBack}
          aria-label="Back to STAR"
        >
          <Icon name="back" />
        </button>
        <div className="star-shorts-empty">
          <div className="star-shorts-empty-icon">
            <Icon name="play" size={26} />
          </div>
          <h2>No Shorts available</h2>
          <p>There are no public Shorts available in this feed yet.</p>
        </div>
      </section>
    );
  }

  return (
    <section className="star-shorts-page">
      <main
        className="star-shorts-stage"
        ref={mainRef}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={() => {
          touchStartRef.current = null;
        }}
      >
        <div
          className={`star-shorts-frame ${
            isLandscape ? "is-landscape" : "is-portrait"
          }`}
          key={activeShortId}
        >
          <div
            className="star-shorts-player"
            ref={playerRef}
            onClick={handleVideoTap}
          >
            <VideoPlayer
              key={activePlaybackId || activeShort.id || activeIndex}
              playbackId={activePlaybackId}
              historyVideo={{
                ...activeShort,
                isShort: true,
                type: "short",
                channelName:
                  activeShort.shortChannel?.name ||
                  activeShort.channelName ||
                  "STAR Creator",
              }}
              thumbnail={
                activeShort.thumbnailUrl ||
                activeShort.thumbnail ||
                activeShort.thumbnail_url ||
                ""
              }
              title={activeShort.title || "STAR Short"}
              retryToken={retryToken}
            />

            {playbackUnavailable && (
              <div className="star-shorts-video-error" role="status">
                <strong>Video unavailable</strong>
                <span>This Short has no playable video source right now.</span>
                <button type="button" onClick={retryPlayback}>Try again</button>
              </div>
            )}

            {heartVisible && (
              <div className="star-shorts-double-tap-heart" aria-hidden="true">
                <Icon name="heart" size={88} />
              </div>
            )}
          </div>

          <div className="star-shorts-topbar">
            <button
              type="button"
              className="star-shorts-control"
              onClick={openSearch}
              aria-label="Search STAR"
            >
              <Icon name="search" />
            </button>
            <button
              type="button"
              className={`star-shorts-control ${
                moreOpen ? "is-active" : ""
              }`}
              ref={moreButtonRef}
              onClick={() => setMoreOpen((value) => !value)}
              aria-label="More options"
              aria-expanded={moreOpen}
            >
              <Icon name="more" />
            </button>
          </div>

          {moreOpen && (
            <div
              className="star-shorts-more-menu"
              role="menu"
              ref={moreMenuRef}
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => openMenuOption("save")}
              >
                Save to playlist
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => openMenuOption("share")}
              >
                Share Short
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => openMenuOption("create")}
              >
                Create a Short
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => openMenuOption("back")}
              >
                Back to STAR
              </button>
            </div>
          )}

          {isPlaying && (
            <button
              type="button"
              className="star-shorts-volume"
              onClick={() => setMuted((value) => !value)}
              aria-label={muted ? "Unmute video" : "Mute video"}
              title={muted ? "Turn sound on" : "Mute sound"}
            >
              <Icon name={muted ? "mute" : "volume"} size={21} />
            </button>
          )}

          <div className="star-shorts-bottom-info">
            <div className="star-shorts-creator">
              <div className="star-shorts-avatar">
                {channelAvatar ? (
                  <img src={channelAvatar} alt="" />
                ) : (
                  <span>{channelName.charAt(0).toUpperCase() || "S"}</span>
                )}
              </div>
              <div className="star-shorts-creator-details">
                <strong className="star-shorts-channel-name">{channelName}</strong>
                <span className="star-shorts-channel-handle">@{channelHandle}</span>
              </div>
              <button
                type="button"
                className={`star-shorts-subscribe ${
                  isSubscribed ? "is-subscribed" : ""
                }`}
                onClick={handleSubscribe}
                disabled={!activeShort.channel_id || actionBusy === "subscribe"}
                aria-pressed={isSubscribed}
              >
                {isSubscribed ? "Subscribed" : "Subscribe"}
              </button>
            </div>

            <h1 className="star-shorts-title">
              {activeShort.title || "STAR Short"}
            </h1>
            {activeShort.description && (
              <p className="star-shorts-description">
                {activeShort.description}
              </p>
            )}
          </div>

          <aside className="star-shorts-action-rail" aria-label="Short actions">
            <button
              type="button"
              className={`star-shorts-action star-shorts-like ${
                isLiked ? "is-active" : ""
              }`}
              onClick={() => handleLike()}
              disabled={actionBusy === "like"}
              aria-label={isLiked ? "Unlike" : "Like"}
              aria-pressed={isLiked}
            >
              <span className="star-shorts-action-icon">
                <Icon name="heart" size={24} />
              </span>
              <span className="star-shorts-action-count">{formatCount(likeCount)}</span>
              <span className="star-shorts-action-label">Like</span>
            </button>
            <button
              type="button"
              className="star-shorts-action"
              onClick={() => setActiveSheet("comments")}
              aria-label="Comments"
            >
              <span className="star-shorts-action-icon">
                <Icon name="comment" size={24} />
              </span>
              <span className="star-shorts-action-count">
                {formatCount(commentCount)}
              </span>
              <span className="star-shorts-action-label">Comments</span>
            </button>
            <button
              type="button"
              className="star-shorts-action"
              onClick={handleShare}
              aria-label="Share Short"
            >
              <span className="star-shorts-action-icon">
                <Icon name="share" size={23} />
              </span>
              <span className="star-shorts-action-label">Share</span>
            </button>
            <button
              type="button"
              className="star-shorts-action"
              onClick={openCreate}
              aria-label="Create"
            >
              <span className="star-shorts-action-icon">
                <Icon name="create" size={23} />
              </span>
              <span className="star-shorts-action-label">Create</span>
            </button>
          </aside>

          <div className="star-shorts-progress" aria-hidden="true">
            <div className="star-shorts-progress-bar" ref={progressRef} />
          </div>
        </div>

        <div className="star-shorts-navigation" aria-label="Short navigation">
          <button
            type="button"
            onClick={goPrevious}
            disabled={activeIndex === 0}
            aria-label="Previous Short"
          >
            <span aria-hidden="true">↑</span>
          </button>
          <button
            type="button"
            onClick={goNext}
            disabled={activeIndex === shorts.length - 1}
            aria-label="Next Short"
          >
            <span aria-hidden="true">↓</span>
          </button>
        </div>
      </main>

      {shareFeedback && (
        <div className="star-shorts-feedback" role="status">
          {shareFeedback}
        </div>
      )}

      {activeSheet === "comments" && (
        <ShortsCommentsSheet
          video={activeShort}
          onClose={() => setActiveSheet("")}
        />
      )}
      {activeSheet === "save" && (
        <ShortsSaveSheet
          video={activeShort}
          onClose={() => setActiveSheet("")}
        />
      )}
    </section>
  );
}

export default Shorts;
