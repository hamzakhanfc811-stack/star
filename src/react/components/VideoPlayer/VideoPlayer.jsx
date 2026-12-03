
import { useEffect, useRef, useState } from "react";
import Hls from "hls.js";

import {
  createPlaybackTracker,
  trackPlaybackStateChange,
} from "../../../lib/analyticsTracking.js";

import {
  recordWatchHistoryForCurrentUser,
} from "../../../lib/profileActivity.js";

import "./VideoPlayer.css";

function PlayerIcon({ name, size = 22 }) {
  const icons = {
    play: <path d="M7 4v16l13-8z" fill="currentColor" stroke="none" />,
    pause: (
      <>
        <path d="M7 5h4v14H7z" fill="currentColor" stroke="none" />
        <path d="M15 5h4v14h-4z" fill="currentColor" stroke="none" />
      </>
    ),
    volume: (
      <>
        <path d="M11 5 6 9H3v6h3l5 4V5Z" />
        <path d="M15 9a5 5 0 0 1 0 6" />
        <path d="M18 6a9 9 0 0 1 0 12" />
      </>
    ),
    mute: (
      <>
        <path d="M11 5 6 9H3v6h3l5 4V5Z" />
        <path d="m16 9 5 6m0-6-5 6" />
      </>
    ),
    settings: (
      <>
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-1.8 1.8-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5v.1h-2.6v-.1a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1-1.8-1.8.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H6.3v-2.6h.1a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.9l-.1-.1 1.8-1.8.1.1a1.7 1.7 0 0 0 1.9.3 1.7 1.7 0 0 0 1-1.5v-.1h2.6v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1 1.8 1.8-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.5 1h.1v2.6h-.1a1.7 1.7 0 0 0-1.5 1Z" />
      </>
    ),
    fullscreen: (
      <path d="M8 3H5a2 2 0 0 0-2 2v3m13-5h3a2 2 0 0 1 2 2v3M3 16v3a2 2 0 0 0 2 2h3m13-5v3a2 2 0 0 1-2 2h-3" />
    ),
    exitFullscreen: (
      <path d="M8 3v5H3m13-5v5h5M3 16h5v5m13-5h-5v5" />
    ),
    pip: (
      <>
        <rect x="3" y="4" width="18" height="16" rx="2" />
        <rect x="12" y="11" width="7" height="6" rx="1" fill="currentColor" />
      </>
    ),
    backward: (
      <>
        <path d="m11 5-9 7 9 7V5Z" fill="currentColor" stroke="none" />
        <path d="m22 5-9 7 9 7V5Z" fill="currentColor" stroke="none" />
      </>
    ),
    forward: (
      <>
        <path d="m13 5 9 7-9 7V5Z" fill="currentColor" stroke="none" />
        <path d="m2 5 9 7-9 7V5Z" fill="currentColor" stroke="none" />
      </>
    ),
    check: <path d="m5 12 4 4L19 6" />,
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {icons[name]}
    </svg>
  );
}

