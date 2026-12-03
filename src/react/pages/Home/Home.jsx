
import { useEffect, useMemo, useState } from "react";
import "./Home.css";

import VideoCard from "../../components/VideoCard/VideoCard.jsx";
import VideoThumbnail from "../../components/VideoThumbnail.jsx";

import { fetchPublicVideos } from "../../../lib/starData.js";
import usePublishedWebsiteBanner from "../../../lib/usePublishedWebsiteBanner.js";

function HomeAnnouncementStrip() {
  return (
    <section className="star-home-announcement" aria-label="STAR announcement">
      <div className="star-home-announcement-content" />
      <span className="star-home-announcement-flow" aria-hidden="true" />
    </section>
  );
}

function HomeThumbnail({ src, alt = "", eager = false }) {
  const [loadedSource, setLoadedSource] = useState(null);
  const [failedSource, setFailedSource] = useState(null);
  const normalizedSource = typeof src === "string" ? src.trim() : "";

  const isLoading =
    Boolean(normalizedSource) &&
    loadedSource !== normalizedSource &&
    failedSource !== normalizedSource;

  return (
    <span className="star-home-thumbnail">
      {isLoading && (
        <span className="star-home-image-skeleton" aria-hidden="true" />
      )}

      <VideoThumbnail
        src={normalizedSource}
        alt={alt}
        loading={eager ? "eager" : "lazy"}
        className={loadedSource === normalizedSource ? "is-loaded" : ""}
        onLoad={() => setLoadedSource(normalizedSource)}
        onError={() => setFailedSource(normalizedSource)}
      />
    </span>
  );
}

function HomeVideoCardSkeleton({ featured = false, reserved = false }) {
  return (
    <article
      className={`star-home-video-skeleton ${
        featured ? "is-featured" : ""
      } ${reserved ? "is-reserved" : ""}`}
      aria-hidden="true"
    >
      <span className="star-home-skeleton-thumbnail" />
      <span className="star-home-skeleton-info">
        <span className="star-home-skeleton-avatar" />
        <span className="star-home-skeleton-lines">
          <span />
          <span />
          <span />
        </span>
      </span>
    </article>
  );
}

/* =========================================================
   REAL CREATOR STRIP — CONTINUOUS LOOP
========================================================= */

