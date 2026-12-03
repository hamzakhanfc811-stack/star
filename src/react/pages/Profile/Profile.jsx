
import { useEffect, useState } from "react";
import "./Profile.css";
import VideoThumbnail from "../../components/VideoThumbnail.jsx";

import {
  fetchChannelForCurrentUser,
  fetchLikedVideosForCurrentUser,
  fetchProfileForCurrentUser,
} from "../../../lib/starData.js";

import {
  fetchWatchHistoryForUser,
  getWatchHistoryKey,
  readWatchHistory,
} from "../../../lib/profileActivity.js";

import {
  isSupabaseConfigured,
  supabase,
} from "../../../supabase.js";

const HISTORY_PAGE_SIZE = 5;

/* =========================================================
   ICONS
========================================================= */

function UserIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="8" r="3.5" />
      <path d="M5 20c.8-3.5 3.1-5.5 7-5.5s6.2 2 7 5.5" />
    </svg>
  );
}

function ArrowIcon({ direction = "right" }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={direction === "left" ? "is-reversed" : ""}
    >
      <path d="m9 18 6-6-6-6" />
    </svg>
  );
}

function VerifiedIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="currentColor"
        d="M12 2.5 14 4l2.5-.2.9 2.3 2.1 1.3-.7 2.4.7 2.4-2.1 1.3-.9 2.3-2.5-.2-2 1.5-2-1.5-2.5.2-.9-2.3-2.1-1.3.7-2.4-.7-2.4 2.1-1.3.9-2.3L10 4z"
      />
      <path
        fill="#fff"
        d="m10.4 13.8-2.2-2.2 1.1-1.1 1.1 1.1 3.9-3.9 1.1 1.1z"
      />
    </svg>
  );
}

function formatWatchTime(value) {
  if (!value) {
    return "";
  }

  const timestamp = new Date(value).getTime();

  if (Number.isNaN(timestamp)) {
    return "";
  }

  const minutes = Math.max(
    1,
    Math.floor((Date.now() - timestamp) / 60000)
  );

  if (minutes < 60) {
    return `Watched ${minutes}m ago`;
  }

  const hours = Math.floor(minutes / 60);

  if (hours < 24) {
    return `Watched ${hours}h ago`;
  }

  const days = Math.floor(hours / 24);

  return `Watched ${days}d ago`;
}

function formatVideoDuration(video) {
  if (video.durationFormatted) {
    return video.durationFormatted;
  }

  const duration = Number(
    video.duration ?? video.duration_seconds
  );

  if (!Number.isFinite(duration) || duration <= 0) {
    return "";
  }

  const seconds = Math.floor(duration % 60);
  const minutes = Math.floor(duration / 60) % 60;
  const hours = Math.floor(duration / 3600);

  return hours
    ? `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`
    : `${minutes}:${String(seconds).padStart(2, "0")}`;
}

/* =========================================================
   VIDEO PREVIEW
========================================================= */

function HistoryVideo({ video, onClick }) {
  const thumbnail =
    video.thumbnail ||
    video.thumbnailUrl ||
    video.thumbnail_url ||
    "";

  const isShort =
    video.isShort ||
    video.is_short ||
    video.type === "short" ||
    video.type === "shorts";

  return (
    <button
      type="button"
      className="star-profile-history-video"
      onClick={() => onClick(video)}
    >
      <div className="star-profile-history-thumbnail">
        <VideoThumbnail
          src={thumbnail}
          alt={video.title || "Watched video"}
        />

        <span className="star-profile-history-play">
          ▶
        </span>

        {formatVideoDuration(video) && (
          <span className="star-profile-history-duration">
            {formatVideoDuration(video)}
          </span>
        )}

        {isShort && (
          <span className="star-profile-history-short">
            SHORT
          </span>
        )}
      </div>

      <span className="star-profile-history-title">
        {video.title || "Untitled video"}
      </span>

      <span className="star-profile-history-channel">
        {video.channelName ||
          video.channel ||
          "STAR Creator"}
      </span>

      <span className="star-profile-history-meta">
        {formatWatchTime(video.watchedAt) ||
          (video.likedAt
            ? `Liked ${new Date(video.likedAt).toLocaleDateString()}`
            : "")}
      </span>
    </button>
  );
}