function formatTime(value) {
  if (!Number.isFinite(value) || value < 0) return "0:00";

  const total = Math.floor(value);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;

  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`
    : `${minutes}:${String(seconds).padStart(2, "0")}`;
}

function VideoPlayer({
  playbackId = "",
  videoId = "",
  source = "unknown",
  thumbnail = "",
  title = "STAR Video",
  historyVideo = null,
  autoPlay = false,
  muted = false,
  retryToken = 0,
}) {
  const playerRef = useRef(null);
  const videoRef = useRef(null);
  const hlsRef = useRef(null);
  const controlsTimerRef = useRef(null);
  const playbackReportedRef = useRef(false);

  const [loading, setLoading] = useState(true);
  const [buffering, setBuffering] = useState(false);
  const [error, setError] = useState("");

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(Boolean(muted));

  const [playbackRate, setPlaybackRate] = useState(1);
  const [qualityLevels, setQualityLevels] = useState([]);
  const [selectedQuality, setSelectedQuality] = useState(-1);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsPage, setSettingsPage] = useState("main");
  const [controlsVisible, setControlsVisible] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [seekValue, setSeekValue] = useState(null);

  const cleanPlaybackId =
    typeof playbackId === "string" ? playbackId.trim() : "";

  const videoUrl = cleanPlaybackId
    ? `https://stream.mux.com/${cleanPlaybackId}.m3u8`
    : "";

  // Show one option per actual resolution.
  const qualityOptions = qualityLevels.reduce((list, level) => {
    const key = level.height || level.index;

    if (!list.some((item) => (item.height || item.index) === key)) {
      list.push(level);
    }

    return list;
  }, []).sort((a, b) => a.height - b.height);

  const selectedLevel = qualityLevels.find(
    (level) => level.index === selectedQuality
  );

  const selectedQualityLabel =
    selectedQuality === -1
      ? "Auto"
      : selectedLevel?.height
        ? `${selectedLevel.height}p`
        : "Auto";

  const showControls = () => {
    setControlsVisible(true);

    if (controlsTimerRef.current) {
      clearTimeout(controlsTimerRef.current);
    }

    if (isPlaying) {
      controlsTimerRef.current = setTimeout(() => {
        setControlsVisible(false);
        setSettingsOpen(false);
      }, 3000);
    }
  };

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video || error) return;

    if (video.paused) {
      video.play().catch((playError) => {
        console.warn("STAR play failed:", playError);
      });
    } else {
      video.pause();
    }

    showControls();
  };

  const toggleMute = () => {
    const video = videoRef.current;
    if (!video) return;

    video.muted = !video.muted;
    setIsMuted(video.muted);
    showControls();
  };

  const changeVolume = (value) => {
    const video = videoRef.current;
    if (!video) return;

    const nextVolume = Math.max(0, Math.min(1, Number(value)));

    video.volume = nextVolume;
    video.muted = nextVolume === 0;

    setVolume(nextVolume);
    setIsMuted(nextVolume === 0);
    showControls();
  };

  const seekTo = (value) => {
    const video = videoRef.current;
    if (!video || !Number.isFinite(video.duration)) return;

    const nextTime = Math.max(0, Math.min(Number(value), video.duration));

    video.currentTime = nextTime;
    setCurrentTime(nextTime);
    setSeekValue(null);
    showControls();
  };

  const skip = (seconds) => {
    const video = videoRef.current;
    if (!video) return;

    seekTo(video.currentTime + seconds);
  };

  const changeSpeed = (rate) => {
    const video = videoRef.current;
    if (!video) return;

    video.playbackRate = rate;
    setPlaybackRate(rate);
    setSettingsPage("main");
    setSettingsOpen(false);
    showControls();
  };

  const changeQuality = (levelIndex) => {
    const hls = hlsRef.current;
    if (!hls) return;

    // -1 means automatic adaptive quality.
    hls.currentLevel = levelIndex;

    setSelectedQuality(levelIndex);
    setSettingsPage("main");
    setSettingsOpen(false);
    showControls();
  };

  const toggleFullscreen = async () => {
    const player = playerRef.current;
    if (!player) return;

    try {
      if (!document.fullscreenElement) {
        await player.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch (fullscreenError) {
      console.warn("STAR fullscreen failed:", fullscreenError);
    }
  };

  const togglePiP = async () => {
    const video = videoRef.current;
    if (!video || !document.pictureInPictureEnabled) return;

    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else {
        await video.requestPictureInPicture();
      }
    } catch (pipError) {
      console.warn("STAR Picture-in-Picture failed:", pipError);
    }

    showControls();
  };

  const handleKeyboard = (event) => {
    const target = event.target;

    if (
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      target?.isContentEditable
    ) {
      return;
    }

    const video = videoRef.current;
    if (!video || error) return;

    switch (event.key.toLowerCase()) {
      case " ":
      case "k":
        event.preventDefault();
        togglePlay();
        break;
      case "arrowleft":
        event.preventDefault();
        skip(-5);
        break;
      case "arrowright":
        event.preventDefault();
        skip(5);
        break;
      case "arrowup":
        event.preventDefault();
        changeVolume(Math.min(1, video.volume + 0.05));
        break;
      case "arrowdown":
        event.preventDefault();
        changeVolume(Math.max(0, video.volume - 0.05));
        break;
      case "m":
        toggleMute();
        break;
      case "f":
        toggleFullscreen();
        break;
      case "escape":
        setSettingsOpen(false);
        setSettingsPage("main");
        break;
      default:
        break;
    }

    showControls();
  };

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    let destroyed = false;
    let playbackEnded = false;

    playbackReportedRef.current = false;

    setLoading(true);
    setBuffering(false);
    setError("");
    setQualityLevels([]);
    setSelectedQuality(-1);
    setCurrentTime(0);
    setDuration(0);
    setIsPlaying(false);
    setPlaybackRate(1);
    setSeekValue(null);

    // Keep the player's media volume at full level.
    // The device's own volume controls the actual output.
    video.volume = 1;
    video.muted = Boolean(muted);
    video.playbackRate = 1;

    setVolume(1);
    setIsMuted(Boolean(muted));

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    video.pause();
    video.removeAttribute("src");
    video.load();

    if (!videoUrl) {
      setLoading(false);
      setError("This video does not have a valid playback source.");
      return;
    }

    const tracker = videoId
      ? createPlaybackTracker(videoId, source)
      : null;

    const handleVideoError = () => {
      if (destroyed) return;

      console.error("STAR video error:", video.error);
      setLoading(false);
      setBuffering(false);
      setError("Unable to play this video.");
    };

    const handleLoadedMetadata = () => {
      if (destroyed) return;

      setLoading(false);
      setDuration(Number.isFinite(video.duration) ? video.duration : 0);
      setCurrentTime(video.currentTime || 0);
    };

    const handleDurationChange = () => {
      if (!destroyed && Number.isFinite(video.duration)) {
        setDuration(video.duration);
      }
    };

    const handleCanPlay = () => {
      if (destroyed) return;

      setLoading(false);
      setBuffering(false);
      setError("");

      if (autoPlay) {
        video.play().catch((playError) => {
          console.warn("STAR autoplay was blocked:", playError);
        });
      }
    };

    const handlePlaying = () => {
      if (destroyed) return;

      playbackEnded = false;
      setIsPlaying(true);
      setLoading(false);
      setBuffering(false);

      if (tracker) {
        trackPlaybackStateChange(tracker, true, video.currentTime);
      }

      if (!playbackReportedRef.current && historyVideo?.id) {
        playbackReportedRef.current = true;

        recordWatchHistoryForCurrentUser(historyVideo).catch((historyError) => {
          console.error("STAR watch history failed:", historyError);
        });
      }
    };

    const handlePause = () => {
      if (destroyed) return;

      setIsPlaying(false);

      if (!playbackEnded && tracker) {
        trackPlaybackStateChange(tracker, false, video.currentTime);
      }

      setControlsVisible(true);
    };

    const handleTimeUpdate = () => {
      if (destroyed) return;

      setCurrentTime(video.currentTime || 0);

      if (tracker && !playbackEnded) {
        tracker.progress(video.currentTime);
      }
    };

    const handleEnded = () => {
      if (destroyed) return;

      playbackEnded = true;
      setIsPlaying(false);
      setControlsVisible(true);

      if (tracker) {
        tracker.complete(video.currentTime);
      }

      playbackReportedRef.current = false;
    };

    const handleWaiting = () => {
      if (!destroyed) setBuffering(true);
    };

    const handleVolumeChange = () => {
      if (destroyed) return;

      setVolume(video.volume);
      setIsMuted(video.muted);
    };

    video.addEventListener("error", handleVideoError);
    video.addEventListener("loadedmetadata", handleLoadedMetadata);
    video.addEventListener("durationchange", handleDurationChange);
    video.addEventListener("canplay", handleCanPlay);
    video.addEventListener("playing", handlePlaying);
    video.addEventListener("pause", handlePause);
    video.addEventListener("timeupdate", handleTimeUpdate);
    video.addEventListener("ended", handleEnded);
    video.addEventListener("waiting", handleWaiting);
    video.addEventListener("volumechange", handleVolumeChange);

    if (Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: false,
        backBufferLength: 90,
        maxBufferLength: 30,
        maxMaxBufferLength: 60,
        startLevel: -1,
        manifestLoadingMaxRetry: 4,
        manifestLoadingRetryDelay: 1000,
        levelLoadingMaxRetry: 4,
        levelLoadingRetryDelay: 1000,
        fragLoadingMaxRetry: 4,
        fragLoadingRetryDelay: 1000,
      });

      hlsRef.current = hls;

      hls.on(Hls.Events.MANIFEST_PARSED, (_, data) => {
        if (destroyed) return;

        const levels = (hls.levels || []).map((level, index) => ({
          index,
          height: level.height || 0,
          bitrate: level.bitrate || 0,
        }));

        setQualityLevels(levels);
        setLoading(false);
        setError("");

        console.log("STAR available video qualities:", levels);
      });

      hls.on(Hls.Events.ERROR, (_, data) => {
        if (destroyed || !data?.fatal) return;

        console.error("STAR HLS error:", data);

        if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
          setLoading(true);
          hls.startLoad();
          return;
        }

        if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
          try {
            hls.recoverMediaError();
            setLoading(true);
            setError("");
          } catch (recoveryError) {
            console.error("STAR media recovery failed:", recoveryError);
            setLoading(false);
            setError("The STAR video could not be decoded.");
          }

          return;
        }

        setLoading(false);
        setError("Unable to load this STAR video.");
      });

      hls.loadSource(videoUrl);
      hls.attachMedia(video);
    } else if (video.canPlayType("application/vnd.apple.mpegurl")) {
      video.src = videoUrl;
      video.load();

      if (autoPlay) {
        video.play().catch((playError) => {
          console.warn("STAR autoplay was blocked:", playError);
        });
      }
    } else {
      setLoading(false);
      setError("This browser does not support STAR video playback.");
    }

    return () => {
      destroyed = true;

      video.removeEventListener("error", handleVideoError);
      video.removeEventListener("loadedmetadata", handleLoadedMetadata);
      video.removeEventListener("durationchange", handleDurationChange);
      video.removeEventListener("canplay", handleCanPlay);
      video.removeEventListener("playing", handlePlaying);
      video.removeEventListener("pause", handlePause);
      video.removeEventListener("timeupdate", handleTimeUpdate);
      video.removeEventListener("ended", handleEnded);
      video.removeEventListener("waiting", handleWaiting);
      video.removeEventListener("volumechange", handleVolumeChange);

      if (tracker) {
        tracker.dispose(video.currentTime);
      }

      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }

      video.pause();
      video.removeAttribute("src");
      video.load();

      if (controlsTimerRef.current) {
        clearTimeout(controlsTimerRef.current);
      }
    };
  }, [videoUrl, videoId, source, autoPlay, muted, retryToken]);

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };

    document.addEventListener("fullscreenchange", handleFullscreenChange);

    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (controlsTimerRef.current) {
        clearTimeout(controlsTimerRef.current);
      }
    };
  }, []);

  const progress = duration > 0 ? (currentTime / duration) * 100 : 0;
  const displayedTime = seekValue === null ? currentTime : seekValue;

  const bufferedPercent = (() => {
    const video = videoRef.current;

    if (!video || !video.buffered.length || !duration) return 0;

    try {
      return (video.buffered.end(video.buffered.length - 1) / duration) * 100;
    } catch {
      return 0;
    }
  })();

  return (
    <div
      ref={playerRef}
      className={`star-video-player ${controlsVisible ? "controls-visible" : "controls-hidden"} ${isFullscreen ? "is-fullscreen" : ""}`}
      onMouseMove={showControls}
      onMouseLeave={() => {
        if (isPlaying) {
          setControlsVisible(false);
          setSettingsOpen(false);
        }
      }}
      onTouchStart={showControls}
      onKeyDown={handleKeyboard}
      tabIndex={0}
      role="group"
      aria-label={`${title} video player`}
    >
      <video
        ref={videoRef}
        className="star-video-player-video"
        poster={thumbnail || undefined}
        autoPlay={autoPlay}
        muted={Boolean(muted)}
        playsInline
        preload="auto"
        controls={false}
        onClick={togglePlay}
        onDoubleClick={toggleFullscreen}
        aria-label={title}
      />

      {!isPlaying && !loading && !error && (
        <button
          type="button"
          className="star-video-player-center-play"
          onClick={togglePlay}
          aria-label="Play video"
        >
          <PlayerIcon name="play" size={32} />
        </button>
      )}

      {(loading || buffering) && !error && (
        <div className="star-video-player-loading">
          <span />
        </div>
      )}

      <div className="star-video-player-top-gradient">
        <div className="star-video-player-title">{title}</div>
      </div>

      <div
        className="star-video-player-controls"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="star-video-player-progress-wrap">
          <input
            className="star-video-player-progress"
            type="range"
            min="0"
            max={duration || 0}
            step="0.1"
            value={displayedTime}
            style={{
              "--progress": `${progress}%`,
              "--buffered": `${bufferedPercent}%`,
            }}
            onChange={(event) => {
              setSeekValue(Number(event.target.value));
            }}
            onPointerUp={(event) => seekTo(event.currentTarget.value)}
            onBlur={(event) => {
              if (seekValue !== null) seekTo(event.currentTarget.value);
            }}
            aria-label="Seek video"
          />
        </div>

        <div className="star-video-player-control-row">
          <div className="star-video-player-control-left">
            <button
              type="button"
              className="star-player-icon-button"
              onClick={togglePlay}
              aria-label={isPlaying ? "Pause" : "Play"}
              title="Play/Pause (K)"
            >
              <PlayerIcon name={isPlaying ? "pause" : "play"} />
            </button>

            <button
              type="button"
              className="star-player-icon-button"
              onClick={() => skip(-10)}
              aria-label="Back 10 seconds"
              title="Back 10 seconds"
            >
              <PlayerIcon name="backward" />
            </button>

            <button
              type="button"
              className="star-player-icon-button"
              onClick={() => skip(10)}
              aria-label="Forward 10 seconds"
              title="Forward 10 seconds"
            >
              <PlayerIcon name="forward" />
            </button>

            <div className="star-player-volume-group">
              <button
                type="button"
                className="star-player-icon-button"
                onClick={toggleMute}
                aria-label={isMuted ? "Unmute" : "Mute"}
                title="Mute (M)"
              >
                <PlayerIcon name={isMuted ? "mute" : "volume"} />
              </button>

              <input
                className="star-player-volume"
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={isMuted ? 0 : volume}
                onChange={(event) => changeVolume(event.target.value)}
                aria-label="Volume"
              />
            </div>

            <div className="star-player-time">
              <span>{formatTime(displayedTime)}</span>
              <span>/</span>
              <span>{formatTime(duration)}</span>
            </div>
          </div>

          <div className="star-video-player-control-right">
            {document.pictureInPictureEnabled && (
              <button
                type="button"
                className="star-player-icon-button star-player-pip"
                onClick={togglePiP}
                aria-label="Picture in Picture"
                title="Picture in Picture"
              >
                <PlayerIcon name="pip" />
              </button>
            )}

            <div className="star-player-settings-wrap">
              <button
                type="button"
                className={`star-player-icon-button ${settingsOpen ? "active" : ""}`}
                onClick={() => {
                  setSettingsOpen((open) => !open);
                  setSettingsPage("main");
                  showControls();
                }}
                aria-label="Settings"
                title="Settings"
              >
                <PlayerIcon name="settings" />
              </button>

              {settingsOpen && (
                <div className="star-player-settings-menu">
                  {settingsPage === "main" ? (
                    <>
                      <div className="star-player-settings-heading">
                        Settings
                      </div>

                      <button
                        type="button"
                        className="star-player-settings-item"
                        onClick={() => setSettingsPage("quality")}
                      >
                        <span>Quality</span>
                        <span>{selectedQualityLabel} ›</span>
                      </button>

                      <button
                        type="button"
                        className="star-player-settings-item"
                        onClick={() => setSettingsPage("speed")}
                      >
                        <span>Playback speed</span>
                        <span>
                          {playbackRate === 1 ? "Normal" : `${playbackRate}x`} ›
                        </span>
                      </button>
                    </>
                  ) : (
                    <>
                      <div className="star-player-settings-heading">
                        <button
                          type="button"
                          className="star-player-settings-back"
                          onClick={() => setSettingsPage("main")}
                        >
                          ‹
                        </button>
                        {settingsPage === "quality" ? "Quality" : "Playback speed"}
                      </div>

                      {settingsPage === "quality" && (
                        <>
                          <button
                            type="button"
                            className="star-player-settings-option"
                            onClick={() => changeQuality(-1)}
                          >
                            <span>
                              {selectedQuality === -1 && <PlayerIcon name="check" size={17} />}
                              Auto
                            </span>
                          </button>

                          {qualityOptions.map((level) => (
                            <button
                              type="button"
                              key={level.index}
                              className="star-player-settings-option"
                              onClick={() => changeQuality(level.index)}
                            >
                              <span>
                                {selectedQuality === level.index && (
                                  <PlayerIcon name="check" size={17} />
                                )}
                                {level.height
                                  ? `${level.height}p`
                                  : `${Math.round(level.bitrate / 1000)} kbps`}
                              </span>
                            </button>
                          ))}

                          {qualityOptions.length === 0 && (
                            <div className="star-player-settings-empty">
                              Quality selection is unavailable for this playback mode.
                            </div>
                          )}
                        </>
                      )}

                      {settingsPage === "speed" &&
                        [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].map((rate) => (
                          <button
                            type="button"
                            key={rate}
                            className="star-player-settings-option"
                            onClick={() => changeSpeed(rate)}
                          >
                            <span>
                              {playbackRate === rate && (
                                <PlayerIcon name="check" size={17} />
                              )}
                              {rate === 1 ? "Normal" : `${rate}x`}
                            </span>
                          </button>
                        ))}
                    </>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              className="star-player-icon-button"
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
              title="Fullscreen (F)"
            >
              <PlayerIcon name={isFullscreen ? "exitFullscreen" : "fullscreen"} />
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="star-video-player-error">
          <div className="star-video-player-error-icon">!</div>
          <strong>Video unavailable</strong>
          <span>{error}</span>
          <button
            type="button"
            className="star-video-player-retry"
            onClick={() => window.location.reload()}
          >
            Retry
          </button>
        </div>
      )}
    </div>
  );
}

export default VideoPlayer;
