import { useState } from "react";
import "./VideoThumbnail.css";

export default function VideoThumbnail({
  src,
  alt = "",
  loading = "lazy",
  className = "",
  onLoad,
  onError,
}) {
  const source = typeof src === "string" ? src.trim() : "";
  const [failedSource, setFailedSource] = useState("");
  const hasImage = Boolean(source && source !== failedSource);
  const imageClassName = ["star-video-thumbnail-image", className]
    .filter(Boolean)
    .join(" ");

  return (
    <>
      {hasImage && (
        <img
          className={imageClassName}
          src={source}
          alt={alt}
          loading={loading}
          onLoad={onLoad}
          onError={(event) => {
            setFailedSource(source);
            onError?.(event);
          }}
        />
      )}
      <span
        className={`star-video-thumbnail-fallback${
          hasImage ? " is-hidden" : ""
        }`}
        aria-hidden="true"
      >
        <span>STAR</span>
      </span>
    </>
  );
}