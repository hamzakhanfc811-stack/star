import { useCallback, useEffect, useRef, useState } from "react";
import { requireAuthentication } from "../../../lib/auth.js";
import { fetchPublicVideos } from "../../../lib/starData.js";
import { supabase } from "../../../supabase.js";
import MobileShortsPlayer from "../components/MobileShortsPlayer.jsx";
import MobileBottomNav from "../components/MobileBottomNav.jsx";
import {
  getShortChannels,
  getShortUser,
  getShortViewerState,
  setShortReaction,
  setShortSubscription,
} from "../../pages/Shorts/shortsData.js";
import {
  ShortsCommentsSheet,
  ShortsSaveSheet,
} from "../../pages/Shorts/ShortsSheets.jsx";
import "./MobileShorts.css";

function Icon({ name, size = 21 }) {
  const paths = {
    back: <path d="m15 18-6-6 6-6" />,
    more: <><circle cx="5" cy="12" r="1.5" /><circle cx="12" cy="12" r="1.5" /><circle cx="19" cy="12" r="1.5" /></>,
    play: <path d="m8 5 12 7-12 7V5Z" />,
    pause: <><path d="M8 5h3v14H8zM15 5h3v14h-3z" /></>,
    like: <path d="M7 10v10H4V10h3Zm0 0 4-7c1.8 0 2.4 1.4 1.7 3L11 10h6a2 2 0 0 1 2 2l-1.3 6a2.5 2.5 0 0 1-2.4 2H7" />,
    dislike: <path d="M7 14V4H4v10h3Zm0 0 4 7c1.8 0 2.4-1.4 1.7-3L11 14h6a2 2 0 0 0 2-2l-1.3-6a2.5 2.5 0 0 0-2.4-2H7" />,
    comment: <path d="M20 11.5a7.5 7.5 0 0 1-8 7.5 8.7 8.7 0 0 1-3.5-.7L4 20l1.5-3.7A7.4 7.4 0 0 1 4 11.5 7.5 7.5 0 0 1 12 4a7.5 7.5 0 0 1 8 7.5Z" />,
    share: <><circle cx="18" cy="5" r="2.5" /><circle cx="6" cy="12" r="2.5" /><circle cx="18" cy="19" r="2.5" /><path d="m8.2 10.8 7.6-4.6m-7.6 6.8 7.6 4.6" /></>,
    save: <path d="M6 4.75A1.75 1.75 0 0 1 7.75 3h8.5A1.75 1.75 0 0 1 18 4.75V21l-6-3.75L6 21V4.75Z" />,
    volume: <><path d="M11 5 6 9H3v6h3l5 4V5Z" /><path d="M15 9a5 5 0 0 1 0 6m3-9a9 9 0 0 1 0 12" /></>,
    mute: <><path d="M11 5 6 9H3v6h3l5 4V5Z" /><path d="m16 9 5 6m0-6-5 6" /></>,    search: <><circle cx="10.5" cy="10.5" r="6.5" /><path d="m15.5 15.5 5 5" /></>,
    notification: <><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9Z" /><path d="M10 21h4" /></>,  };

  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  );
}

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

function formatSubscriberCount(value) {
  const count = Number(value);
  return Number.isFinite(count)
    ? `${new Intl.NumberFormat().format(count)} subscribers`
    : "Subscribers unavailable";
}

