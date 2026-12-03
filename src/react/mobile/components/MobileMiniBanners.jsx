import { useEffect, useState } from "react";
import { supabase } from "../../../supabase.js";
import { requireAuthentication } from "../../../lib/auth.js";
import {
  getShortUser,
  setShortSubscription,
} from "../../pages/Shorts/shortsData.js";
import "./MobileMiniBanners.css";

function normalizeAvatarUrl(value) {
  const safeValue = String(value || "").trim();

  if (!safeValue) {
    return "";
  }

  if (
    /^https?:\/\//i.test(safeValue) ||
    /^data:/i.test(safeValue) ||
    safeValue.startsWith("blob:")
  ) {
    return safeValue;
  }

  return safeValue;
}

export default function MobileMiniBanners() {
  const [creators, setCreators] = useState([]);
  const [userId, setUserId] = useState(null);
  const [subscriptions, setSubscriptions] = useState({});
  const [busyChannelId, setBusyChannelId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    let isMounted = true;

    const loadCreators = async () => {
      try {
        setLoading(true);
        setError(false);

        const { data: channels, error: channelsError } = await supabase
          .from("channels")
          .select("id, owner_user_id, name, handle, avatar_url, subscriber_count")
          .order("subscriber_count", {
            ascending: false,
            nullsFirst: false,
          })
          .limit(6);

        if (channelsError) throw channelsError;

        if (!isMounted) {
          return;
        }

        const nextCreators = (channels || [])
          .filter((channel) => channel?.id && channel?.name)
          .map((channel, index) => ({
            id: channel.id,
            ownerUserId: channel.owner_user_id,
            name: channel.name,
            handle: channel.handle || "@creator",
            avatar: normalizeAvatarUrl(channel.avatar_url),
            subscriberCount: Number(channel.subscriber_count) || 0,
            accent: ["yellow", "blue", "lavender", "mint", "peach"][index % 5],
          }));

        setCreators(nextCreators);

        let user;
        try {
          user = await getShortUser();
        } catch (userError) {
          console.error("STAR mobile creator session lookup failed:", userError);
          return;
        }

        if (!isMounted) return;
        setUserId(user?.id || null);

        if (!user || !nextCreators.length) return;

        const { data: subscriptionRows, error: subscriptionsError } =
          await supabase
            .from("subscriptions")
            .select("channel_id")
            .eq("subscriber_user_id", user.id)
            .in("channel_id", nextCreators.map((creator) => creator.id));

        if (subscriptionsError) {
          console.error(
            "STAR mobile creator subscription status failed:",
            subscriptionsError
          );
          return;
        }

        if (isMounted) {
          setSubscriptions(
            Object.fromEntries(
              (subscriptionRows || []).map((row) => [row.channel_id, true])
            )
          );
        }
      } catch (loadError) {
        console.error("STAR mobile creator query failed:", loadError);
        if (isMounted) {
          setCreators([]);
          setError(true);
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    loadCreators();

    return () => {
      isMounted = false;
    };
  }, []);

  const handleSubscription = async (event, creator) => {
    event.stopPropagation();
    if (busyChannelId) return;

    if (!await requireAuthentication()) return;

    setBusyChannelId(creator.id);
    try {
      const user = await getShortUser();
      if (!user) {
        throw new Error("A signed-in user is required to subscribe.");
      }

      const subscribed = Boolean(subscriptions[creator.id]);
      await setShortSubscription(creator.id, user.id, !subscribed);
      setSubscriptions((current) => ({
        ...current,
        [creator.id]: !subscribed,
      }));

      const { data: channel, error: channelError } = await supabase
        .from("channels")
        .select("subscriber_count")
        .eq("id", creator.id)
        .single();

      if (channelError) throw channelError;

      setCreators((current) =>
        current.map((item) =>
          item.id === creator.id
            ? { ...item, subscriberCount: Number(channel.subscriber_count) || 0 }
            : item
        )
      );
    } catch (actionError) {
      console.error("STAR mobile creator subscription failed:", actionError);
    } finally {
      setBusyChannelId(null);
    }
  };

  const formatSubscriberCount = (value) =>
    new Intl.NumberFormat("en-US").format(Number(value) || 0);

  if (loading) {
    return (
      <section className="mobile-mini-banners" aria-live="polite">
        <div className="mobile-mini-banners-rail mobile-mini-banners-skeletons">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="mobile-mini-banner mobile-mini-banner-skeleton" aria-hidden="true" />
          ))}
        </div>
      </section>
    );
  }

  if (error || creators.length === 0) {
    return error ? (
      <section className="mobile-creators-error" role="status">
        Featured creators couldn’t be loaded.
      </section>
    ) : (
      <section
        className="mobile-creators-empty"
        aria-label="Featured creators"
        role="status"
      >
        No featured creators are available yet.
      </section>
    );
  }

  return (
    <section className="mobile-mini-banners" aria-label="Featured creators">
      <div className="mobile-mini-banners-rail">
        {creators.map((creator) => (
          <article
            key={creator.id}
            className={`mobile-mini-banner creator-${creator.accent}`}
            onClick={() => {
              window.dispatchEvent(
                new CustomEvent("star:open-channel", {
                  detail: {
                    channel: {
                      id: creator.id,
                      name: creator.name,
                      avatar: creator.avatar || "",
                    },
                  },
                })
              );
            }}
          >
            <div className="mobile-creator-avatar">
              {creator.avatar ? (
                <img src={creator.avatar} alt={creator.name} onError={(event) => {
                  event.currentTarget.style.display = "none";
                  event.currentTarget.parentElement.querySelector(".mobile-creator-avatar-fallback").style.display = "flex";
                }} />
              ) : null}
              <span className="mobile-creator-avatar-fallback" style={{ display: creator.avatar ? "none" : "flex" }}>
                {creator.name.charAt(0).toUpperCase()}
              </span>
            </div>

            <strong className="mobile-creator-name">{creator.name}</strong>
            <span className="mobile-creator-handle">{creator.handle}</span>
            <span className="mobile-creator-subscriber-count">
              {formatSubscriberCount(creator.subscriberCount)} subscribers
            </span>

            <button
              type="button"
              className="mobile-creator-subscribe"
              onClick={(event) => handleSubscription(event, creator)}
              disabled={
                busyChannelId === creator.id ||
                (userId && creator.ownerUserId === userId)
              }
              aria-pressed={Boolean(subscriptions[creator.id])}
            >
              {busyChannelId === creator.id
                ? "Updating…"
                : subscriptions[creator.id]
                  ? "Subscribed"
                  : "Subscribe"}
            </button>
          </article>
        ))}
      </div>
    </section>
  );
}