/* =========================================================
   WATCH HISTORY SECTION
========================================================= */

function WatchHistory({
  history,
  onVideoClick,
  onViewAll,
}) {
  const [currentPage, setCurrentPage] = useState(0);

  const totalPages = Math.max(
    1,
    Math.ceil(history.length / HISTORY_PAGE_SIZE)
  );

  useEffect(() => {
    setCurrentPage((page) =>
      Math.min(page, totalPages - 1)
    );
  }, [totalPages]);

  const startIndex =
    currentPage * HISTORY_PAGE_SIZE;

  const visibleVideos = history.slice(
    startIndex,
    startIndex + HISTORY_PAGE_SIZE
  );

  const previousPage = () => {
    setCurrentPage((page) =>
      Math.max(0, page - 1)
    );
  };

  const nextPage = () => {
    setCurrentPage((page) =>
      Math.min(totalPages - 1, page + 1)
    );
  };

  return (
    <section className="star-profile-history-section">
      <div className="star-profile-history-header">
        <div>
          <h2>Watch History</h2>
          <p>
            Your latest videos and Shorts, in order of when you watched them.
          </p>
        </div>

        <div className="star-profile-history-actions">
          <button
            type="button"
            className="star-profile-view-all"
            onClick={onViewAll}
          >
            View all
          </button>

          <div className="star-profile-history-arrows">
            <button
              type="button"
              aria-label="Previous history videos"
              onClick={previousPage}
              disabled={currentPage === 0}
            >
              <ArrowIcon direction="left" />
            </button>

            <button
              type="button"
              aria-label="Next history videos"
              onClick={nextPage}
              disabled={currentPage >= totalPages - 1}
            >
              <ArrowIcon />
            </button>
          </div>
        </div>
      </div>

      {visibleVideos.length > 0 ? (
        <div className="star-profile-history-grid">
          {visibleVideos.map((video, index) => (
            <HistoryVideo
              key={video.id || `${startIndex}-${index}`}
              video={video}
              onClick={onVideoClick}
            />
          ))}
        </div>
      ) : (
        <div className="star-profile-history-empty">
          <span
            className="star-profile-history-empty-icon"
            aria-hidden="true"
          >
            ◷
          </span>

          <h3>Your watch history starts here</h3>

          <p>
            Videos and Shorts you watch will appear here.
          </p>
        </div>
      )}

      {history.length > 0 && (
        <div className="star-profile-history-pagination">
          {currentPage + 1} / {totalPages}
        </div>
      )}
    </section>
  );
}

/* =========================================================
   LIKED VIDEOS SECTION
========================================================= */

function LikedVideos({
  videos,
  loading,
  error,
  onVideoClick,
  onViewAll,
}) {
  return (
    <section className="star-profile-history-section">
      <div className="star-profile-history-header">
        <div>
          <h2>Liked videos</h2>
          <p>Videos you’ve liked on STAR.</p>
        </div>

        <button
          type="button"
          className="star-profile-view-all"
          onClick={onViewAll}
          disabled={loading || Boolean(error)}
        >
          View all
        </button>
      </div>

      {loading ? (
        <p className="star-profile-data-state">
          Loading your liked videos…
        </p>
      ) : error ? (
        <p
          className="star-profile-data-state is-error"
          role="alert"
        >
          {error}
        </p>
      ) : videos.length ? (
        <div className="star-profile-history-grid">
          {videos.slice(0, HISTORY_PAGE_SIZE).map((video) => (
            <HistoryVideo
              key={video.id}
              video={video}
              onClick={onVideoClick}
            />
          ))}
        </div>
      ) : (
        <div className="star-profile-history-empty">
          <span
            className="star-profile-history-empty-icon"
            aria-hidden="true"
          >
            ♡
          </span>

          <h3>Videos you like will appear here</h3>

          <p>
            Like a video while watching to build your collection.
          </p>
        </div>
      )}
    </section>
  );
}

