import { useCallback, useEffect, useRef, useState } from "react";
import { isSupabaseConfigured, supabase } from "../supabase.js";

const SLOT_KEYS = {
  desktop: ["desktop_1", "desktop_2"],
  mobile: ["mobile_1", "mobile_2"],
};
const REFRESH_INTERVAL_MS = 2 * 60 * 1000;
const SIGNED_URL_REFRESH_MARGIN_MS = 3 * 60 * 1000;

function isRecord(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function isValidBanner(slot, banner) {
  if (!isRecord(banner)) return false;
  const validPath = new RegExp(
    `^banners/${slot}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\.(jpg|jpeg|png|webp)$`,
    "i"
  );
  const expiresAt = Date.parse(banner.expires_at);

  return (
    validPath.test(banner.storage_path) &&
    typeof banner.image_url === "string" &&
    /^https:\/\//i.test(banner.image_url) &&
    Number.isFinite(expiresAt) &&
    expiresAt > Date.now() &&
    (banner.updated_at === null || typeof banner.updated_at === "string")
  );
}

export default function usePublishedWebsiteBanner(bannerType) {
  const [banners, setBanners] = useState([]);
  const bannersRef = useRef([]);
  const refreshRef = useRef(null);
  const imageFailuresRef = useRef(new Map());

  useEffect(() => {
    let isMounted = true;
    let requestSequence = 0;
    let pendingLoad = null;
    let pendingForce = false;

    const setCurrentBanners = (nextBanners) => {
      bannersRef.current = nextBanners;
      setBanners(nextBanners);
    };

    const loadBanners = (force = false) => {
      if (pendingLoad) {
        pendingForce ||= force;
        return pendingLoad;
      }

      const requestId = ++requestSequence;
      pendingLoad = (async () => {
        if (!SLOT_KEYS[bannerType]) {
          setCurrentBanners([]);
          return [];
        }
        if (!isSupabaseConfigured) {
          setCurrentBanners([]);
          return [];
        }

        try {
          const { data, error } = await supabase.functions.invoke(
            "website-banners",
            { body: { action: "get_published", banner_type: bannerType } }
          );

          if (error) throw error;
          if (!isRecord(data?.published)) {
            throw new Error("The published website banner response was invalid.");
          }

          const currentBySlot = new Map(
            bannersRef.current.map((banner) => [banner.slot, banner])
          );
          const nextBanners = [];

          for (const slot of SLOT_KEYS[bannerType]) {
            const published = data.published[slot];
            if (published === undefined) continue;
            if (!isValidBanner(slot, published)) {
              throw new Error(`The published ${slot} banner configuration was invalid.`);
            }

            const current = currentBySlot.get(slot);
            const isSameConfiguration =
              current?.storagePath === published.storage_path &&
              current?.updatedAt === published.updated_at;
            const isCurrentFresh =
              isSameConfiguration &&
              current.expiresAt > Date.now() + SIGNED_URL_REFRESH_MARGIN_MS;
            const isReturnedUrlFresh =
              Date.parse(published.expires_at) >
              Date.now() + SIGNED_URL_REFRESH_MARGIN_MS;
            const banner =
              !force && isCurrentFresh && isReturnedUrlFresh
                ? current
                : {
                    slot,
                    imageUrl: published.image_url,
                    storagePath: published.storage_path,
                    updatedAt: published.updated_at,
                    expiresAt: Date.parse(published.expires_at),
                    isLoaded: isSameConfiguration && current.isLoaded === true,
                  };

            nextBanners.push(banner);
          }

          if (isMounted && requestId === requestSequence) {
            setCurrentBanners(nextBanners);
          }
          return nextBanners;
        } catch (error) {
          console.warn(
            `Published ${bannerType} website banners could not be refreshed:`,
            error
          );
          setCurrentBanners([]);
          return [];
        }
      })().finally(() => {
        const shouldForceRefresh = pendingForce;
        pendingForce = false;
        pendingLoad = null;
        if (shouldForceRefresh && isMounted) void loadBanners(true);
      });

      return pendingLoad;
    };

    refreshRef.current = loadBanners;
    const refreshIfVisible = () => {
      if (document.visibilityState !== "hidden") void loadBanners();
    };

    void loadBanners();
    const refreshTimer = window.setInterval(
      refreshIfVisible,
      REFRESH_INTERVAL_MS
    );
    document.addEventListener("visibilitychange", refreshIfVisible);
    window.addEventListener("online", refreshIfVisible);

    return () => {
      isMounted = false;
      requestSequence += 1;
      refreshRef.current = null;
      window.clearInterval(refreshTimer);
      document.removeEventListener("visibilitychange", refreshIfVisible);
      window.removeEventListener("online", refreshIfVisible);
    };
  }, [bannerType]);

  const handleImageError = useCallback((slot, imageUrl) => {
    const banner = bannersRef.current.find((item) => item.slot === slot);
    if (!banner || banner.imageUrl !== imageUrl) return;

    const hiddenBanners = bannersRef.current.map((item) =>
      item.slot === slot ? { ...item, isLoaded: false } : item
    );
    bannersRef.current = hiddenBanners;
    setBanners(hiddenBanners);

    const configurationId = `${banner.storagePath}\u0000${banner.updatedAt ?? ""}`;
    const failures = imageFailuresRef.current.get(configurationId) || 0;
    imageFailuresRef.current.set(configurationId, failures + 1);

    if (failures === 0) {
      refreshRef.current?.(true);
      return;
    }

    const withoutFailedBanner = hiddenBanners.filter((item) => item.slot !== slot);
    bannersRef.current = withoutFailedBanner;
    setBanners(withoutFailedBanner);
  }, []);

  const handleImageLoad = useCallback((slot, imageUrl) => {
    const banner = bannersRef.current.find((item) => item.slot === slot);
    if (!banner || banner.imageUrl !== imageUrl) return;

    const loadedBanners = bannersRef.current.map((item) =>
      item.slot === slot ? { ...item, isLoaded: true } : item
    );
    bannersRef.current = loadedBanners;
    setBanners(loadedBanners);

    imageFailuresRef.current.delete(
      `${banner.storagePath}\u0000${banner.updatedAt ?? ""}`
    );
  }, []);

  return { banners, handleImageError, handleImageLoad };
}
