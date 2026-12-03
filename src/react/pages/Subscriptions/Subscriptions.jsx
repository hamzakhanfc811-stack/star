
import React, { useCallback, useEffect, useState } from "react";
import { supabase } from "../../../supabase.js";
import "./Subscriptions.css";

function formatCount(value) {
  const count = Number(value) || 0;

  if (count >= 1000000) {
    return `${(count / 1000000).toFixed(1).replace(/\.0$/, "")}M`;
  }

  if (count >= 1000) {
    return `${(count / 1000).toFixed(1).replace(/\.0$/, "")}K`;
  }

  return String(count);
}

function formatDate(value) {
  if (!value) return "";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  const days = Math.floor(
    (Date.now() - date.getTime()) / 86400000
  );

  if (days < 1) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days} days ago`;
  if (days < 30) return `${Math.floor(days / 7)} weeks ago`;
  if (days < 365) return `${Math.floor(days / 30)} months ago`;

  return `${Math.floor(days / 365)} years ago`;
}

function getInitials(name = "") {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] || "")
    .join("")
    .toUpperCase() || "S";
}

function ChannelAvatar({ channel, size = "normal" }) {
  return (
    <div className={`star-sub-avatar ${size}`}>
      {channel?.avatar_url ? (
        <img
          src={channel.avatar_url}
          alt={channel.name || "Creator"}
          loading="lazy"
        />
      ) : (
        <span>{getInitials(channel?.name)}</span>
      )}
    </div>
  );
}

function CreatorCard({
  channel,
  subscribed,
  busy,
  onSubscribe,
}) {
  return (
    <article className="star-discover-card">
      <ChannelAvatar channel={channel} />

      <div className="star-discover-info">
        <h3 title={channel.name}>{channel.name}</h3>
        <p>
          {formatCount(channel.subscriber_count)} Subscribers
        </p>
      </div>

      <button
        className={`star-subscribe-btn ${
          subscribed ? "subscribed" : ""
        }`}
        disabled={busy}
        onClick={() => onSubscribe(channel)}
        type="button"
      >
        {busy
          ? "Please wait..."
          : subscribed
            ? "Subscribed"
            : "Subscribe"}
      </button>
    </article>
  );
}

function VideoCard({ video, onVideoPress }) {
  const thumbnail =
    video.thumbnail_url ||
    (video.mux_playback_id
      ? `https://image.mux.com/${video.mux_playback_id}/thumbnail.jpg?width=640`
      : "");

  const channel = video.channels || {};

  return (
    <article className="star-sub-video">
      <button
        type="button"
        className="star-sub-video-thumb"
        onClick={() => onVideoPress?.(video)}
        disabled={!onVideoPress}
        aria-label={`Open ${video.title || "video"}`}
      >
        {thumbnail ? (
          <img src={thumbnail} alt={video.title} loading="lazy" />
        ) : (
          <div className="star-sub-no-thumbnail">
            <span>STAR</span>
          </div>
        )}
      </button>

      <div className="star-sub-video-details">
        <ChannelAvatar channel={channel} size="small" />

        <div className="star-sub-video-text">
          <h3>{video.title || "Untitled video"}</h3>

          <p>{channel.name || "STAR Creator"}</p>

          <span>
            {formatCount(video.view_count)} views
            {" · "}
            {formatDate(video.published_at || video.created_at)}
          </span>
        </div>
      </div>
    </article>
  );
}