/* =========================================================
   PROFILE ACTIVITY
========================================================= */

function ProfileActivity({
  type,
  videos,
  error,
  onBack,
  onVideoClick,
}) {
  const title =
    type === "history"
      ? "Watch history"
      : "Liked videos";

  const description =
    type === "history"
      ? "Your recently watched videos and Shorts."
      : "Videos you’ve liked on STAR.";

  return (
    <section className="star-profile-activity">
      <button
        type="button"
        className="star-profile-back"
        onClick={onBack}
      >
        <ArrowIcon direction="left" />
        Back to profile
      </button>

      <div className="star-profile-activity-heading">
        <h1>{title}</h1>
        <p>{description}</p>
      </div>

      {error ? (
        <p
          className="star-profile-data-state is-error"
          role="alert"
        >
          {error}
        </p>
      ) : videos.length ? (
        <div className="star-profile-history-grid">
          {videos.map((video, index) => (
            <HistoryVideo
              key={video.id || index}
              video={video}
              onClick={onVideoClick}
            />
          ))}
        </div>
      ) : (
        <div className="star-profile-history-empty">
          <h3>
            {type === "history"
              ? "Your watch history starts here"
              : "Videos you like will appear here"}
          </h3>

          <p>
            {type === "history"
              ? "Videos and Shorts you watch will be collected here."
              : "Like a video while watching to build your collection."}
          </p>
        </div>
      )}
    </section>
  );
}

/* =========================================================
   PROFILE
========================================================= */