function MobileShorts({ onBack }) {
  const [shorts, setShorts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [viewer, setViewer] = useState({
    userId: null,
    reaction: null,
    subscribed: false,
  });
  const [reactionBaseline, setReactionBaseline] = useState(null);
  const [busyAction, setBusyAction] = useState("");
  const [activeSheet, setActiveSheet] = useState("");
  const [muted, setMuted] = useState(true);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackRequested, setPlaybackRequested] = useState(true);
  const [descriptionExpanded, setDescriptionExpanded] = useState(false);
  const [retryToken, setRetryToken] = useState(0);
  const [feedRetryToken, setFeedRetryToken] = useState(0);
  const [commentRefreshToken, setCommentRefreshToken] = useState(0);
  const [feedback, setFeedback] = useState("");
  const [commentCount, setCommentCount] = useState(null);

  const stackRef = useRef(null);
  const activeVideoRef = useRef(null);
  const feedbackTimerRef = useRef(null);
  const pagingTimerRef = useRef(null);
  const pagingAnimationRef = useRef(null);
  const pagingLockRef = useRef(false);
  const pagingTargetRef = useRef(null);
  const touchStartYRef = useRef(null);
  const activeIndexRef = useRef(0);
  const playbackRequestedRef = useRef(true);
  const requestedShortIdRef = useRef(
    typeof window === "undefined"
      ? ""
      : new URLSearchParams(window.location.search).get("short") || ""
  );
  const initialShortPositionedRef = useRef(false);
  const activeShort = shorts[activeIndex] || null;
  const reaction = viewer.reaction;
  const rawLikeCount = Number(activeShort?.like_count ?? activeShort?.likes_count ?? 0);
  const rawDislikeCount = Number(activeShort?.dislike_count ?? activeShort?.dislikes_count ?? 0);
  const likeCount = Math.max(
    0,
    rawLikeCount +
      (reaction === "like" ? 1 : 0) -
      (reactionBaseline === "like" ? 1 : 0)
  );
  const dislikeCount = Math.max(
    0,
    rawDislikeCount +
      (reaction === "dislike" ? 1 : 0) -
      (reactionBaseline === "dislike" ? 1 : 0)
  );
  const displayedCommentCount =
    commentCount ??
    Number(activeShort?.comment_count ?? activeShort?.comments_count ?? 0);

  const showFeedback = useCallback((message) => {
    setFeedback(message);
    window.clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = window.setTimeout(
      () => setFeedback(""),
      2400
    );
  }, []);

  const setPlaybackIntent = useCallback((shouldPlay) => {
    playbackRequestedRef.current = shouldPlay;
    setPlaybackRequested(shouldPlay);
  }, []);

  const handlePlayingChange = useCallback((playing) => {
    setIsPlaying(playing);
    setPlaybackIntent(playing);
  }, [setPlaybackIntent]);

  const stopPlaybackIntent = useCallback(() => {
    setPlaybackIntent(false);
    setIsPlaying(false);
  }, [setPlaybackIntent]);

  useEffect(() => {
    let mounted = true;

    const loadShorts = async () => {
      setLoading(true);
      setLoadError("");
      try {
        let videos = await fetchPublicVideos({
          limit: 30,
          shortsOnly: true,
        });
        const requestedShortId = requestedShortIdRef.current;
        if (
          requestedShortId &&
          !videos.some((video) => String(video.id) === requestedShortId)
        ) {
          const linkedShort = await fetchPublicVideos({
            limit: 1,
            shortsOnly: true,
            videoId: requestedShortId,
          });
          if (linkedShort[0]) videos = [linkedShort[0], ...videos];
        }
        const channelById = await getShortChannels(
          videos.map((video) => video.channel_id)
        );
        if (mounted) {
          const requestedIndex = requestedShortId
            ? videos.findIndex(
                (video) => String(video.id) === requestedShortId
              )
            : -1;
          setShorts(
            videos.map((video) => ({
              ...video,
              shortChannel: channelById[video.channel_id] || null,
            }))
          );
          const nextActiveIndex = Math.max(0, requestedIndex);
          activeIndexRef.current = nextActiveIndex;
          setActiveIndex(nextActiveIndex);
        }
      } catch (error) {
        console.error("STAR mobile Shorts feed failed:", error);
        if (mounted) {
          setShorts([]);
          setLoadError("Shorts couldn’t be loaded. Please try again.");
        }
      } finally {
        if (mounted) setLoading(false);
      }
    };

    loadShorts();
    return () => {
      mounted = false;
    };
  }, [feedRetryToken]);

  useEffect(() => {
    const stack = stackRef.current;
    if (!stack || !shorts.length) return undefined;

    const activateShort = (index) => {
      if (activeIndexRef.current === index) return;
      activeIndexRef.current = index;
      setActiveIndex(index);
      setPlaybackIntent(true);
      setIsPlaying(false);
      setDescriptionExpanded(false);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.6) {
            const index = Number(entry.target.dataset.shortIndex);
            if (Number.isInteger(index)) {
              activateShort(index);
            }
          }
        }
      },
      { root: stack, threshold: [0.6, 0.8] }
    );

    stack.querySelectorAll("[data-short-index]").forEach((slide) => {
      observer.observe(slide);
    });

    return () => observer.disconnect();
  }, [setPlaybackIntent, shorts.length]);

  const moveToShort = useCallback((direction) => {
    const stack = stackRef.current;
    if (!stack || pagingLockRef.current) return;

    const nextIndex = Math.min(
      Math.max(activeIndexRef.current + direction, 0),
      shorts.length - 1
    );
    if (nextIndex === activeIndexRef.current) return;

    const target = stack.querySelector(
      `[data-short-index="${nextIndex}"]`
    );
    if (!target) return;

    const stackTop = stack.getBoundingClientRect().top;
    const targetTop =
      stack.scrollTop + target.getBoundingClientRect().top - stackTop;
    const startTop = stack.scrollTop;
    let animationStart = null;

    pagingLockRef.current = true;
    pagingTargetRef.current = nextIndex;
    window.clearTimeout(pagingTimerRef.current);
    pagingTimerRef.current = window.setTimeout(() => {
      stack.style.removeProperty("scroll-snap-type");
      pagingLockRef.current = false;
      pagingTargetRef.current = null;
    }, 750);

    activeIndexRef.current = nextIndex;
    setActiveIndex(nextIndex);
    setPlaybackIntent(true);
    setIsPlaying(false);
    setDescriptionExpanded(false);
    stack.style.scrollSnapType = "none";

    const animateScroll = (timestamp) => {
      if (animationStart === null) animationStart = timestamp;
      const progress = Math.min((timestamp - animationStart) / 320, 1);
      const easedProgress = 1 - (1 - progress) ** 3;
      stack.scrollTop =
        startTop + (targetTop - startTop) * easedProgress;

      if (progress < 1) {
        pagingAnimationRef.current = window.requestAnimationFrame(animateScroll);
        return;
      }

      stack.scrollTop = targetTop;
      stack.style.removeProperty("scroll-snap-type");
      window.clearTimeout(pagingTimerRef.current);
      pagingLockRef.current = false;
      pagingTargetRef.current = null;
      pagingAnimationRef.current = null;
    };

    pagingAnimationRef.current = window.requestAnimationFrame(animateScroll);
  }, [setPlaybackIntent, shorts.length]);

  const handleStackTouchStart = (event) => {
    touchStartYRef.current =
      event.touches.length === 1 ? event.touches[0].clientY : null;
  };

  const handleStackTouchEnd = (event) => {
    if (touchStartYRef.current === null) return;
    const deltaY = event.changedTouches[0].clientY - touchStartYRef.current;
    touchStartYRef.current = null;
    if (Math.abs(deltaY) >= 42) {
      moveToShort(deltaY < 0 ? 1 : -1);
    }
  };

  const handleStackScroll = () => {
    const stack = stackRef.current;
    const targetIndex = pagingTargetRef.current;
    if (!stack || targetIndex === null) return;

    const targetTop = targetIndex * stack.clientHeight;
    if (Math.abs(stack.scrollTop - targetTop) <= 2) {
      stack.style.removeProperty("scroll-snap-type");
      window.clearTimeout(pagingTimerRef.current);
      pagingLockRef.current = false;
      pagingTargetRef.current = null;
    }
  };

  useEffect(() => {
    if (
      initialShortPositionedRef.current ||
      !requestedShortIdRef.current ||
      !shorts.length
    ) {
      return;
    }

    const stack = stackRef.current;
    const target = stack?.querySelector(
      `[data-short-index="${activeIndex}"]`
    );
    if (!stack || !target) return;

    initialShortPositionedRef.current = true;
    stack.scrollTop +=
      target.getBoundingClientRect().top -
      stack.getBoundingClientRect().top;
  }, [activeIndex, shorts.length]);

  useEffect(() => {
    if (!activeShort?.id) return undefined;
    let mounted = true;

    setViewer({ userId: null, reaction: null, subscribed: false });
    setReactionBaseline(null);
    const loadViewerState = async () => {
      try {
        const user = await getShortUser();
        const state = await getShortViewerState(
          activeShort.id,
          activeShort.channel_id,
          user?.id
        );
        if (mounted) {
          setReactionBaseline(state.reaction || null);
          setViewer({
            userId: user?.id || null,
            reaction: state.reaction || null,
            subscribed: state.subscribed,
          });
        }
      } catch (error) {
        console.error("STAR mobile Shorts viewer state failed:", error);
        if (mounted) showFeedback("Your interactions couldn’t be loaded.");
      }
    };

    loadViewerState();
    return () => {
      mounted = false;
    };
  }, [activeShort?.channel_id, activeShort?.id, showFeedback]);

  useEffect(() => {
    if (!activeShort?.id) {
      setCommentCount(null);
      return undefined;
    }

    let mounted = true;
    setCommentCount(null);
    const loadCommentCount = async () => {
      try {
        const { count, error } = await supabase
          .from("comments")
          .select("id", { count: "exact", head: true })
          .eq("video_id", activeShort.id)
          .is("deleted_at", null);

        if (error) throw error;
        if (mounted) setCommentCount(count ?? 0);
      } catch (error) {
        console.error("STAR mobile Shorts comment count failed:", error);
      }
    };

    loadCommentCount();
    return () => {
      mounted = false;
    };
  }, [activeShort?.id, commentRefreshToken]);

  useEffect(
    () => () => {
      window.clearTimeout(feedbackTimerRef.current);
      window.clearTimeout(pagingTimerRef.current);
      window.cancelAnimationFrame(pagingAnimationRef.current);
    },
    []
  );

  const togglePlayback = () => {
    const video = activeVideoRef.current;
    if (!video) return;

    const shouldPlay = !isPlaying;
    setPlaybackIntent(shouldPlay);
    if (shouldPlay) {
      video.play().catch((error) => {
        console.warn("STAR mobile Short playback could not start:", error);
        setPlaybackIntent(false);
        setIsPlaying(false);
        showFeedback("Playback could not start.");
      });
    } else {
      video.pause();
      setIsPlaying(false);
    }
  };

  const handleSave = async () => {
    if (await requireAuthentication()) {
      stopPlaybackIntent();
      activeVideoRef.current?.pause();
      setActiveSheet("save");
    }
  };

  const openComments = () => {
    stopPlaybackIntent();
    activeVideoRef.current?.pause();
    setActiveSheet("comments");
  };

  const closeComments = () => {
    setActiveSheet("");
    setCommentRefreshToken((value) => value + 1);
    setPlaybackIntent(true);
  };

  const handleReaction = async (nextReaction) => {
    if (!activeShort?.id || busyAction) return;
    if (!await requireAuthentication()) return;

    setBusyAction("reaction");
    try {
      const user = await getShortUser();
      if (!user) throw new Error("A signed-in user is required to react.");
      const next = viewer.reaction === nextReaction ? null : nextReaction;
      await setShortReaction(activeShort.id, user.id, next);
      setViewer((current) => ({ ...current, userId: user.id, reaction: next }));
    } catch (error) {
      console.error("STAR mobile Shorts reaction failed:", error);
      showFeedback("Your reaction couldn’t be saved.");
    } finally {
      setBusyAction("");
    }
  };

  const handleSubscribe = async () => {
    const channelId = activeShort?.channel_id;
    if (!channelId || busyAction) return;
    if (!await requireAuthentication()) return;

    setBusyAction("subscribe");
    try {
      const user = await getShortUser();
      if (!user) throw new Error("A signed-in user is required to subscribe.");
      const nextSubscribed = !viewer.subscribed;
      await setShortSubscription(channelId, user.id, nextSubscribed);
      setViewer((current) => ({
        ...current,
        userId: user.id,
        subscribed: nextSubscribed,
      }));

      const { data: updatedChannel, error } = await supabase
        .from("channels")
        .select("subscriber_count")
        .eq("id", channelId)
        .maybeSingle();
      if (error) throw error;
      setShorts((current) =>
        current.map((short) =>
          short.channel_id === channelId && short.shortChannel
            ? {
                ...short,
                shortChannel: {
                  ...short.shortChannel,
                  subscriber_count: updatedChannel?.subscriber_count,
                },
              }
            : short
        )
      );
    } catch (error) {
      console.error("STAR mobile Shorts subscription failed:", error);
      showFeedback("Subscription couldn’t be updated.");
    } finally {
      setBusyAction("");
    }
  };

  const handleShare = async () => {
    if (!activeShort) return;
    const url = new URL(window.location.href);
    url.searchParams.set("short", activeShort.id);

    try {
      if (typeof navigator.share === "function") {
        await navigator.share({
          title: activeShort.title || "STAR Short",
          text: `Watch ${activeShort.title || "this Short"} on STAR`,
          url: url.href,
        });
        return;
      }

      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url.href);
      } else {
        const input = document.createElement("textarea");
        input.value = url.href;
        input.setAttribute("readonly", "");
        input.style.position = "fixed";
        input.style.opacity = "0";
        document.body.append(input);
        input.select();
        const copied = document.execCommand("copy");
        input.remove();
        if (!copied) throw new Error("Clipboard access is unavailable.");
      }
      showFeedback("Short link copied.");
    } catch (error) {
      if (error?.name !== "AbortError") {
        console.error("STAR mobile Shorts share failed:", error);
        showFeedback("This Short couldn’t be shared.");
      }
    }
  };

  const handleRetryPlayback = () => {
    setPlaybackIntent(true);
    setRetryToken((value) => value + 1);
  };

  const handleMenuAction = async (action) => {
    if (action === "share") {
      await handleShare();
    } else if (action === "save") {
      await handleSave();
    } else if (action === "create") {
      if (await requireAuthentication()) {
        window.dispatchEvent(new CustomEvent("star:open-create"));
      }
    } else if (action === "back") {
      onBack?.();
    }
  };

  if (loading) {
    return (
      <section className="mobile-shorts-page">
        <div className="mobile-shorts-page-state" role="status">
          <span className="mobile-shorts-spinner" />
          <span>Preparing Shorts…</span>
        </div>
      </section>
    );
  }

  if (!shorts.length) {
    return (
      <section className="mobile-shorts-page">
        <button
          type="button"
          className="mobile-shorts-back"
          onClick={onBack}
          aria-label="Back to STAR"
        >
          <Icon name="back" />
        </button>
        <div className="mobile-shorts-page-state">
          <h2>{loadError ? "Unable to load Shorts" : "No Shorts available"}</h2>
          <p>{loadError || "There are no public Shorts available yet."}</p>
          {loadError && (
            <button
              type="button"
              onClick={() => setFeedRetryToken((value) => value + 1)}
            >
              Try again
            </button>
          )}
        </div>
      </section>
    );
  }

  return (
    <section className="mobile-shorts-page">
      <div
        className="mobile-shorts-stack"
        ref={stackRef}
        onTouchStart={handleStackTouchStart}
        onTouchEnd={handleStackTouchEnd}
        onWheel={(event) => {
          event.preventDefault();
          if (Math.abs(event.deltaY) >= 24) {
            moveToShort(event.deltaY > 0 ? 1 : -1);
          }
        }}
        onScroll={handleStackScroll}
      >
        {shorts.map((short, index) => {
          const shortChannel = short.shortChannel || {};
          const name = shortChannel.name || short.channelName || "STAR Creator";
          const avatar =
            shortChannel.avatar_url ||
            short.channelAvatar ||
            short.avatar_url ||
            "";
          const isActive = index === activeIndex;

          return (
            <article
              className="mobile-short-slide"
              key={short.id}
              data-short-index={index}
            >
              <div className="mobile-short-video-stage">
                {isActive && (
                  <MobileShortsPlayer
                    video={short}
                    videoRef={activeVideoRef}
                    muted={muted}
                    shouldPlay={playbackRequested}
                    retryToken={retryToken}
                    onPlayingChange={handlePlayingChange}
                    onPlaybackFailure={stopPlaybackIntent}
                    onPlaybackEnded={stopPlaybackIntent}
                    onRetry={handleRetryPlayback}
                  />
                )}
                {isActive && (
                  <button
                    type="button"
                    className="mobile-short-player-tap-area"
                    onClick={togglePlayback}
                    aria-label="Toggle Short playback"
                  />
                )}
                <header className="mobile-short-topbar">
                  <strong className="mobile-short-topbar-label">Shorts</strong>
                  <div className="mobile-short-topbar-actions">
                    {isActive && (
                      <button
                        type="button"
                        onClick={() => setMuted((value) => !value)}
                        aria-label={muted ? "Unmute Short" : "Mute Short"}
                      >
                        <Icon name={muted ? "mute" : "volume"} size={20} />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => window.dispatchEvent(new CustomEvent("star:search", { detail: { query: "" } }))}
                      aria-label="Search"
                    >
                      <Icon name="search" size={20} />
                    </button>
                    <button
                      type="button"
                      onClick={() => window.dispatchEvent(new CustomEvent("star:open-notifications"))}
                      aria-label="Notifications"
                    >
                      <Icon name="notification" size={20} />
                    </button>
                  </div>
                </header>

                {isActive && (
                  <>
                    <button
                      type="button"
                      className="mobile-short-play-control"
                      onClick={togglePlayback}
                      aria-label={isPlaying ? "Pause Short" : "Play Short"}
                      aria-pressed={isPlaying}
                    >
                      <Icon name={isPlaying ? "pause" : "play"} size={25} />
                    </button>
                    <aside className="mobile-short-actions" aria-label="Short actions">
                      <button
                        type="button"
                        className={reaction === "like" ? "is-active" : ""}
                        onClick={() => handleReaction("like")}
                        disabled={busyAction === "reaction"}
                        aria-label={reaction === "like" ? "Remove like" : "Like"}
                        aria-pressed={reaction === "like"}
                      >
                        <Icon name="like" />
                        <span>{formatCount(likeCount)}</span>
                      </button>
                      <button
                        type="button"
                        className={reaction === "dislike" ? "is-active" : ""}
                        onClick={() => handleReaction("dislike")}
                        disabled={busyAction === "reaction"}
                        aria-label={reaction === "dislike" ? "Remove dislike" : "Dislike"}
                        aria-pressed={reaction === "dislike"}
                      >
                        <Icon name="dislike" />
                        <span>{formatCount(dislikeCount)}</span>
                      </button>
                      <button
                        type="button"
                        onClick={openComments}
                        aria-label="Comments"
                      >
                        <Icon name="comment" />
                        <span>{formatCount(displayedCommentCount)}</span>
                      </button>
                      <button type="button" onClick={handleShare} aria-label="Share Short">
                        <Icon name="share" />
                        <span>Share</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleSave}
                        aria-label="Save Short"
                      >
                        <Icon name="save" />
                        <span>Save</span>
                      </button>
                    </aside>
                  </>
                )}
                {isActive && (
                <section className="mobile-short-details">
                  <div className="mobile-short-creator">
                    <button
                      type="button"
                      className="mobile-short-channel-link"
                      onClick={() =>
                        window.dispatchEvent(
                          new CustomEvent("star:open-channel", {
                            detail: { channel: { id: short.channel_id } },
                          })
                        )
                      }
                      aria-label={`Open ${name} channel`}
                    >
                      <span className="mobile-short-avatar">
                        {avatar ? (
                          <img
                            src={avatar}
                            alt=""
                            onError={(event) => {
                              event.currentTarget.style.display = "none";
                              event.currentTarget.nextSibling.style.display = "grid";
                            }}
                          />
                        ) : null}
                        <span style={{ display: avatar ? "none" : "grid" }}>
                          {name.charAt(0).toUpperCase()}
                        </span>
                      </span>
                      <span className="mobile-short-creator-copy">
                        <strong>{name}</strong>
                        <small>
                          {formatSubscriberCount(shortChannel.subscriber_count)}
                        </small>
                      </span>
                    </button>
                    {!(viewer.userId && shortChannel.owner_user_id === viewer.userId) && (
                      <button
                        type="button"
                        className={`mobile-short-subscribe${viewer.subscribed ? " is-subscribed" : ""}`}
                        onClick={handleSubscribe}
                        disabled={!short.channel_id || busyAction === "subscribe"}
                        aria-pressed={viewer.subscribed}
                      >
                        {busyAction === "subscribe"
                          ? "Updating…"
                          : viewer.subscribed
                            ? "Subscribed"
                            : "Subscribe"}
                      </button>
                    )}
                  </div>
                  <h1 className="mobile-short-title">{short.title || "STAR Short"}</h1>
                  {short.description && (
                    <div className="mobile-short-description-area">
                      <p className={descriptionExpanded ? "is-expanded" : ""}>
                        {short.description}
                      </p>
                      {short.description.length > 100 && (
                        <button
                          type="button"
                          onClick={() => setDescriptionExpanded((value) => !value)}
                        >
                          {descriptionExpanded ? "Show less" : "More"}
                        </button>
                      )}
                    </div>
                  )}
                </section>
                )}
              </div>
            </article>
          );
        })}
      </div>

      <MobileBottomNav
        activePage="shorts"
        onNavigate={(page) => {
          const eventName = {
            home: "star:go-home",
            search: "star:search",
            upload: "star:open-create",
            subscriptions: "star:open-subscriptions",
            profile: "star:open-profile",
          }[page];
          if (eventName) {
            window.dispatchEvent(new CustomEvent(eventName));
          }
        }}
      />
      {feedback && (
        <div className="mobile-shorts-feedback" role="status">
          {feedback}
        </div>
      )}
      {activeSheet === "comments" && activeShort && (
        <ShortsCommentsSheet
          video={activeShort}
          onClose={closeComments}
        />
      )}
      {activeSheet === "save" && activeShort && (
        <ShortsSaveSheet
          video={activeShort}
          onClose={() => setActiveSheet("")}
        />
      )}
    </section>
  );
}

export default MobileShorts;