export default function Subscriptions({
  user: externalUser,
  onVideoPress,
}) {
  const [user, setUser] = useState(externalUser || null);

  const [channels, setChannels] = useState([]);
  const [discoverChannels, setDiscoverChannels] = useState([]);
  const [videos, setVideos] = useState([]);

  const [loading, setLoading] = useState(true);
  const [busyChannel, setBusyChannel] = useState(null);
  const [activeFilter, setActiveFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");

  const loadData = useCallback(async (userId) => {
    if (!userId) {
      setChannels([]);
      setVideos([]);
      setDiscoverChannels([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");

    try {
      // 1. Load current user's subscriptions.
      const { data: subscriptionRows, error: subError } =
        await supabase
          .from("subscriptions")
          .select("channel_id, created_at")
          .eq("subscriber_user_id", userId)
          .order("created_at", { ascending: false });

      if (subError) throw subError;

      const channelIds = [
        ...new Set(
          (subscriptionRows || [])
            .map((item) => item.channel_id)
            .filter(Boolean)
        ),
      ];

      let subscribedChannels = [];

      // 2. Load subscribed channels.
      if (channelIds.length > 0) {
        const { data, error: channelError } = await supabase
          .from("channels")
          .select(
            "id, owner_user_id, name, handle, avatar_url, subscriber_count"
          )
          .in("id", channelIds);

        if (channelError) throw channelError;

        const channelMap = new Map(
          (data || []).map((item) => [item.id, item])
        );

        subscribedChannels = channelIds
          .map((id) => channelMap.get(id))
          .filter(Boolean);
      }

      setChannels(subscribedChannels);

      // 3. Load discoverable creators.
      const { data: discoverRows, error: discoverError } =
        await supabase
          .from("channels")
          .select(
            "id, owner_user_id, name, handle, avatar_url, subscriber_count"
          )
          .neq("owner_user_id", userId)
          .order("subscriber_count", { ascending: false })
          .limit(30);

      if (discoverError) throw discoverError;

      const subscribedIds = new Set(channelIds);

      setDiscoverChannels(
        (discoverRows || []).filter(
          (channel) => !subscribedIds.has(channel.id)
        )
      );

      // 4. Load latest public videos from subscribed creators.
      if (channelIds.length === 0) {
        setVideos([]);
      } else {
        const { data: videoRows, error: videoError } =
          await supabase
            .from("videos")
            .select(`
              id,
              title,
              description,
              thumbnail_url,
              mux_playback_id,
              duration,
              view_count,
              published_at,
              created_at,
              channel_id,
              is_short,
              channels:channel_id (
                id,
                name,
                handle,
                avatar_url
              )
            `)
            .in("channel_id", channelIds)
            .eq("visibility", "public")
            .in("status", ["ready", "published"])
            .is("deleted_at", null)
            .eq("is_short", false)
            .order("published_at", {
              ascending: false,
              nullsFirst: false,
            })
            .order("created_at", { ascending: false })
            .limit(100);

        if (videoError) throw videoError;

        setVideos(videoRows || []);
      }
    } catch (err) {
      console.error("STAR Subscriptions:", err);
      setError(err.message || "Unable to load subscriptions.");
    } finally {
      setLoading(false);
    }
  }, []);

  // Authentication.
  useEffect(() => {
    let mounted = true;

    if (externalUser?.id) {
      setUser(externalUser);
      loadData(externalUser.id);
    } else {
      supabase.auth.getUser().then(({ data, error: authError }) => {
        if (!mounted) return;

        if (authError) {
          setError(authError.message);
          setLoading(false);
          return;
        }

        setUser(data.user || null);
        loadData(data.user?.id);
      });
    }

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;

      const nextUser = session?.user || null;
      setUser(nextUser);
      loadData(nextUser?.id);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [externalUser?.id, loadData]);

  // Subscribe / Unsubscribe.
  const handleSubscribe = async (channel) => {
    if (!user?.id || !channel?.id || busyChannel) return;

    if (channel.owner_user_id === user.id) {
      setError("You cannot subscribe to your own channel.");
      return;
    }

    const alreadySubscribed = channels.some(
      (item) => item.id === channel.id
    );

    setBusyChannel(channel.id);
    setError("");

    try {
      if (alreadySubscribed) {
        const { error: deleteError } = await supabase
          .from("subscriptions")
          .delete()
          .eq("subscriber_user_id", user.id)
          .eq("channel_id", channel.id);

        if (deleteError) throw deleteError;
      } else {
        const { error: insertError } = await supabase
          .from("subscriptions")
          .insert({
            subscriber_user_id: user.id,
            channel_id: channel.id,
          });

        if (insertError) throw insertError;
      }

      await loadData(user.id);
    } catch (err) {
      console.error("STAR subscribe error:", err);
      setError(err.message || "Subscription action failed.");
    } finally {
      setBusyChannel(null);
    }
  };

  const filteredVideos =
    activeFilter === "all"
      ? videos
      : videos.filter(
          (video) => video.channel_id === activeFilter
        );

  const filteredDiscover = discoverChannels.filter((channel) =>
    channel.name?.toLowerCase().includes(search.toLowerCase())
  );

  if (loading) {
    return (
      <main className="star-subscriptions-page">
        <div className="star-subscriptions-container">
          <div className="star-sub-loading">
            <div className="star-sub-spinner" />
            <p>Loading your subscriptions...</p>
          </div>
        </div>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="star-subscriptions-page">
        <div className="star-subscriptions-container">
          <h1>Subscriptions</h1>
          <div className="star-sub-empty">
            <div className="star-sub-empty-icon">S</div>
            <h2>Sign in to continue</h2>
            <p>Sign in to discover creators and view your subscriptions.</p>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="star-subscriptions-page">
      <div className="star-subscriptions-container">

        {/* HEADER */}
        <header className="star-sub-header">
          <div>
            <h1>Subscriptions</h1>
            <p>
              Discover creators and keep up with their latest videos.
            </p>
          </div>

          <div className="star-sub-header-count">
            <span>{channels.length}</span>
            <small>Following</small>
          </div>
        </header>

        {error && (
          <div className="star-sub-error">
            <span>{error}</span>
            <button onClick={() => setError("")} type="button">
              ×
            </button>
          </div>
        )}

        {/* SUBSCRIBED CREATOR CIRCLES */}
        {channels.length > 0 && (
          <section className="star-sub-creators-section">
            <div className="star-sub-section-heading">
              <div>
                <h2>Your Creators</h2>
                <p>Channels you are subscribed to</p>
              </div>
              <span>{channels.length} channels</span>
            </div>

            <div className="star-sub-creator-strip">
              {channels.map((channel) => (
                <button
                  key={channel.id}
                  type="button"
                  className="star-sub-creator"
                  onClick={() => setActiveFilter(channel.id)}
                >
                  <ChannelAvatar channel={channel} />
                  <strong>{channel.name}</strong>
                  <span>
                    {formatCount(channel.subscriber_count)} subscribers
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* DISCOVER CREATORS */}
        <section className="star-sub-discover-section">
          <div className="star-sub-section-heading">
            <div>
              <h2>
                {channels.length === 0
                  ? "Discover Creators"
                  : "Explore More Creators"}
              </h2>
              <p>
                Find creators you may want to follow.
              </p>
            </div>
          </div>

          <div className="star-sub-search">
            <span>⌕</span>
            <input
              type="search"
              placeholder="Search creators..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>

          {filteredDiscover.length > 0 ? (
            <div className="star-sub-discover-grid">
              {filteredDiscover.map((channel) => (
                <CreatorCard
                  key={channel.id}
                  channel={channel}
                  subscribed={false}
                  busy={busyChannel === channel.id}
                  onSubscribe={handleSubscribe}
                />
              ))}
            </div>
          ) : (
            <div className="star-sub-no-creators">
              {search
                ? "No creators match your search."
                : "No other creators are available right now."}
            </div>
          )}
        </section>

        {/* LATEST VIDEOS */}
        {channels.length > 0 && (
          <section className="star-sub-feed-section">
            <div className="star-sub-section-heading">
              <div>
                <h2>Latest Videos</h2>
                <p>New uploads from your subscribed creators.</p>
              </div>
              <span>{filteredVideos.length} videos</span>
            </div>

            <div className="star-sub-filters">
              <button
                type="button"
                className={activeFilter === "all" ? "active" : ""}
                onClick={() => setActiveFilter("all")}
              >
                All
              </button>

              {channels.map((channel) => (
                <button
                  key={channel.id}
                  type="button"
                  className={
                    activeFilter === channel.id ? "active" : ""
                  }
                  onClick={() => setActiveFilter(channel.id)}
                >
                  {channel.name}
                </button>
              ))}
            </div>

            {filteredVideos.length > 0 ? (
              <div className="star-sub-video-grid">
                {filteredVideos.map((video) => (
                  <VideoCard
                    key={video.id}
                    video={video}
                    onVideoPress={onVideoPress}
                  />
                ))}
              </div>
            ) : (
              <div className="star-sub-empty-videos">
                <div className="star-sub-empty-icon">▶</div>
                <h3>No new videos yet</h3>
                <p>
                  When your subscribed creators publish videos,
                  they will appear here.
                </p>
              </div>
            )}
          </section>
        )}

      </div>
    </main>
  );
}
