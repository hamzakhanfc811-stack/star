
import "./MobileVideoCard.css";
import VideoThumbnail from "../../components/VideoThumbnail.jsx";

function normalizeMediaSource(value) {
  const source = String(value || "").trim();

  if (!source) {
    return "";
  }

  if (
    /^https?:\/\//i.test(source) ||
    /^data:/i.test(source) ||
    source.startsWith("blob:")
  ) {
    return source;
  }

  return source;
}

function formatDuration(seconds) {
  const total = Math.max(0, Math.round(Number(seconds) || 0));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const remainder = total % 60;

  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, "0")}:${String(
      remainder
    ).padStart(2, "0")}`;
  }

  return `${String(minutes).padStart(2, "0")}:${String(remainder).padStart(
    2,
    "0"
  )}`;
}

function formatViews(value) {
  const numeric = Number(value);

  if (!Number.isFinite(numeric)) return "0 views";

  if (numeric >= 1000000000) {
    return `${(numeric / 1000000000).toFixed(1).replace(/\.0$/, "")}B views`;
  }

  if (numeric >= 1000000) {
    return `${(numeric / 1000000).toFixed(1).replace(/\.0$/, "")}M views`;
  }

  if (numeric >= 1000) {
    return `${(numeric / 1000).toFixed(1).replace(/\.0$/, "")}K views`;
  }

  return `${numeric} views`;
}

function formatUploadTime(video) {
  if (video.timeAgo) return video.timeAgo;
  const timestamp = video.published_at || video.created_at;
  if (!timestamp) return "";

  const date = new Date(timestamp);
  return Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
      });
}

export default function MobileVideoCard({ video }) {
  if (!video) return null;

  const thumbnail = normalizeMediaSource(video.thumbnail || video.image || video.thumbnailUrl || "");
  const title = video.title || "Untitled video";

  const channelName =
    video.channelName || video.channel_name || "STAR Creator";

  const channelAvatar = normalizeMediaSource(
    video.channelAvatar || video.channel_avatar || video.avatar || ""
  );

  const hasViewCount =
    video.view_count !== null &&
    video.view_count !== undefined &&
    Number.isFinite(Number(video.view_count));
  const views = hasViewCount
    ? formatViews(video.view_count)
    : "Views unavailable";
  const uploadTime = formatUploadTime(video);
  const duration = formatDuration(video.duration || 0);

  const handleClick = () => {
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("star:open-video", {
          detail: { video },
        })
      );
    }
  };

  return (
    <article
      className="mobile-video-card"
      onClick={handleClick}
      role="button"
      tabIndex={0}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          handleClick();
        }
      }}
      aria-label={`Play ${title}`}
    >
      {/* Video Thumbnail */}
      <div className="mobile-video-thumb-wrap">
        <VideoThumbnail src={thumbnail} alt={title} />

        <span className="mobile-video-duration">{duration}</span>
      </div>

      {/* Video Information */}
      <div className="mobile-video-meta">
        <div className="mobile-video-avatar">
          {channelAvatar ? (
            <img
              src={channelAvatar}
              alt={channelName}
              loading="lazy"
              onError={(event) => {
                event.currentTarget.style.display = "none";
                event.currentTarget.parentElement.querySelector(".mobile-video-avatar-fallback").style.display = "inline-flex";
              }}
            />
          ) : null}
          <span className="mobile-video-avatar-fallback" style={{ display: channelAvatar ? "none" : "inline-flex" }}>
            {String(channelName || "S").charAt(0).toUpperCase()}
          </span>
        </div>

        <div className="mobile-video-copy">
          <h3 title={title}>{title}</h3>

          <div className="mobile-video-channel">
            <span>{channelName}</span>
          </div>

          <div className="mobile-video-stats">
            <span>
              {views}
              {uploadTime ? ` · ${uploadTime}` : ""}
            </span>
          </div>
        </div>

        <button
          type="button"
          className="mobile-video-more"
          aria-label="More video options"
          onClick={(event) => {
            event.stopPropagation();
            window.dispatchEvent(
              new CustomEvent("star:video-menu", {
                detail: { video },
              })
            );
          }}
        >
          <span></span>
          <span></span>
          <span></span>
        </button>
      </div>
    </article>
  );
}
