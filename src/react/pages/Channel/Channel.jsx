import { useEffect, useRef, useState } from "react";
import VideoCard from "../../components/VideoCard/VideoCard.jsx";
import "./Channel.css";

import {
  fetchChannelForCurrentUser,
  fetchPublicChannelById,
  fetchPublicVideos,
  fetchChannelSubscriptionStatus,
  subscribeToChannel,
  unsubscribeFromChannel,
  updateChannelBannerForCurrentUser,
  updateChannelAvatarForCurrentUser,
  validateChannelAvatarFile,
  validateChannelBannerFile,
} from "../../../lib/starData.js";

import { requireAuthentication } from "../../../lib/auth.js";

function VerifiedIcon() {
  return (
    <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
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

function UserIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="24"
      height="24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="8" r="3.5" />
      <path d="M5 20c.8-3.5 3.1-5.5 7-5.5s6.2 2 7 5.5" />
    </svg>
  );
}

function ShareIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="17"
      height="17"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="18" cy="5" r="2.5" />
      <circle cx="6" cy="12" r="2.5" />
      <circle cx="18" cy="19" r="2.5" />
      <path d="m8.2 10.8 7.6-4.6" />
      <path d="m8.2 13.2 7.6 4.6" />
    </svg>
  );
}

function CameraIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="17"
      height="17"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4 7.5h3l1.5-2h7l1.5 2h3v11H4z" />
      <circle cx="12" cy="13" r="3.5" />
    </svg>
  );
}

function SearchIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="19"
      height="19"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <circle cx="10.8" cy="10.8" r="6.8" />
      <path d="m16 16 4.5 4.5" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="m6 6 12 12M18 6 6 18" />
    </svg>
  );
}

function formatSubscriberCount(value) {
  const count = Number(String(value ?? 0).replace(/,/g, ""));
  return (Number.isFinite(count) ? count : 0).toLocaleString();
}

function formatUploadDate(value) {
  const date = value ? new Date(value) : null;

  return date && Number.isFinite(date.getTime())
    ? date.toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
      })
    : "Date unavailable";
}

