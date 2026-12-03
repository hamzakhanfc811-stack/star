
import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase, isSupabaseConfigured } from "../../../supabase.js";
import "./Notifications.css";

const filters = [
  { id: "all", label: "All activity" },
  { id: "like", label: "Likes" },
  { id: "comment", label: "Comments" },
  { id: "subscribe", label: "Subscribers" },
  { id: "gift", label: "Gifts" },
];

function normalizeType(type) {
  const value = String(type || "system").toLowerCase();

  if (["subscription", "subscriber", "new_subscriber", "subscribe"].includes(value)) {
    return "subscribe";
  }

  if (["video_like", "like"].includes(value)) return "like";

  if (["comment_like", "comment", "reply"].includes(value)) {
    return value === "reply" ? "reply" : "comment";
  }

  if (value === "gift") return "gift";
  if (value === "live") return "live";
  if (["upload", "new_video"].includes(value)) return "upload";

  return value;
}

function getInitials(name) {
  return String(name || "S")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] || "")
    .join("")
    .toUpperCase();
}

function formatTime(date) {
  if (!date) return "";

  const timestamp = new Date(date).getTime();
  if (Number.isNaN(timestamp)) return "";

  const seconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));

  if (seconds < 60) return "Just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  if (seconds < 604800) return `${Math.floor(seconds / 86400)}d ago`;

  return new Date(date).toLocaleDateString();
}

function getActorName(notification) {
  const profile = notification.actorProfile || {};
  const metadata = notification.metadata || {};

  return (
    profile.full_name ||
    profile.username ||
    metadata.actor_name ||
    metadata.user_name ||
    metadata.username ||
    "STAR User"
  );
}

function getActorAvatar(notification) {
  return (
    notification.actorProfile?.avatar_url ||
    notification.metadata?.actor_avatar ||
    notification.metadata?.avatar_url ||
    notification.metadata?.user_avatar ||
    ""
  );
}

function getMessage(notification) {
  const type = normalizeType(notification.type);
  const rawMessage = String(notification.message || "").trim();

  if (rawMessage) {
    // Avoid displaying "STAR User Someone liked..." when the
    // database message already starts with "Someone".
    return rawMessage.replace(/^someone\s+/i, "");
  }

  const messages = {
    subscribe: "subscribed to your channel.",
    like: "liked your video.",
    comment: "commented on your video.",
    reply: "replied to your comment.",
    gift: "sent you a gift.",
    live: "started a live stream.",
    upload: "uploaded a new video.",
  };

  return messages[type] || "You have a new notification.";
}

function NotificationIcon({ type }) {
  const icons = {
    like: "♥",
    comment: "▤",
    reply: "↩",
    subscribe: "+",
    gift: "◇",
    live: "●",
    upload: "▶",
    system: "✦",
  };

  return (
    <span
      className={`star-notification-type-icon star-notification-type-${type}`}
      aria-hidden="true"
    >
      {icons[type] || "✦"}
    </span>
  );
}

function Avatar({ src, name, className = "" }) {
  return (
    <div className={`star-notification-avatar ${className}`}>
      <span>{getInitials(name)}</span>
      {src && (
        <img
          src={src}
          alt=""
          loading="lazy"
          onError={(event) => {
            event.currentTarget.style.display = "none";
          }}
        />
      )}
    </div>
  );
}

function VideoPreview({ video }) {
  if (!video) return null;

  return (
    <div className="star-notification-media">
      <div className="star-notification-thumbnail">
        <div className="star-notification-thumbnail-fallback">▶</div>
        {video.thumbnail_url && (
          <img
            src={video.thumbnail_url}
            alt=""
            loading="lazy"
            onError={(event) => {
              event.currentTarget.style.display = "none";
            }}
          />
        )}
        <span className="star-notification-thumbnail-play">▶</span>
      </div>

      <div className="star-notification-media-info">
        <span className="star-notification-media-label">VIDEO</span>
        <p>{video.title || "Untitled video"}</p>
      </div>
    </div>
  );
}

