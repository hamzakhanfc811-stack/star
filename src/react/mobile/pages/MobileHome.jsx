import MobileMiniBanners from "../components/MobileMiniBanners.jsx";
import MobileVideoFeed from "../components/MobileVideoFeed.jsx";
import usePublishedWebsiteBanner from "../../../lib/usePublishedWebsiteBanner.js";
import "./MobileHome.css";

export default function MobileHome({
  categories = [],
  activeCategoryId = null,
  onCategoryChange,
}) {
  const {
    banners: publishedBanners,
    handleImageError: handleBannerImageError,
    handleImageLoad: handleBannerImageLoad,
  } = usePublishedWebsiteBanner("mobile");
  const mobileBannerOne = publishedBanners.find(
    (banner) => banner.slot === "mobile_1"
  );
  const renderBannerImage = (banner) => banner && (
    <img
      key={`${banner.storagePath}:${banner.updatedAt}`}
      src={banner.imageUrl}
      alt=""
      onLoad={() => handleBannerImageLoad(banner.slot, banner.imageUrl)}
      onError={() => handleBannerImageError(banner.slot, banner.imageUrl)}
      className={`mobile-home-admin-banner-image${banner.isLoaded ? " is-loaded" : ""}`}
      data-banner-slot={banner.slot}
    />
  );

  return (
    <div className="mobile-home-page">
      <nav className="mobile-home-categories" aria-label="Video categories">
        {categories.map((category) => {
          const isActive =
            String(category.id) === String(activeCategoryId);

          return (
            <button
              key={category.id}
              type="button"
              className={`mobile-home-category${isActive ? " is-active" : ""}`}
              aria-pressed={isActive}
              onClick={() => onCategoryChange?.(category.id)}
            >
              {category.name}
            </button>
          );
        })}
      </nav>

      {mobileBannerOne && (
        <section
          className="mobile-home-banner-slot"
          aria-label="STAR mobile banner"
        >
          {renderBannerImage(mobileBannerOne)}
        </section>
      )}

      <MobileMiniBanners />

      <MobileVideoFeed categoryId={activeCategoryId} />
    </div>
  );
}