function Channel({ channel: selectedChannel = null }) {
  const [activeTab, setActiveTab] = useState("home");

  const [subscribed, setSubscribed] = useState(false);
  const [isOwner, setIsOwner] = useState(false);
  const [subscriptionLoading, setSubscriptionLoading] = useState(false);
  const [subscriptionError, setSubscriptionError] = useState("");

  const [channel, setChannel] = useState(null);
  const [videos, setVideos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [descriptionExpanded, setDescriptionExpanded] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [videoSearchOpen, setVideoSearchOpen] = useState(false);
  const [videoSearch, setVideoSearch] = useState("");

  const [bannerMenuOpen, setBannerMenuOpen] = useState(false);
  const [bannerFile, setBannerFile] = useState(null);
  const [bannerPreviewUrl, setBannerPreviewUrl] = useState("");
  const [bannerSaving, setBannerSaving] = useState(false);
  const [bannerError, setBannerError] = useState("");
  const [bannerNotice, setBannerNotice] = useState("");

  const [avatarFile, setAvatarFile] = useState(null);
  const [avatarPreviewUrl, setAvatarPreviewUrl] = useState("");
  const [avatarSaving, setAvatarSaving] = useState(false);
  const [avatarError, setAvatarError] = useState("");
  const [avatarNotice, setAvatarNotice] = useState("");

  const [studioNotice, setStudioNotice] = useState("");

  const bannerEditorRef = useRef(null);
  const bannerInputRef = useRef(null);
  const bannerControlRef = useRef(null);
  const bannerDialogRef = useRef(null);

  const avatarInputRef = useRef(null);
  const avatarEditRef = useRef(null);
  const avatarDialogRef = useRef(null);

  const aboutTriggerRef = useRef(null);
  const aboutDialogRef = useRef(null);
  const aboutCloseRef = useRef(null);

  const videoSearchInputRef = useRef(null);

  useEffect(() => {
    if (!bannerPreviewUrl) return undefined;

    return () => URL.revokeObjectURL(bannerPreviewUrl);
  }, [bannerPreviewUrl]);

  useEffect(() => {
    if (!avatarPreviewUrl) return undefined;

    return () => URL.revokeObjectURL(avatarPreviewUrl);
  }, [avatarPreviewUrl]);

  useEffect(() => {
    if (!bannerNotice && !avatarNotice && !studioNotice) {
      return undefined;
    }

    const timeoutId = window.setTimeout(() => {
      setBannerNotice("");
      setAvatarNotice("");
      setStudioNotice("");
    }, 3200);

    return () => window.clearTimeout(timeoutId);
  }, [bannerNotice, avatarNotice, studioNotice]);

  useEffect(() => {
    if (!avatarPreviewUrl) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === "Escape" && !avatarSaving) {
        setAvatarPreviewUrl("");
        setAvatarFile(null);
        setAvatarError("");
        avatarEditRef.current?.focus();
        return;
      }

      if (event.key !== "Tab") return;

      const focusable = avatarDialogRef.current?.querySelectorAll(
        "button:not([disabled])"
      );

      if (!focusable?.length) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    avatarDialogRef.current
      ?.querySelector("button:not([disabled])")
      ?.focus();

    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [avatarPreviewUrl, avatarSaving]);

  useEffect(() => {
    if (!aboutOpen) return undefined;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setAboutOpen(false);
        aboutTriggerRef.current?.focus();
        return;
      }

      if (event.key !== "Tab") return;

      const focusable = aboutDialogRef.current?.querySelectorAll(
        'a[href], button:not([disabled])'
      );

      if (!focusable?.length) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    aboutCloseRef.current?.focus();

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [aboutOpen]);

  useEffect(() => {
    if (videoSearchOpen) {
      videoSearchInputRef.current?.focus();
    }
  }, [videoSearchOpen]);

  useEffect(() => {
    if (!bannerMenuOpen && !bannerPreviewUrl) return undefined;

    const handlePointerDown = (event) => {
      if (
        bannerMenuOpen &&
        bannerEditorRef.current &&
        !bannerEditorRef.current.contains(event.target)
      ) {
        setBannerMenuOpen(false);
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === "Escape" && bannerPreviewUrl) {
        setBannerPreviewUrl("");
        setBannerFile(null);
        bannerControlRef.current?.focus();
        return;
      }

      if (event.key === "Escape" && bannerMenuOpen) {
        setBannerMenuOpen(false);
        bannerControlRef.current?.focus();
        return;
      }

      if (event.key === "Tab" && bannerPreviewUrl) {
        const focusable = bannerDialogRef.current?.querySelectorAll(
          'button:not([disabled])'
        );

        if (!focusable?.length) return;

        const first = focusable[0];
        const last = focusable[focusable.length - 1];

        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [bannerMenuOpen, bannerPreviewUrl]);

  const openBannerFilePicker = () => {
    setBannerError("");
    setBannerNotice("");
    setBannerMenuOpen(false);
    bannerInputRef.current?.click();
  };

  const handleAvatarFileChange = (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";

    if (!file) return;

    const validationError = validateChannelAvatarFile(file);

    if (validationError) {
      setAvatarFile(null);
      setAvatarPreviewUrl("");
      setAvatarError(validationError);
      return;
    }

    setAvatarError("");
    setAvatarNotice("");
    setAvatarFile(file);
    setAvatarPreviewUrl(URL.createObjectURL(file));
  };

  const saveChannelAvatar = async () => {
    if (!channel?.id || !avatarFile || avatarSaving) return;

    setAvatarSaving(true);
    setAvatarError("");
    setAvatarNotice("");

    try {
      const avatar = await updateChannelAvatarForCurrentUser(
        channel.id,
        avatarFile
      );

      setChannel((current) =>
        current ? { ...current, avatar } : current
      );

      setAvatarPreviewUrl("");
      setAvatarFile(null);
      setAvatarNotice("Channel logo uploaded successfully.");
      avatarEditRef.current?.focus();
    } catch (error) {
      console.error("STAR channel logo update failed:", error);

      setAvatarPreviewUrl("");
      setAvatarFile(null);

      setAvatarError(
        error?.message ||
          "Unable to update the channel logo. Please try again."
      );

      avatarEditRef.current?.focus();
    } finally {
      setAvatarSaving(false);
    }
  };

  const cancelAvatarPreview = () => {
    if (avatarSaving) return;

    setAvatarPreviewUrl("");
    setAvatarFile(null);
    setAvatarError("");
    avatarEditRef.current?.focus();
  };

  const handleBannerFileChange = (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";

    if (!file) return;

    const validationError = validateChannelBannerFile(file);

    if (validationError) {
      setBannerFile(null);
      setBannerPreviewUrl("");
      setBannerError(validationError);
      return;
    }

    setBannerError("");
    setBannerNotice("");
    setBannerFile(file);
    setBannerPreviewUrl(URL.createObjectURL(file));
  };

  const saveChannelBanner = async (file) => {
    if (!channel?.id || bannerSaving) return;

    setBannerSaving(true);
    setBannerError("");
    setBannerNotice("");

    try {
      const banner = await updateChannelBannerForCurrentUser(
        channel.id,
        file
      );

      setChannel((current) =>
        current ? { ...current, banner } : current
      );

      setBannerPreviewUrl("");
      setBannerFile(null);
      setBannerMenuOpen(false);

      setBannerNotice(
        file
          ? "Channel banner uploaded successfully."
          : "Channel banner removed."
      );

      bannerControlRef.current?.focus();
    } catch (error) {
      console.error("STAR channel banner update failed:", error);

      setBannerPreviewUrl("");
      setBannerFile(null);

      setBannerError(
        error?.message ||
          "Unable to update the channel banner. Please try again."
      );

      bannerControlRef.current?.focus();
    } finally {
      setBannerSaving(false);
    }
  };

  const handleRemoveBanner = async () => {
    if (!channel?.banner || bannerSaving) return;

    if (!window.confirm("Remove this channel banner?")) return;

    await saveChannelBanner(null);
  };

  useEffect(() => {
    let isMounted = true;

    async function loadChannel() {
      setLoading(true);
      setLoadError(false);
      setSubscriptionError("");
      setSubscribed(false);
      setIsOwner(false);
      setDescriptionExpanded(false);
      setAboutOpen(false);
      setVideoSearchOpen(false);
      setVideoSearch("");
      setAvatarError("");
      setAvatarNotice("");

      try {
        const nextChannel = selectedChannel?.id
          ? await fetchPublicChannelById(selectedChannel.id)
          : await fetchChannelForCurrentUser();

        if (!isMounted) return;

        if (!nextChannel?.id) {
          setChannel(null);
          setVideos([]);
          return;
        }

        const [nextVideos, subscriptionStatus] = await Promise.all([
          fetchPublicVideos({
            limit: 1000,
            channelId: nextChannel.id,
          }),

          fetchChannelSubscriptionStatus(
            nextChannel.id,
            nextChannel.ownerUserId
          ),
        ]);

        if (!isMounted) return;

        setChannel({
          ...nextChannel,
          subscribers: formatSubscriberCount(nextChannel.subscribers),
          videosCount: String(nextVideos.length),
        });

        setVideos(nextVideos);
        setIsOwner(subscriptionStatus.isOwner);
        setSubscribed(subscriptionStatus.isSubscribed);
      } catch (error) {
        console.error("STAR channel page load failed:", error);

        if (isMounted) {
          setLoadError(true);
          setChannel(null);
          setVideos([]);
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    }

    loadChannel();

    return () => {
      isMounted = false;
    };
  }, [selectedChannel?.id]);

  const refreshSubscriberCount = async () => {
    if (!channel?.id) return;

    const refreshedChannel = await fetchPublicChannelById(channel.id);

    if (refreshedChannel) {
      setChannel((current) => ({
        ...current,
        subscribers: formatSubscriberCount(
          refreshedChannel.subscribers
        ),
      }));
    }
  };

  const handleVideoClick = (video) => {
    window.dispatchEvent(
      new CustomEvent("star:open-video", {
        detail: { video },
      })
    );
  };

  const handleVideoMenu = (video) => {
    window.dispatchEvent(
      new CustomEvent("star:video-menu", {
        detail: { video },
      })
    );
  };

  const handleShare = async () => {
    if (!channel?.id) return;

    const channelUrl = `${window.location.origin}/channel/${encodeURIComponent(
      channel.id
    )}`;

    try {
      if (navigator.share) {
        await navigator.share({
          title: channel.name,
          text: `Check out ${channel.name} on STAR`,
          url: channelUrl,
        });
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(channelUrl);
        window.alert("Channel link copied.");
      } else {
        window.prompt("Copy this channel link:", channelUrl);
      }
    } catch (error) {
      if (error?.name !== "AbortError") {
        console.error("STAR channel share failed:", error);
      }
    }
  };

  const handleSubscribe = async () => {
    if (!channel?.id || isOwner || subscriptionLoading) return;

    setSubscriptionError("");

    try {
      const authenticated = await requireAuthentication();

      if (!authenticated) return;

      setSubscriptionLoading(true);

      if (subscribed) {
        await unsubscribeFromChannel(channel.id);
        setSubscribed(false);
      } else {
        await subscribeToChannel(channel.id);
        setSubscribed(true);
      }

      await refreshSubscriberCount();
    } catch (error) {
      console.error("STAR subscription update failed:", error);

      setSubscriptionError(
        error?.message ||
          "Unable to update subscription. Please try again."
      );
    } finally {
      setSubscriptionLoading(false);
    }
  };

  if (loading) {
    return (
      <section className="star-channel-page">
        <div className="star-channel-container">
          <div className="star-channel-empty">
            <div className="star-channel-loading-indicator" />
            <h2>Loading channel...</h2>
          </div>
        </div>
      </section>
    );
  }

  if (!channel) {
    return (
      <section className="star-channel-page">
        <div className="star-channel-container">
          <div className="star-channel-empty">
            <h2>
              {loadError
                ? "Unable to load channel"
                : "Channel unavailable"}
            </h2>

            <p>
              {loadError
                ? "STAR could not load this channel. Please try again later."
                : "No public channel information is available."}
            </p>
          </div>
        </div>
      </section>
    );
  }

  const description = channel.description || "";
  const shouldTruncateDescription = description.length > 160;

  const visibleDescription =
    descriptionExpanded || !shouldTruncateDescription
      ? description
      : `${description.slice(0, 160).trimEnd()}…`;

  const searchTerm = videoSearch.trim().toLocaleLowerCase();

  const matchingVideos = searchTerm
    ? videos.filter((video) =>
        `${video.title || ""} ${video.description || ""}`
          .toLocaleLowerCase()
          .includes(searchTerm)
      )
    : videos;

  const homeVideos = searchTerm
    ? matchingVideos
    : videos.slice(0, 6);

  const totalViews = videos.reduce((total, video) => {
    const count = Number(
      video.viewCount ?? video.view_count ?? 0
    );

    return total + (
      Number.isFinite(count) && count > 0 ? count : 0
    );
  }, 0);

  const channelUrl = `${window.location.origin}/channel/${encodeURIComponent(
    channel.id
  )}`;

  const renderVideos = (
    items = videos,
    gridClassName = ""
  ) =>
    items.length > 0 ? (
      <div
        className={`star-channel-video-grid ${gridClassName}`.trim()}
      >
        {items.map((video) => (
          <VideoCard
            key={video.id}
            video={{
              ...video,
              channelName: video.channel,
              timeAgo: formatUploadDate(
                video.published_at || video.created_at
              ),
              channelAvatar: video.avatar,
            }}
            onClick={handleVideoClick}
            onMenuClick={handleVideoMenu}
          />
        ))}
      </div>
    ) : (
      <div className="star-channel-empty">
        <div className="star-channel-empty-icon">▤</div>
        <h2>No public videos yet</h2>
        <p>
          Public videos from this channel will appear here.
        </p>
      </div>
    );

  return (
    <section className="star-channel-page">
      <div className="star-channel-container">
        <div className="star-channel-banner">
          {channel.banner ? (
            <img
              src={channel.banner}
              alt={`${channel.name} banner`}
            />
          ) : (
            <div className="star-channel-banner-placeholder">
              <span>STAR</span>
            </div>
          )}

          {isOwner && (
            <div
              className="star-channel-banner-editor"
              ref={bannerEditorRef}
            >
              <button
                ref={bannerControlRef}
                type="button"
                className="star-channel-banner-edit"
                aria-haspopup="menu"
                aria-expanded={bannerMenuOpen}
                aria-label="Edit channel banner"
                onClick={() =>
                  setBannerMenuOpen((open) => !open)
                }
              >
                <CameraIcon />
                <span>Edit banner</span>
              </button>

              {bannerMenuOpen && (
                <div
                  className="star-channel-banner-menu"
                  role="menu"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={openBannerFilePicker}
                  >
                    {channel.banner
                      ? "Upload new banner"
                      : "Upload banner"}
                  </button>

                  {channel.banner && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={openBannerFilePicker}
                    >
                      Change banner
                    </button>
                  )}

                  {channel.banner && (
                    <button
                      type="button"
                      role="menuitem"
                      className="remove"
                      onClick={handleRemoveBanner}
                    >
                      Remove banner
                    </button>
                  )}
                </div>
              )}

              <input
                ref={bannerInputRef}
                className="star-channel-banner-file-input"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleBannerFileChange}
                tabIndex={-1}
                aria-hidden="true"
              />
            </div>
          )}
        </div>

        {(bannerError || bannerNotice) && (
          <p
            className={
              bannerError
                ? "star-channel-banner-feedback error"
                : "star-channel-banner-feedback"
            }
            role={bannerError ? "alert" : "status"}
          >
            {bannerError || bannerNotice}
          </p>
        )}

        {bannerPreviewUrl && (
          <div className="star-channel-banner-dialog-backdrop">
            <section
              className="star-channel-banner-dialog"
              ref={bannerDialogRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby="star-channel-banner-dialog-title"
            >
              <h2 id="star-channel-banner-dialog-title">
                Preview channel banner
              </h2>

              <img
                src={bannerPreviewUrl}
                alt="Preview of the selected channel banner"
              />

              <p>
                Use a JPEG, PNG, or WebP image up to 8 MB.
              </p>

              {bannerError && (
                <p className="error" role="alert">
                  {bannerError}
                </p>
              )}

              <div className="star-channel-banner-dialog-actions">
                <button
                  type="button"
                  autoFocus
                  onClick={() => {
                    setBannerPreviewUrl("");
                    setBannerFile(null);
                    bannerControlRef.current?.focus();
                  }}
                  disabled={bannerSaving}
                >
                  Cancel
                </button>

                <button
                  type="button"
                  className="primary"
                  onClick={() => saveChannelBanner(bannerFile)}
                  disabled={bannerSaving || !bannerFile}
                  aria-busy={bannerSaving}
                >
                  {bannerSaving
                    ? "Uploading banner..."
                    : "Save banner"}
                </button>
              </div>
            </section>
          </div>
        )}

        {avatarPreviewUrl && (
          <div className="star-channel-avatar-dialog-backdrop">
            <section
              className="star-channel-avatar-dialog"
              ref={avatarDialogRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby="star-channel-avatar-dialog-title"
            >
              <h2 id="star-channel-avatar-dialog-title">
                Preview channel logo
              </h2>

              <img
                src={avatarPreviewUrl}
                alt="Preview of the selected channel logo"
              />

              <p>
                Use a JPEG, PNG, or WebP image up to 8 MB.
              </p>

              {avatarError && (
                <p className="error" role="alert">
                  {avatarError}
                </p>
              )}

              <div className="star-channel-avatar-dialog-actions">
                <button
                  type="button"
                  onClick={cancelAvatarPreview}
                  disabled={avatarSaving}
                >
                  Cancel
                </button>

                <button
                  type="button"
                  className="primary"
                  onClick={saveChannelAvatar}
                  disabled={avatarSaving || !avatarFile}
                  aria-busy={avatarSaving}
                >
                  {avatarSaving
                    ? "Uploading logo..."
                    : "Save logo"}
                </button>
              </div>
            </section>
          </div>
        )}

        <header className="star-channel-header">
          <div className="star-channel-avatar-wrap">
            {channel.avatar ? (
              <img
                src={channel.avatar}
                alt={channel.name}
                className="star-channel-avatar"
              />
            ) : (
              <div className="star-channel-avatar-fallback">
                <UserIcon />
              </div>
            )}

            {isOwner && (
              <>
                <button
                  ref={avatarEditRef}
                  type="button"
                  className="star-channel-avatar-edit"
                  aria-label="Change channel logo"
                  title="Change channel logo"
                  onClick={() => {
                    setAvatarError("");
                    setAvatarNotice("");
                    avatarInputRef.current?.click();
                  }}
                >
                  <CameraIcon />
                </button>

                <input
                  ref={avatarInputRef}
                  className="star-channel-avatar-file-input"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleAvatarFileChange}
                  tabIndex={-1}
                  aria-hidden="true"
                />
              </>
            )}
          </div>

          {(avatarError || avatarNotice) && (
            <p
              className={
                avatarError
                  ? "star-channel-avatar-feedback error"
                  : "star-channel-avatar-feedback"
              }
              role={avatarError ? "alert" : "status"}
            >
              {avatarError || avatarNotice}
            </p>
          )}

          <div className="star-channel-main">
            <div className="star-channel-name-row">
              <h1>{channel.name}</h1>

              {channel.verified && (
                <span
                  className="star-channel-verified"
                  title="Verified"
                  aria-label="Verified"
                >
                  <VerifiedIcon />
                </span>
              )}
            </div>

            <p className="star-channel-username">
              {channel.username}
            </p>

            <div className="star-channel-stats">
              <span>
                <strong>{channel.subscribers}</strong> subscribers
              </span>

              {channel.following &&
                channel.following !== "—" && (
                  <span>
                    <strong>{channel.following}</strong> following
                  </span>
                )}

              <span>
                <strong>{channel.videosCount}</strong> videos
              </span>
            </div>

            <div className="star-channel-description">
              <p>
                {description
                  ? visibleDescription
                  : "No channel description yet."}
              </p>

              <button
                ref={aboutTriggerRef}
                type="button"
                className="star-channel-more"
                aria-haspopup="dialog"
                onClick={() => setAboutOpen(true)}
              >
                More
              </button>
            </div>

            <div className="star-channel-info">
              {channel.country && <span>{channel.country}</span>}
              {channel.joined && <span>{channel.joined}</span>}
            </div>
          </div>

          <div className="star-channel-actions">
            {!isOwner && (
              <button
                type="button"
                className={
                  subscribed
                    ? "star-channel-subscribe-btn subscribed"
                    : "star-channel-subscribe-btn"
                }
                onClick={handleSubscribe}
                disabled={subscriptionLoading}
              >
                {subscriptionLoading
                  ? "Please wait..."
                  : subscribed
                    ? "Subscribed"
                    : "Subscribe"}
              </button>
            )}

            {isOwner && (
              <>
                <button
                  type="button"
                  className="star-channel-studio-btn"
                  onClick={() => {
                    setStudioNotice(
                      "STAR STUDIO is not connected yet. Customize Channel will be available when it is connected."
                    );
                  }}
                  title="Open channel customization in STAR STUDIO"
                >
                  Customize Channel
                </button>

                <button
                  type="button"
                  className="star-channel-studio-btn"
                  onClick={() => {
                    setStudioNotice(
                      "STAR STUDIO is not connected yet. Manage Videos will be available when it is connected."
                    );
                  }}
                  title="Manage channel videos in STAR STUDIO"
                >
                  Manage Videos
                </button>
              </>
            )}

            <button
              type="button"
              className="star-channel-share-btn"
              onClick={handleShare}
            >
              <ShareIcon />
              <span>Share</span>
            </button>
          </div>
        </header>

        {studioNotice && (
          <p
            className="star-channel-studio-notice"
            role="status"
            aria-live="polite"
          >
            {studioNotice}
          </p>
        )}

        {subscriptionError && (
          <p
            className="star-channel-subscription-error"
            role="alert"
          >
            {subscriptionError}
          </p>
        )}

        <nav
          className="star-channel-tabs"
          aria-label="Channel sections"
        >
          {[
            { id: "home", label: "Home" },
            { id: "videos", label: "Videos" },
            { id: "playlists", label: "Playlists" },
            { id: "about", label: "About" },
          ].map(({ id, label }) => (
            <button
              key={id}
              type="button"
              className={activeTab === id ? "active" : ""}
              onClick={() => setActiveTab(id)}
            >
              {label}
            </button>
          ))}
        </nav>

        {aboutOpen && (
          <div
            className="star-channel-about-dialog-backdrop"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) {
                setAboutOpen(false);
                aboutTriggerRef.current?.focus();
              }
            }}
          >
            <section
              className="star-channel-about-dialog"
              ref={aboutDialogRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby="star-channel-about-title"
            >
              <header className="star-channel-about-dialog-header">
                <div>
                  <p>CHANNEL DETAILS</p>
                  <h2 id="star-channel-about-title">
                    {channel.name}
                  </h2>
                </div>

                <button
                  ref={aboutCloseRef}
                  type="button"
                  className="star-channel-about-dialog-close"
                  aria-label="Close channel details"
                  onClick={() => {
                    setAboutOpen(false);
                    aboutTriggerRef.current?.focus();
                  }}
                >
                  <CloseIcon />
                </button>
              </header>

              <div className="star-channel-about-dialog-copy">
                <p>
                  {description ||
                    "No channel description provided."}
                </p>
              </div>

              <div className="star-channel-detail-links">
                <h3>Channel links</h3>

                {channel.username && (
                  <p>
                    <span>Handle</span>
                    <strong>{channel.username}</strong>
                  </p>
                )}

                <a
                  href={channelUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open STAR channel
                </a>
              </div>

              <dl className="star-channel-about-metrics">
                {channel.joined && (
                  <div>
                    <dt>Joined</dt>
                    <dd>
                      {channel.joined.replace(/^Joined\s*/, "")}
                    </dd>
                  </div>
                )}

                <div>
                  <dt>Subscribers</dt>
                  <dd>{channel.subscribers}</dd>
                </div>

                <div>
                  <dt>Published videos</dt>
                  <dd>{videos.length.toLocaleString()}</dd>
                </div>

                <div>
                  <dt>Total views</dt>
                  <dd>{totalViews.toLocaleString()}</dd>
                </div>
              </dl>
            </section>
          </div>
        )}

        {activeTab === "home" && (
          <div className="star-channel-section">
            <div className="star-channel-section-header">
              <div>
                <h2>Latest Videos</h2>
                <p>Latest content from {channel.name}</p>
              </div>

              <div className="star-channel-search-controls">
                {videoSearchOpen && (
                  <div className="star-channel-search-field">
                    <SearchIcon />

                    <input
                      ref={videoSearchInputRef}
                      type="search"
                      value={videoSearch}
                      aria-label={`Search videos from ${channel.name}`}
                      placeholder="Search this channel"
                      onChange={(event) =>
                        setVideoSearch(event.target.value)
                      }
                      onKeyDown={(event) => {
                        if (event.key === "Escape") {
                          setVideoSearch("");
                          setVideoSearchOpen(false);
                        }
                      }}
                    />

                    {videoSearch && (
                      <button
                        type="button"
                        aria-label="Clear channel video search"
                        onClick={() => {
                          setVideoSearch("");
                          videoSearchInputRef.current?.focus();
                        }}
                      >
                        <CloseIcon />
                      </button>
                    )}
                  </div>
                )}

                <button
                  type="button"
                  className="star-channel-search-toggle"
                  aria-label={
                    videoSearchOpen
                      ? "Close video search"
                      : "Search channel videos"
                  }
                  aria-expanded={videoSearchOpen}
                  onClick={() => {
                    if (videoSearchOpen) setVideoSearch("");
                    setVideoSearchOpen((open) => !open);
                  }}
                >
                  {videoSearchOpen
                    ? <CloseIcon />
                    : <SearchIcon />}
                </button>
              </div>
            </div>

            {searchTerm && homeVideos.length === 0 ? (
              <div
                className="star-channel-search-empty"
                role="status"
              >
                <h3>
                  No videos match “{videoSearch.trim()}”
                </h3>

                <p>Try another title or description.</p>

                <button
                  type="button"
                  onClick={() => setVideoSearch("")}
                >
                  Clear search
                </button>
              </div>
            ) : (
              renderVideos(homeVideos)
            )}
          </div>
        )}

        {activeTab === "videos" && (
          <div className="star-channel-section">
            <div className="star-channel-section-header">
              <div>
                <h2>Videos</h2>
                <p>All videos from this channel</p>
              </div>
            </div>

            {renderVideos(videos, "is-all-videos")}
          </div>
        )}

        {activeTab === "playlists" && (
          <div className="star-channel-empty">
            <div className="star-channel-empty-icon">▤</div>
            <h2>No playlists yet</h2>
            <p>
              Playlists created by this channel will appear here.
            </p>
          </div>
        )}

        {activeTab === "about" && (
          <div className="star-channel-about">
            <h2>About</h2>

            <div className="star-channel-about-card">
              <div className="star-channel-about-row">
                <span>Channel</span>
                <strong>{channel.name}</strong>
              </div>

              <div className="star-channel-about-row">
                <span>Username</span>
                <strong>{channel.username}</strong>
              </div>

              <div className="star-channel-about-row">
                <span>Country</span>
                <strong>{channel.country || "—"}</strong>
              </div>

              <div className="star-channel-about-row">
                <span>Subscribers</span>
                <strong>{channel.subscribers}</strong>
              </div>

              <div className="star-channel-about-row">
                <span>Videos</span>
                <strong>{channel.videosCount}</strong>
              </div>

              <div className="star-channel-about-row">
                <span>Joined</span>
                <strong>{channel.joined || "—"}</strong>
              </div>
            </div>

            <div className="star-channel-about-description">
              <h3>Description</h3>
              <p>
                {description || "No channel description provided."}
              </p>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

export default Channel;