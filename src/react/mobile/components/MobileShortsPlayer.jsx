import { useEffect, useRef, useState } from "react";
import Hls from "hls.js";
import "./MobileShortsPlayer.css";

export default function MobileShortsPlayer({
  video,
  videoRef,
  muted = true,
  shouldPlay = false,
  retryToken = 0,
  onPlayingChange,
  onPlaybackFailure,
  onPlaybackEnded,
  onRetry,
}) {
  const localRef = useRef(null);
  const hlsRef = useRef(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const playbackId =
    typeof video?.mux_playback_id === "string" && /^[A-Za-z0-9_-]+$/.test(video.mux_playback_id)
      ? video.mux_playback_id
      : "";
  const playbackUrl = playbackId
    ? `https://stream.mux.com/${playbackId}.m3u8`
    : "";
  const poster = playbackId
    ? `https://image.mux.com/${playbackId}/thumbnail.jpg?width=1080&height=1920&fit_mode=crop`
    : video?.thumbnail_url || "";

  useEffect(() => {
    const node = videoRef?.current || localRef.current;
    if (!node) return;

    let destroyed = false;
    setLoading(true);
    setError("");

    const handlePlaying = () => {
      setLoading(false);
      setError("");
      onPlayingChange?.(true);
    };
    const handlePause = () => onPlayingChange?.(false);
    const handleEnded = () => onPlaybackEnded?.();
    const handleError = () => {
      const message = "Unable to load this Short.";
      setLoading(false);
      setError(message);
      onPlaybackFailure?.();
    };

    node.addEventListener("playing", handlePlaying);
    node.addEventListener("pause", handlePause);
    node.addEventListener("ended", handleEnded);
    node.addEventListener("error", handleError);

    if (!playbackUrl) {
      setLoading(false);
      setError("This Short has no verified playback source.");
      onPlaybackFailure?.();
      return () => {
        node.removeEventListener("playing", handlePlaying);
        node.removeEventListener("pause", handlePause);
        node.removeEventListener("ended", handleEnded);
        node.removeEventListener("error", handleError);
      };
    }

    if (Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        maxBufferLength: 30,
        manifestLoadingMaxRetry: 3,
        levelLoadingMaxRetry: 3,
        fragLoadingMaxRetry: 3,
      });
      hlsRef.current = hls;
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        if (!destroyed) setLoading(false);
      });
      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (!destroyed && data?.fatal) {
          if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
            hls.startLoad();
            return;
          }
          setLoading(false);
          setError("Unable to load this Short.");
          onPlaybackFailure?.();
        }
      });
      hls.loadSource(playbackUrl);
      hls.attachMedia(node);
    } else if (node.canPlayType("application/vnd.apple.mpegurl")) {
      node.src = playbackUrl;
      node.load();
    } else {
      setLoading(false);
      setError("This browser does not support HLS playback.");
      onPlaybackFailure?.();
    }

    return () => {
      destroyed = true;
      node.removeEventListener("playing", handlePlaying);
      node.removeEventListener("pause", handlePause);
      node.removeEventListener("ended", handleEnded);
      node.removeEventListener("error", handleError);
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
      node.pause();
      node.removeAttribute("src");
      node.load();
    };
  }, [playbackUrl, retryToken]);

  useEffect(() => {
    const node = videoRef?.current || localRef.current;
    if (!node) return;
    node.muted = Boolean(muted);
    if (shouldPlay) {
      node.play().catch(() => {
        onPlaybackFailure?.();
      });
    } else {
      node.pause();
    }
  }, [muted, shouldPlay, playbackUrl, retryToken]);

  return (
    <div className="mobile-shorts-player">
      <video
        ref={(node) => {
          localRef.current = node;
          if (typeof videoRef === "object" && videoRef) videoRef.current = node;
        }}
        className="mobile-shorts-video"
        poster={poster || undefined}
        muted={Boolean(muted)}
        playsInline
        preload="auto"
        aria-label={video?.title || "STAR Short"}
      />
      {(loading || error) && (
        <div className="mobile-shorts-player-status">
          {error ? (
            <>
              <span>{error}</span>
              <button type="button" onClick={() => onRetry?.()}>Retry</button>
            </>
          ) : (
            <><span className="mobile-shorts-spinner" /><span>Loading Short…</span></>
          )}
        </div>
      )}
    </div>
  );
}