function ChannelPreview({ channel }) {
  if (!channel) return null;

  return (
    <div className="star-notification-channel">
      <Avatar
        src={channel.avatar_url}
        name={channel.name || "Channel"}
        className="star-notification-channel-avatar"
      />
      <div>
        <span className="star-notification-media-label">CHANNEL</span>
        <p>{channel.name || "Your channel"}</p>
      </div>
    </div>
  );
}

function Notifications() {
  const [notifications, setNotifications] = useState([]);
  const [activeFilter, setActiveFilter] = useState("all");
  const [userId, setUserId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const unreadCount = useMemo(
    () => notifications.filter((item) => !item.is_read).length,
    [notifications]
  );

  const filteredNotifications = useMemo(() => {
    if (activeFilter === "all") return notifications;

    return notifications.filter((item) => {
      const type = normalizeType(item.type);
      if (activeFilter === "comment") {
        return ["comment", "reply"].includes(type);
      }
      return type === activeFilter;
    });
  }, [notifications, activeFilter]);

  const fetchNotifications = useCallback(async (currentUserId) => {
    if (!currentUserId) return;

    const { data, error: fetchError } = await supabase
      .from("notifications")
      .select("*")
      .eq("recipient_user_id", currentUserId)
      .order("created_at", { ascending: false });

    if (fetchError) {
      console.error("Notifications fetch error:", fetchError);
      setError(fetchError.message);
      return;
    }

    const rows = data || [];

    const actorIds = [...new Set(
      rows.map((item) => item.actor_user_id).filter(Boolean)
    )];

    const videoIds = [...new Set(
      rows.map((item) => item.video_id).filter(Boolean)
    )];

    const channelIds = [...new Set(
      rows.map((item) => item.channel_id).filter(Boolean)
    )];

    const [profilesResult, videosResult, channelsResult] = await Promise.all([
      actorIds.length
        ? supabase
            .from("profiles")
            .select("id, full_name, username, avatar_url")
            .in("id", actorIds)
        : Promise.resolve({ data: [] }),

      videoIds.length
        ? supabase
            .from("videos")
            .select("id, title, thumbnail_url")
            .in("id", videoIds)
        : Promise.resolve({ data: [] }),

      channelIds.length
        ? supabase
            .from("channels")
            .select("id, name, avatar_url")
            .in("id", channelIds)
        : Promise.resolve({ data: [] }),
    ]);

    if (profilesResult.error) {
      console.warn("Profiles lookup error:", profilesResult.error.message);
    }
    if (videosResult.error) {
      console.warn("Videos lookup error:", videosResult.error.message);
    }
    if (channelsResult.error) {
      console.warn("Channels lookup error:", channelsResult.error.message);
    }

    const profileMap = new Map(
      (profilesResult.data || []).map((item) => [item.id, item])
    );
    const videoMap = new Map(
      (videosResult.data || []).map((item) => [item.id, item])
    );
    const channelMap = new Map(
      (channelsResult.data || []).map((item) => [item.id, item])
    );

    const enrichedRows = rows.map((item) => ({
      ...item,
      actorProfile: profileMap.get(item.actor_user_id) || null,
      video: videoMap.get(item.video_id) || null,
      channel: channelMap.get(item.channel_id) || null,
    }));

    setNotifications(enrichedRows);
    setError("");
  }, []);

  useEffect(() => {
    let channel;
    let isActive = true;

    const initialize = async () => {
      if (!isSupabaseConfigured) {
        setError("Supabase is not configured. Check your environment variables.");
        setLoading(false);
        return;
      }

      try {
        const { data, error: authError } = await supabase.auth.getUser();
        if (authError) throw authError;

        const currentUser = data?.user;

        if (!currentUser) {
          setError("Please log in to view your notifications.");
          setLoading(false);
          return;
        }

        if (!isActive) return;

        setUserId(currentUser.id);
        await fetchNotifications(currentUser.id);

        if (!isActive) return;

        channel = supabase
          .channel(`notifications-${currentUser.id}`)
          .on(
            "postgres_changes",
            {
              event: "*",
              schema: "public",
              table: "notifications",
              filter: `recipient_user_id=eq.${currentUser.id}`,
            },
            () => {
              fetchNotifications(currentUser.id);
            }
          )
          .subscribe((status) => {
            if (status === "CHANNEL_ERROR") {
              console.error("Notifications realtime channel error");
            }
          });
      } catch (err) {
        console.error("Notifications initialization error:", err);
        if (isActive) {
          setError(err.message || "Unable to load notifications.");
        }
      } finally {
        if (isActive) setLoading(false);
      }
    };

    initialize();

    return () => {
      isActive = false;
      if (channel) supabase.removeChannel(channel);
    };
  }, [fetchNotifications]);

  const markAsRead = async (id) => {
    if (!userId) return;

    const notification = notifications.find((item) => item.id === id);
    if (!notification || notification.is_read) return;

    setNotifications((current) =>
      current.map((item) =>
        item.id === id ? { ...item, is_read: true } : item
      )
    );

    const { error: updateError } = await supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("id", id)
      .eq("recipient_user_id", userId);

    if (updateError) {
      console.error("Mark as read error:", updateError);
      setError(updateError.message);
      await fetchNotifications(userId);
    }
  };

  const markAllAsRead = async () => {
    if (!userId || unreadCount === 0 || busy) return;

    setBusy(true);

    const { error: updateError } = await supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("recipient_user_id", userId)
      .eq("is_read", false);

    if (updateError) {
      console.error("Mark all as read error:", updateError);
      setError(updateError.message);
    } else {
      setNotifications((current) =>
        current.map((item) => ({ ...item, is_read: true }))
      );
    }

    setBusy(false);
  };

  const deleteNotification = async (id) => {
    if (!userId || busy) return;

    setBusy(true);

    const { error: deleteError } = await supabase
      .from("notifications")
      .delete()
      .eq("id", id)
      .eq("recipient_user_id", userId);

    if (deleteError) {
      console.error("Delete notification error:", deleteError);
      setError(deleteError.message);
    } else {
      setNotifications((current) =>
        current.filter((item) => item.id !== id)
      );
    }

    setBusy(false);
  };

  const clearAllNotifications = async () => {
    if (!userId || notifications.length === 0 || busy) return;

    const confirmed = window.confirm(
      "Are you sure you want to clear all notifications?"
    );

    if (!confirmed) return;

    setBusy(true);

    const { error: deleteError } = await supabase
      .from("notifications")
      .delete()
      .eq("recipient_user_id", userId);

    if (deleteError) {
      console.error("Clear notifications error:", deleteError);
      setError(deleteError.message);
    } else {
      setNotifications([]);
    }

    setBusy(false);
  };

  const handleNotificationKeyDown = (event, notification) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      markAsRead(notification.id);
    }
  };

  return (
    <section className="star-notifications-page">
      <div className="star-notifications-container">
        <header className="star-notifications-header">
          <div className="star-notifications-heading">
            <span className="star-notifications-eyebrow">YOUR ACTIVITY</span>
            <h1>Notifications</h1>
            <p>All the latest activity from your STAR community.</p>
          </div>

          <div className="star-notifications-header-actions">
            {unreadCount > 0 && (
              <button
                type="button"
                className="star-notifications-read-all"
                onClick={markAllAsRead}
                disabled={busy}
              >
                <span aria-hidden="true">✓</span>
                Mark all as read
              </button>
            )}

            {notifications.length > 0 && (
              <button
                type="button"
                className="star-notifications-clear"
                onClick={clearAllNotifications}
                disabled={busy}
              >
                Clear all
              </button>
            )}
          </div>
        </header>

        <div className="star-notifications-summary">
          <div className="star-notifications-summary-icon" aria-hidden="true">
            <span>✦</span>
          </div>
          <div className="star-notifications-summary-copy">
            <strong>{unreadCount} unread</strong>
            <span>
              {notifications.length} total {notifications.length === 1 ? "notification" : "notifications"}
            </span>
          </div>
          <span className="star-notifications-summary-status">
            <span />
            Live activity
          </span>
        </div>

        {error && (
          <div className="star-notifications-error" role="alert">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => userId && fetchNotifications(userId)}
            >
              Try again
            </button>
          </div>
        )}

        <nav className="star-notifications-filters" aria-label="Notification filters">
          {filters.map((filter) => (
            <button
              key={filter.id}
              type="button"
              className={activeFilter === filter.id ? "active" : ""}
              onClick={() => setActiveFilter(filter.id)}
              aria-pressed={activeFilter === filter.id}
            >
              {filter.label}
              {filter.id === "all" && unreadCount > 0 && (
                <span className="star-notifications-filter-count">
                  {unreadCount}
                </span>
              )}
            </button>
          ))}
        </nav>

        {loading ? (
          <div className="star-notifications-state">
            <div className="star-notifications-spinner" />
            <h2>Loading your activity</h2>
            <p>Getting your latest notifications...</p>
          </div>
        ) : filteredNotifications.length > 0 ? (
          <div className="star-notifications-list">
            {filteredNotifications.map((notification) => {
              const type = normalizeType(notification.type);
              const user = getActorName(notification);
              const avatar = getActorAvatar(notification);
              const video = notification.video;
              const channelData = notification.channel;

              return (
                <article
                  key={notification.id}
                  className={`star-notification-item ${
                    notification.is_read ? "read" : "unread"
                  }`}
                  onClick={() => markAsRead(notification.id)}
                  onKeyDown={(event) => handleNotificationKeyDown(event, notification)}
                  tabIndex={0}
                  aria-label={`${user} ${getMessage(notification)}`}
                >
                  <div className="star-notification-avatar-wrap">
                    <Avatar src={avatar} name={user} />
                    <NotificationIcon type={type} />
                  </div>

                  <div className="star-notification-content">
                    <div className="star-notification-main">
                      <div className="star-notification-topline">
                        <p className="star-notification-text">
                          <strong>{user}</strong>{" "}
                          {getMessage(notification)}
                        </p>
                        {!notification.is_read && (
                          <span className="star-notification-new-label">NEW</span>
                        )}
                      </div>

                      {video ? (
                        <VideoPreview video={video} />
                      ) : notification.video_id ? (
                        <div className="star-notification-missing-media">
                          Video details are currently unavailable.
                        </div>
                      ) : null}

                      {channelData ? (
                        <ChannelPreview channel={channelData} />
                      ) : notification.channel_id ? (
                        <div className="star-notification-missing-media">
                          Channel details are currently unavailable.
                        </div>
                      ) : null}

                      {notification.metadata?.preview && (
                        <p className="star-notification-preview">
                          “{notification.metadata.preview}”
                        </p>
                      )}

                      {notification.metadata?.gift && (
                        <p className="star-notification-gift">
                          {notification.metadata.gift}
                        </p>
                      )}

                      <span className="star-notification-time">
                        {formatTime(notification.created_at)}
                      </span>
                    </div>

                    <div className="star-notification-actions">
                      {!notification.is_read && (
                        <button
                          type="button"
                          className="star-notification-mark-read"
                          onClick={(event) => {
                            event.stopPropagation();
                            markAsRead(notification.id);
                          }}
                          disabled={busy}
                        >
                          Mark as read
                        </button>
                      )}

                      <button
                        type="button"
                        className="star-notification-delete"
                        aria-label="Delete notification"
                        onClick={(event) => {
                          event.stopPropagation();
                          deleteNotification(notification.id);
                        }}
                        disabled={busy}
                      >
                        ×
                      </button>
                    </div>
                  </div>

                  {!notification.is_read && (
                    <span className="star-notification-unread-dot" aria-label="Unread" />
                  )}
                </article>
              );
            })}
          </div>
        ) : (
          <div className="star-notifications-state star-notifications-empty">
            <div className="star-notifications-empty-icon" aria-hidden="true">
              <span>✦</span>
            </div>
            <h2>
              {notifications.length === 0
                ? "You're all caught up"
                : "Nothing here yet"}
            </h2>
            <p>
              {notifications.length === 0
                ? "When someone likes, comments, or subscribes, their activity will show up here."
                : `There are no ${activeFilter} notifications to show right now.`}
            </p>
            {activeFilter !== "all" && (
              <button
                type="button"
                className="star-notifications-show-all"
                onClick={() => setActiveFilter("all")}
              >
                View all activity
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

export default Notifications;