function HomeTicker({ creators = [], loading = false, onCreatorClick }) {
  if (loading) {
    return (
      <section
        className="star-home-ticker is-loading"
        aria-label="Creators loading"
        aria-busy="true"
      >
        <span className="star-home-ticker-skeleton" aria-hidden="true" />
      </section>
    );
  }

  if (!creators.length) return null;

  return (
    <section className="star-home-ticker" aria-label="STAR creators">
      <div className="star-home-ticker-viewport">
        <div className="star-home-ticker-track">
          {[0, 1].map((copy) => (
            <div
              className="star-home-ticker-group"
              key={copy}
              aria-hidden={copy === 1}
            >
              {creators.map((creator) => (
                <button
                  type="button"
                  className="star-home-ticker-item"
                  key={`${copy}-${creator.id}`}
                  tabIndex={copy === 1 ? -1 : 0}
                  onClick={() => onCreatorClick?.(creator)}
                  aria-label={`Open ${creator.name} channel`}
                >
                  <span className="star-home-ticker-logo">
                    {creator.avatar ? (
                      <img src={creator.avatar} alt="" loading="lazy" />
                    ) : (
                      <span>
                        {creator.name
                          .trim()
                          .split(/\s+/)
                          .slice(0, 2)
                          .map((part) => part[0])
                          .join("")
                          .toUpperCase()}
                      </span>
                    )}
                  </span>

                  <span className="star-home-ticker-copy">
                    <span className="star-home-ticker-name">
                      {creator.name}
                    </span>

                    {creator.subscriberCount !== null &&
                      creator.subscriberCount !== undefined && (
                        <span className="star-home-ticker-subscribers">
                          {Number(creator.subscriberCount).toLocaleString(
                            "en-US"
                          )}{" "}
                          subscribers
                        </span>
                      )}
                  </span>
                </button>
              ))}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* =========================================================
   HOME
========================================================= */

function Home({
  categories = [],
  activeCategoryId = null,
  onCategoryChange,
}) {
  // Videos for the currently selected category
  const [videos, setVideos] = useState([]);
  const [loadingVideos, setLoadingVideos] = useState(true);
  const [videosError, setVideosError] = useState(false);

  // Separate all-category feed for the permanent hero and featured banners
  const [bannerVideos, setBannerVideos] = useState([]);
  const [loadingBannerVideos, setLoadingBannerVideos] = useState(true);

  const [reloadVideos, setReloadVideos] = useState(0);
  const {
    banners: publishedBanners,
    handleImageError: handleBannerImageError,
    handleImageLoad: handleBannerImageLoad,
  } = usePublishedWebsiteBanner("desktop");
  const desktopBannerOne = publishedBanners.find(
    (banner) => banner.slot === "desktop_1"
  );
  const desktopBannerTwo = publishedBanners.find(
    (banner) => banner.slot === "desktop_2"
  );

  /* =======================================================
     LOAD CATEGORY VIDEOS
  ======================================================= */

  useEffect(() => {
    let isMounted = true;

    const loadVideos = async () => {
      setLoadingVideos(true);
      setVideosError(false);

      const selectedCategory = categories.find(
        (category) => String(category.id) === String(activeCategoryId)
      );

      const isAll =
        !selectedCategory ||
        String(selectedCategory.name || "").toLowerCase() === "all";

      try {
        const nextVideos = await fetchPublicVideos({
          categoryId: isAll ? null : activeCategoryId,
          excludeShorts: true,
        });

        if (!isMounted) return;

        setVideos(Array.isArray(nextVideos) ? nextVideos : []);
      } catch (error) {
        console.error("STAR Home category feed failed:", error);

        if (isMounted) {
          setVideos([]);
          setVideosError(true);
        }
      }

      if (isMounted) {
        setLoadingVideos(false);
      }
    };

    loadVideos();

    return () => {
      isMounted = false;
    };
  }, [activeCategoryId, categories, reloadVideos]);

  /* =======================================================
     LOAD ALL PUBLIC VIDEOS FOR PERMANENT BANNERS
  ======================================================= */

  useEffect(() => {
    let isMounted = true;

    const loadBannerVideos = async () => {
      setLoadingBannerVideos(true);

      try {
        const nextVideos = await fetchPublicVideos({
          excludeShorts: true,
        });

        if (!isMounted) return;

        setBannerVideos(Array.isArray(nextVideos) ? nextVideos : []);
      } catch (error) {
        console.error("STAR Home banner feed failed:", error);

        if (isMounted) {
          setBannerVideos([]);
        }
      }

      if (isMounted) {
        setLoadingBannerVideos(false);
      }
    };

    loadBannerVideos();

    return () => {
      isMounted = false;
    };
  }, [reloadVideos]);

  /* =======================================================
     ACTIVE CATEGORY
  ======================================================= */

  const activeCategory = categories.find(
    (category) => String(category.id) === String(activeCategoryId)
  );

  const activeCategoryName = activeCategory?.name || "All";

  const allCategory = categories.find(
    (category) => String(category.name || "").toLowerCase() === "all"
  );

  /* =======================================================
     FEATURED CONTENT
  ======================================================= */

  const sideVideos = videos.slice(0, 4);

  /* =======================================================
     REAL CREATORS FROM PUBLIC VIDEO DATA
  ======================================================= */

  const creators = useMemo(() => {
    const uniqueCreators = new Map();

    // Use the all-public-video feed so creators do not disappear
    // when the user changes category.
    bannerVideos.forEach((video) => {
      const channelRecord =
        video.channels ||
        (typeof video.channel === "object" ? video.channel : null);

      const channelId =
        channelRecord?.id ||
        video.channel_id ||
        video.channel?.id;

      if (!channelId || uniqueCreators.has(String(channelId))) return;

      const name =
        channelRecord?.name ||
        video.channelName ||
        (typeof video.channel === "string" ? video.channel : "");

      // Do not show made-up or generic creator names.
      if (!name || !String(name).trim()) return;

      const avatar =
        channelRecord?.avatar_url ||
        video.channelAvatar ||
        video.avatar ||
        "";

      const subscriberCount =
        channelRecord?.subscriber_count ??
        video.subscriber_count ??
        video.channel_subscriber_count ??
        null;

      uniqueCreators.set(String(channelId), {
        id: channelId,
        name: String(name).trim(),
        avatar,
        subscriberCount:
          subscriberCount === null || subscriberCount === ""
            ? null
            : Number(subscriberCount),
      });
    });

    return Array.from(uniqueCreators.values());
  }, [bannerVideos]);

  /* =======================================================
     CATEGORY CHANGE
  ======================================================= */

  const handleCategoryChange = (categoryId) => {
    onCategoryChange?.(categoryId);
  };

  /* =======================================================
     VIDEO CLICK
  ======================================================= */

  const handleVideoClick = (video) => {
    window.dispatchEvent(
      new CustomEvent("star:open-video", {
        detail: { video },
      })
    );
  };

  /* =======================================================
     VIDEO MENU
  ======================================================= */

  const handleVideoMenu = (video) => {
    window.dispatchEvent(
      new CustomEvent("star:video-menu", {
        detail: { video },
      })
    );
  };

  /* =======================================================
     CREATOR CLICK
  ======================================================= */

  const handleCreatorClick = (creator) => {
    if (!creator?.id) return;

    window.dispatchEvent(
      new CustomEvent("star:open-channel", {
        detail: {
          channel: {
            id: creator.id,
          },
        },
      })
    );
  };

  /* =======================================================
     VIDEO CARD DATA
  ======================================================= */

  const normalizeCardVideo = (video) => {
    const hasViewCount =
      video.view_count !== null &&
      video.view_count !== undefined &&
      Number.isFinite(Number(video.view_count));

    return {
      ...video,
      channelName: video.channelName || video.channel,
      timeAgo:
        video.published_at || video.created_at
          ? video.timeAgo || video.time
          : "Date unavailable",
      views: hasViewCount ? video.views : "Views unavailable",
    };
  };

  /* =======================================================
     CATEGORY BUTTONS
  ======================================================= */

  const renderCategoryButtons = () =>
    categories.map((category) => {
      const isActive =
        String(category.id) === String(activeCategoryId);

      return (
        <button
          key={category.id}
          type="button"
          className={`star-category-btn ${isActive ? "active" : ""}`}
          onClick={() => handleCategoryChange(category.id)}
          aria-pressed={isActive}
        >
          {category.name}
        </button>
      );
    });

  const renderFeaturedBanner = () => (
    <div
      className={`star-home-featured-banner${
        !desktopBannerTwo || desktopBannerTwo.isLoaded ? " is-loaded" : ""
      }`}
    >
      {desktopBannerTwo && (
        <img
          key={`${desktopBannerTwo.storagePath}:${desktopBannerTwo.updatedAt}`}
          className={`star-home-featured-banner-image${desktopBannerTwo.isLoaded ? " is-loaded" : ""}`}
          src={desktopBannerTwo.imageUrl}
          alt=""
          onLoad={() =>
            handleBannerImageLoad("desktop_2", desktopBannerTwo.imageUrl)
          }
          onError={() =>
            handleBannerImageError("desktop_2", desktopBannerTwo.imageUrl)
          }
          data-banner-slot="desktop_2"
        />
      )}

      <span
        className="star-home-featured-banner-shade"
        aria-hidden="true"
      />

      <div className="star-home-featured-banner-copy">
        <span className="star-home-featured-eyebrow">
          FEATURED ON STAR
        </span>
        <span className="star-home-featured-caption">
          Stories worth watching.
        </span>
      </div>
    </div>
  );

  /* =======================================================
     RENDER
  ======================================================= */

  return (
    <section className="star-home">
      <section
        className="star-home-banner-primary star-home-banner-slot"
        aria-label="STAR desktop banner 1"
      >
        {desktopBannerOne && (
          <img
            key={`${desktopBannerOne.storagePath}:${desktopBannerOne.updatedAt}`}
            src={desktopBannerOne.imageUrl}
            alt=""
            onLoad={() =>
              handleBannerImageLoad("desktop_1", desktopBannerOne.imageUrl)
            }
            onError={() =>
              handleBannerImageError("desktop_1", desktopBannerOne.imageUrl)
            }
            className={`star-home-banner-image star-home-banner-image-primary${desktopBannerOne.isLoaded ? " is-loaded" : ""}`}
            data-banner-slot="desktop_1"
          />
        )}
      </section>

      <div className="star-home-container">
        {/* CATEGORIES */}

        <section
          className="star-home-categories"
          aria-label="STAR video categories"
        >
          {categories.length > 0 ? (
            <div className="star-category-grid">
              {renderCategoryButtons()}
            </div>
          ) : (
            <div className="star-category-loading">
              No categories available.
            </div>
          )}
        </section>

        {/* CATEGORY LOADING */}

        {loadingVideos ? (
          <>
            <section
              className="star-home-featured-section"
              aria-label="Featured content loading"
              aria-busy="true"
            >
              {renderFeaturedBanner()}

              <div className="star-home-featured-grid">
                {Array.from({ length: 4 }, (_, index) => (
                  <HomeVideoCardSkeleton
                    featured
                    key={`featured-loading-${index}`}
                  />
                ))}
              </div>
            </section>
          </>
        ) : videosError ? (
          <div className="star-empty-category">
            <div className="star-empty-category-icon">!</div>
            <h2>Unable to load videos</h2>
            <p>
              STAR could not reach the public video feed. Please try again.
            </p>
            <button
              type="button"
              onClick={() => setReloadVideos((value) => value + 1)}
            >
              Retry
            </button>
          </div>
        ) : (
          <>
            {/* FEATURED BANNER — INDEPENDENT OF SELECTED CATEGORY */}

            <section
              className="star-home-featured-section"
              aria-label="Featured banner and videos"
              aria-busy={loadingBannerVideos}
            >
              {renderFeaturedBanner()}

              <div className="star-home-featured-grid">
                {loadingBannerVideos
                  ? Array.from({ length: 4 }, (_, index) => (
                      <HomeVideoCardSkeleton
                        featured
                        key={`banner-loading-${index}`}
                      />
                    ))
                  : sideVideos.map((video) => (
                      <article
                        key={video.id}
                        className="star-home-feature-card"
                      >
                        <button
                          type="button"
                          className="star-home-feature-card-thumb"
                          onClick={() => handleVideoClick(video)}
                          aria-label={`Open ${video.title}`}
                        >
                          <HomeThumbnail src={video.thumbnailUrl} alt="" />

                          {video.duration && (
                            <span className="star-home-feature-duration">
                              {video.duration}
                            </span>
                          )}
                        </button>

                        <div className="star-home-feature-card-info">
                          <h3 title={video.title}>{video.title}</h3>
                          <p>
                            {video.channelName ||
                              video.channel ||
                              "STAR Creator"}
                          </p>
                          <span>
                            {video.views || "Views unavailable"}
                            {(video.timeAgo || video.time) &&
                              ` · ${video.timeAgo || video.time}`}
                          </span>
                        </div>
                      </article>
                    ))}

                {!loadingBannerVideos &&
                  Array.from(
                    { length: Math.max(0, 4 - sideVideos.length) },
                    (_, index) => (
                      <HomeVideoCardSkeleton
                        featured
                        reserved
                        key={`featured-slot-${index}`}
                      />
                    )
                  )}
              </div>
            </section>

            {/* REAL CREATOR STRIP — PERSISTS ACROSS CATEGORIES */}

            <HomeTicker
              creators={creators}
              loading={loadingBannerVideos}
              onCreatorClick={handleCreatorClick}
            />

            {/* CATEGORY VIDEO GRID — NO EXTRA HEADING */}

            {videos.length > 0 ? (
              <section
                className="star-all-videos-section"
                aria-label={`${activeCategoryName} videos`}
              >
                <div className="star-video-grid">
                  {videos.map((video) => (
                    <VideoCard
                      key={video.id}
                      video={normalizeCardVideo(video)}
                      onClick={handleVideoClick}
                      onMenuClick={handleVideoMenu}
                      showThumbnailSkeleton
                      className="star-home-more-video-card"
                    />
                  ))}
                </div>
              </section>
            ) : (
              <div className="star-empty-category">
                <div className="star-empty-category-icon">★</div>
                <h2>No videos available</h2>
                <p>
                  There are currently no videos in{" "}
                  <strong>{activeCategoryName}</strong>.
                </p>
                <button
                  type="button"
                  onClick={() =>
                    handleCategoryChange(allCategory?.id ?? null)
                  }
                >
                  View All Videos
                </button>
              </div>
            )}

            <HomeAnnouncementStrip />
          </>
        )}
      </div>
    </section>
  );
}

export default Home;
