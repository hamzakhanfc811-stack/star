
import { useEffect, useRef, useState } from "react";
import Hls from "hls.js";
import VideoThumbnail from "../VideoThumbnail.jsx";
import "./VideoCard.css";

function MoreIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
      <circle cx="12" cy="5" r="1.6" />
      <circle cx="12" cy="12" r="1.6" />
      <circle cx="12" cy="19" r="1.6" />
    </svg>
  );
}

function PlayIcon() {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true">
      <path d="M8 5.5v13l10-6.5z" />
    </svg>
  );
}

function VerifiedIcon() {
  return (
    <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
      <path
        fill="currentColor"
        d="M12 2.5 14 4l2.5-.2.9 2.3 2.1 1.3-.7 2.4.7 2.4-2.1 1.3-.9 2.3-2.5-.2-2 1.5-2-1.5-2.5.2-.9-2.3-2.1-1.3.7-2.4-.7-2.4.7-2.4 2.1-1.3.9-2.3L10 4z"
      />
      <path fill="#fff" d="m10.4 13.8-2.2-2.2 1.1 1.1 1.1 1.1 3.9-3.9 1.1 1.1z" />
    </svg>
  );
}

function formatDuration(duration, showZero = false) {
  const numericDuration = Number(duration);

  if (
    !Number.isFinite(numericDuration) ||
    numericDuration < 0 ||
    (numericDuration === 0 && !showZero)
  ) {
    return "—";
  }

  const seconds = Math.round(numericDuration);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainingSeconds = seconds % 60;

  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, "0")}:${String(remainingSeconds).padStart(2, "0")}`;
  }

  return `${String(minutes).padStart(2, "0")}:${String(remainingSeconds).padStart(2, "0")}`;
}

function VideoCard({
  video,
  onClick,
  onMenuClick,
  className = "",
  showThumbnailSkeleton = false,
}) {
  const [loadedThumbnail, setLoadedThumbnail] = useState(null);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [previewTime, setPreviewTime] = useState(0);
  const previewVideoRef = useRef(null);
  const previewCleanupRef = useRef(null);

  if (!video) return null;

  const {
    id,
    title = "Untitled video",
    thumbnail,
    duration = 0,
    channelName = "STAR Creator",
    channelAvatar,
    verified = false,
    views = "0 views",
    timeAgo = "Just now",
    category,
    description = "",
  } = video;

  const playbackUrl = video.playbackUrl || video.videoUrl || "";
  const formattedDuration = formatDuration(duration);
  const isHomeMoreCard = className
    .split(/\s+/)
    .includes("star-home-more-video-card");
  const previewDuration = isHomeMoreCard ? 3 : null;
  const previewProgress =
    previewDuration > 0 ? Math.min(100, (previewTime / previewDuration) * 100) : 0;

  useEffect(() => {
    const videoElement = previewVideoRef.current;
    if (!videoElement) return undefined;

    const cleanupPreview = () => {
      try {
        videoElement.pause();
      } catch {
        // Ignore pause errors during cleanup.
      }

      if (videoElement.src) {
        videoElement.removeAttribute("src");
      }

      videoElement.load();
      videoElement.muted = true;
      videoElement.removeAttribute("playsinline");
      videoElement.onloadedmetadata = null;
      videoElement.onerror = null;
    };

    previewCleanupRef.current = cleanupPreview;

    return () => {
      cleanupPreview();
    };
  }, []);

  useEffect(() => {
    if (!isPreviewing || !playbackUrl) return undefined;

    const videoElement = previewVideoRef.current;
    if (!videoElement) return undefined;

    let hlsInstance = null;
    let cancelled = false;
    let previewTimeout = null;

    const clearPreviewTimer = () => {
      if (previewTimeout) {
        window.clearTimeout(previewTimeout);
        previewTimeout = null;
      }
    };

    const stopPreview = () => {
      clearPreviewTimer();
      setPreviewTime(0);
      setIsPreviewing(false);

      if (hlsInstance) {
        hlsInstance.destroy();
        hlsInstance = null;
      }

      try {
        videoElement.pause();
        videoElement.currentTime = 0;
      } catch {
        // Ignore media cleanup exceptions.
      }

      videoElement.removeAttribute("src");
      videoElement.load();
    };

    const startPlayback = async () => {
      if (cancelled) return;

      try {
        videoElement.muted = true;
        videoElement.setAttribute("playsinline", "true");
        await videoElement.play();

        if (previewDuration && !cancelled) {
          previewTimeout = window.setTimeout(() => {
            if (!cancelled) {
              stopPreview();
            }
          }, previewDuration * 1000);
        }
      } catch {
        // Browser blocked autoplay; fallback to thumbnail remains visible.
      }
    };

    const updatePreviewTime = () => {
      const currentTime = Number.isFinite(videoElement.currentTime)
        ? videoElement.currentTime
        : 0;

      setPreviewTime(currentTime);

      if (previewDuration && currentTime >= previewDuration) {
        stopPreview();
      }
    };

    const cleanupPreview = () => {
      if (cancelled) return;

      clearPreviewTimer();
      videoElement.removeEventListener("timeupdate", updatePreviewTime);
      videoElement.onloadedmetadata = null;
      videoElement.onerror = null;

      if (hlsInstance) {
        hlsInstance.destroy();
        hlsInstance = null;
      }

      try {
        videoElement.pause();
      } catch {
        // Ignore pause errors while cleaning up stale media.
      }

      videoElement.removeAttribute("src");
      videoElement.load();
    };

    setPreviewTime(0);
    videoElement.muted = true;
    videoElement.setAttribute("playsinline", "true");
    videoElement.addEventListener("timeupdate", updatePreviewTime);

    if (Hls.isSupported()) {
      hlsInstance = new Hls({
        enableWorker: false,
        lowLatencyMode: false,
        backBufferLength: 0,
      });

      hlsInstance.on(Hls.Events.ERROR, (_event, data) => {
        if (data?.fatal) {
          setIsPreviewing(false);
          setPreviewTime(0);
          cleanupPreview();
        }
      });

      hlsInstance.on(Hls.Events.MANIFEST_PARSED, () => {
        startPlayback();
      });

      hlsInstance.loadSource(playbackUrl);
      hlsInstance.attachMedia(videoElement);
    } else if (videoElement.canPlayType("application/vnd.apple.mpegurl")) {
      videoElement.src = playbackUrl;
      videoElement.onloadedmetadata = () => {
        startPlayback();
      };
      videoElement.load();
    } else {
      setIsPreviewing(false);
    }

    return () => {
      cancelled = true;
      clearPreviewTimer();
      cleanupPreview();
    };
  }, [isPreviewing, playbackUrl, previewDuration]);

  const handlePreviewEnter = () => {
    if (!playbackUrl) return;

    const hoverMediaQuery =
      typeof window !== "undefined"
        ? window.matchMedia("(hover: hover) and (pointer: fine)")
        : null;
    const reducedMotionQuery =
      typeof window !== "undefined"
        ? window.matchMedia("(prefers-reduced-motion: reduce)")
        : null;

    if (
      hoverMediaQuery &&
      hoverMediaQuery.matches &&
      (!reducedMotionQuery || !reducedMotionQuery.matches)
    ) {
      previewCleanupRef.current?.();
      setPreviewTime(0);
      setIsPreviewing(true);
    }
  };

  const handlePreviewLeave = () => {
    previewCleanupRef.current?.();

    const videoElement = previewVideoRef.current;
    if (videoElement) {
      try {
        videoElement.pause();
        videoElement.currentTime = 0;
      } catch {
        // The media may not have loaded metadata yet.
      }
    }

    setIsPreviewing(false);
    setPreviewTime(0);
  };

  const handleCardClick = () => {
    if (typeof onClick === "function") {
      onClick(video);
      return;
    }

    window.dispatchEvent(
      new CustomEvent("star:open-video", {
        detail: { video },
      })
    );
  };

  const handleChannelClick = (event) => {
    event.stopPropagation();

    window.dispatchEvent(
      new CustomEvent("star:open-channel", {
        detail: {
          channel: {
            id: video.channels?.id || video.channel_id || null,
            name: channelName,
            avatar: channelAvatar || "",
            verified,
          },
          video,
        },
      })
    );
  };

  const handleMenuClick = (event) => {
    event.stopPropagation();

    if (typeof onMenuClick === "function") {
      onMenuClick(video);
      return;
    }

    window.dispatchEvent(
      new CustomEvent("star:video-menu", {
        detail: { video },
      })
    );
  };

  const handleAvatarError = (event) => {
    event.currentTarget.style.display = "none";

    const fallback = event.currentTarget.parentElement?.querySelector(
      ".star-video-card-avatar-fallback"
    );

    if (fallback) fallback.style.display = "flex";
  };

  return (
    <article
      className={`star-video-card ${className}`.trim()}
      data-video-id={id || undefined}
      data-category={category || undefined}
      onClick={handleCardClick}
      onMouseEnter={isHomeMoreCard ? handlePreviewEnter : undefined}
      onMouseLeave={isHomeMoreCard ? handlePreviewLeave : undefined}
    >
      <div
        className={`star-video-card-thumbnail ${isPreviewing ? "is-previewing" : ""} ${
          showThumbnailSkeleton && thumbnail && loadedThumbnail !== thumbnail
            ? "is-loading"
            : ""
        }`}
        onMouseEnter={!isHomeMoreCard ? handlePreviewEnter : undefined}
        onMouseLeave={!isHomeMoreCard ? handlePreviewLeave : undefined}
      >
        <VideoThumbnail
          src={thumbnail}
          alt={title}
          onLoad={() => setLoadedThumbnail(thumbnail)}
          onError={() => setLoadedThumbnail(thumbnail)}
        />

        {playbackUrl && (
          <video
            ref={previewVideoRef}
            className="star-video-card-preview"
            muted
            playsInline
            loop={!isHomeMoreCard}
            preload="none"
            aria-hidden="true"
          />
        )}

        {isHomeMoreCard && isPreviewing && (
          <span className="star-video-card-preview-progress" aria-hidden="true">
            <span style={{ width: `${previewProgress}%` }} />
          </span>
        )}

        <div className="star-video-card-thumbnail-shine" />

        {!isHomeMoreCard && (
          <button
            type="button"
            className="star-video-card-play"
            aria-label={`Play ${title}`}
            onClick={(event) => {
              event.stopPropagation();
              handleCardClick();
            }}
          >
            <PlayIcon />
          </button>
        )}

        <span
          className={`star-video-card-duration ${
            isHomeMoreCard ? "star-video-card-home-duration" : ""
          }`}
        >
          {formattedDuration}
        </span>
      </div>

      <div className="star-video-card-body">
        <button
          type="button"
          className="star-video-card-avatar-wrap star-video-card-channel-button"
          aria-label={`Open ${channelName} channel`}
          onClick={handleChannelClick}
        >
          {channelAvatar ? (
            <img
              className="star-video-card-avatar"
              src={channelAvatar}
              alt={channelName}
              loading="lazy"
              onError={handleAvatarError}
            />
          ) : null}

          <div
            className="star-video-card-avatar-fallback"
            style={{ display: channelAvatar ? "none" : "flex" }}
            aria-hidden="true"
          >
            {channelName.charAt(0).toUpperCase()}
          </div>
        </button>

        <div className="star-video-card-info">
          <h3 className="star-video-card-title" title={title}>
            {title}
          </h3>

          {description && (
            <p className="star-video-card-description">
              {description}
            </p>
          )}

          <button
            type="button"
            className="star-video-card-channel star-video-card-channel-button"
            onClick={handleChannelClick}
            aria-label={`Open ${channelName} channel`}
          >
            <span>{channelName}</span>

            {verified && (
              <span
                className="star-video-card-verified"
                aria-label="Verified channel"
                title="Verified"
              >
                <VerifiedIcon />
              </span>
            )}
          </button>

          <div className="star-video-card-meta">
            <span>{views}</span>
            <span className="star-video-card-dot">•</span>
            <span>{timeAgo}</span>
          </div>
        </div>

        <button
          type="button"
          className="star-video-card-menu"
          aria-label={`More options for ${title}`}
          onClick={handleMenuClick}
        >
          <MoreIcon />
        </button>
      </div>
    </article>
  );
}

export default VideoCard;