function Profile() {
  const [profile, setProfile] = useState(null);

  const [history, setHistory] = useState([]);

  const [likedVideos, setLikedVideos] = useState([]);

  const [likedLoading, setLikedLoading] = useState(true);

  const [likedError, setLikedError] = useState("");

  const [activityType, setActivityType] = useState("");

  const [loading, setLoading] = useState(true);

  const [loadError, setLoadError] = useState(false);

  const [actionError, setActionError] = useState("");

  const [accountActionBusy, setAccountActionBusy] = useState(false);

  /* ---------------------------------------------------------
     LOAD PROFILE
  --------------------------------------------------------- */

  useEffect(() => {
    let isMounted = true;

    async function loadProfile() {
      try {
        const nextProfile =
          await fetchProfileForCurrentUser();

        if (!isMounted) return;

        setProfile(nextProfile);

        setHistory(readWatchHistory(nextProfile?.id));

        if (nextProfile?.id) {
          try {
            const watchedVideos =
              await fetchWatchHistoryForUser(nextProfile.id);

            if (isMounted) {
              setHistory(watchedVideos);
            }
          } catch (error) {
            console.error(
              "STAR watch history lookup failed:",
              error
            );
          }

          setLikedLoading(true);

          try {
            const videos =
              await fetchLikedVideosForCurrentUser();

            if (isMounted) {
              setLikedVideos(videos);
              setLikedError("");
            }
          } catch (error) {
            console.error(
              "STAR liked videos lookup failed:",
              error
            );

            if (isMounted) {
              setLikedError(
                "Liked videos could not be loaded. Please try again later."
              );
            }
          } finally {
            if (isMounted) {
              setLikedLoading(false);
            }
          }
        } else {
          setLikedVideos([]);
          setLikedLoading(false);
        }
      } catch (error) {
        console.error(
          "STAR profile loading failed:",
          error
        );

        if (isMounted) {
          setLoadError(true);
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    }

    loadProfile();

    return () => {
      isMounted = false;
    };
  }, []);

  /* ---------------------------------------------------------
     WATCH HISTORY SYNC
  --------------------------------------------------------- */

  useEffect(() => {
    const handleStorageChange = (event) => {
      if (
        profile?.id &&
        event.key === getWatchHistoryKey(profile.id)
      ) {
        setHistory(readWatchHistory(profile.id));
      }
    };

    const handleHistoryUpdate = async (event) => {
      if (event.detail?.userId === profile?.id) {
        setHistory(
          event.detail.history ||
          readWatchHistory(profile.id)
        );

        try {
          const watchedVideos =
            await fetchWatchHistoryForUser(profile.id);

          setHistory(watchedVideos);
        } catch (error) {
          console.error(
            "STAR watch history refresh failed:",
            error
          );
        }
      }
    };

    window.addEventListener(
      "star:profile-history-updated",
      handleHistoryUpdate
    );

    window.addEventListener(
      "storage",
      handleStorageChange
    );

    return () => {
      window.removeEventListener(
        "star:profile-history-updated",
        handleHistoryUpdate
      );

      window.removeEventListener(
        "storage",
        handleStorageChange
      );
    };
  }, [profile?.id]);

  /* ---------------------------------------------------------
     VIDEO CLICK
  --------------------------------------------------------- */

  const handleVideoClick = (video) => {
    window.dispatchEvent(
      new CustomEvent("star:open-video", {
        detail: { video },
      })
    );
  };

  /* ---------------------------------------------------------
     PROFILE NAVIGATION
  --------------------------------------------------------- */

  const handleViewChannel = async () => {
    setActionError("");

    try {
      const channel =
        await fetchChannelForCurrentUser();

      if (!channel?.id) {
        throw new Error(
          "Your STAR channel is not available yet."
        );
      }

      window.dispatchEvent(
        new CustomEvent("star:open-channel", {
          detail: { channel },
        })
      );
    } catch (error) {
      console.error(
        "STAR channel navigation failed:",
        error
      );

      setActionError(
        error?.message ||
        "Unable to open your channel."
      );
    }
  };

  const handleViewAllHistory = () => {
    setActivityType("history");
  };

  const handleViewAllLiked = () => {
    setActivityType("liked");
  };

  /* ---------------------------------------------------------
     SWITCH ACCOUNT
  --------------------------------------------------------- */

  const handleSwitchAccount = async () => {
    setActionError("");

    if (!isSupabaseConfigured) {
      setActionError(
        "Account switching is unavailable until Supabase is configured."
      );
      return;
    }

    setAccountActionBusy(true);

    try {
      const { error } =
        await supabase.auth.signOut();

      if (error) {
        throw error;
      }

      window.dispatchEvent(
        new CustomEvent("star:auth-logout")
      );

      window.dispatchEvent(
        new CustomEvent("star:open-auth")
      );
    } catch (error) {
      console.error(
        "STAR account switch failed:",
        error
      );

      setActionError(
        error?.message ||
        "Unable to switch accounts."
      );
    } finally {
      setAccountActionBusy(false);
    }
  };

  /* ---------------------------------------------------------
     GOOGLE ACCOUNT
  --------------------------------------------------------- */

  const handleGoogleAccount = async () => {
    setActionError("");

    if (!isSupabaseConfigured) {
      setActionError(
        "Google account linking is unavailable until Supabase is configured."
      );
      return;
    }

    setAccountActionBusy(true);

    try {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError) {
        throw userError;
      }

      if (!user) {
        window.dispatchEvent(
          new CustomEvent("star:open-auth")
        );
        return;
      }

      const hasGoogleIdentity =
        user.identities?.some(
          (identity) =>
            identity.provider === "google"
        );

      if (hasGoogleIdentity) {
        window.location.assign(
          "https://myaccount.google.com/"
        );
        return;
      }

      const { error } =
        await supabase.auth.linkIdentity({
          provider: "google",
          options: {
            redirectTo: window.location.href,
          },
        });

      if (error) {
        throw error;
      }
    } catch (error) {
      console.error(
        "STAR Google identity linking failed:",
        error
      );

      setActionError(
        error?.message ||
        "Google linking could not be completed. Confirm that the Google provider is enabled in Supabase."
      );
    } finally {
      setAccountActionBusy(false);
    }
  };

  /* ---------------------------------------------------------
     LOADING / ERROR STATES
  --------------------------------------------------------- */

  if (loading) {
    return (
      <section className="star-profile-page">
        <div className="star-profile-container">
          <div className="star-profile-state">
            Loading profile...
          </div>
        </div>
      </section>
    );
  }

  if (!profile) {
    return (
      <section className="star-profile-page">
        <div className="star-profile-container">
          <div className="star-profile-state">
            <h2>
              {loadError
                ? "Unable to load profile"
                : "Profile unavailable"}
            </h2>

            <p>
              {loadError
                ? "STAR could not load this account. Please try again later."
                : "Sign in to view your STAR profile."}
            </p>
          </div>
        </div>
      </section>
    );
  }

  if (activityType) {
    const activityVideos =
      activityType === "history"
        ? history
        : likedVideos;

    const activityError =
      activityType === "liked"
        ? likedError
        : "";

    return (
      <section className="star-profile-page">
        <div className="star-profile-container">
          <ProfileActivity
            type={activityType}
            videos={activityVideos}
            error={activityError}
            onBack={() => setActivityType("")}
            onVideoClick={handleVideoClick}
          />
        </div>
      </section>
    );
  }

  /* ---------------------------------------------------------
     MAIN PROFILE PAGE
  --------------------------------------------------------- */

  return (
    <section className="star-profile-page">
      <div className="star-profile-container">

        {/* PROFILE IDENTITY */}

        <header className="star-profile-header">
          <div className="star-profile-avatar-wrap">
            {profile.avatar ? (
              <img
                src={profile.avatar}
                alt={profile.name || "Creator logo"}
                className="star-profile-avatar"
              />
            ) : (
              <div className="star-profile-avatar-fallback">
                <UserIcon />
              </div>
            )}
          </div>

          <div className="star-profile-main">
            <div className="star-profile-name-row">
              <h1>
                {profile.name || "STAR Creator"}
              </h1>

              {profile.verified && (
                <span
                  className="star-profile-verified"
                  title="Verified"
                  aria-label="Verified"
                >
                  <VerifiedIcon />
                </span>
              )}
            </div>

            <p className="star-profile-username">
              @{(profile.username || "creator").replace(/^@/, "")}
            </p>

            <div className="star-profile-identity-links">
              <button
                type="button"
                onClick={handleViewChannel}
              >
                View Channel
              </button>
            </div>

            {actionError && (
              <p
                className="star-profile-action-error"
                role="alert"
              >
                {actionError}
              </p>
            )}
          </div>
        </header>

        {/* ACCOUNT OPTIONS */}

        <section className="star-profile-account-options">

          <button
            type="button"
            className="star-profile-account-card"
            onClick={handleSwitchAccount}
            disabled={accountActionBusy}
          >
            <span className="star-profile-account-icon">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M16 3h5v5M21 3l-7 7M8 21H3v-5M3 21l7-7" />
                <path d="M14 3h-3a8 8 0 0 0-7 4M10 21h3a8 8 0 0 0 7-4" />
              </svg>
            </span>

            <span className="star-profile-account-copy">
              <strong>Switch Account</strong>

              <small>
                Sign out securely and choose another STAR account
              </small>
            </span>

            <span className="star-profile-account-arrow">
              ›
            </span>
          </button>

          <button
            type="button"
            className="star-profile-account-card"
            onClick={handleGoogleAccount}
            disabled={accountActionBusy}
          >
            <span className="star-profile-account-icon star-profile-google-icon">
              G
            </span>

            <span className="star-profile-account-copy">
              <strong>Google Account</strong>

              <small>
                Link or manage the Google identity for your account
              </small>
            </span>

            <span className="star-profile-account-arrow">
              ›
            </span>
          </button>

        </section>

        {/* WATCH HISTORY */}

        <WatchHistory
          history={history}
          onVideoClick={handleVideoClick}
          onViewAll={handleViewAllHistory}
        />

        {/* LIKED VIDEOS */}

        <LikedVideos
          videos={likedVideos}
          loading={likedLoading}
          error={likedError}
          onVideoClick={handleVideoClick}
          onViewAll={handleViewAllLiked}
        />

      </div>
    </section>
  );
}

export default Profile;
