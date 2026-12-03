import { supabase } from "../supabase.js";

const STORAGE_BUCKET = "site-banners";
const SIGNED_URL_TTL_SECONDS = 60 * 60;
const SIGNED_URL_REFRESH_MARGIN_MS = 5 * 60 * 1000;
const BANNER_ORDER = {
  desktop: ["desktop_1", "desktop_2"],
  mobile: ["mobile_1", "mobile_2"],
};

export async function fetchPublishedWebsiteBanner(bannerType, currentBanner = null) {
  if (!["desktop", "mobile"].includes(bannerType)) {
    throw new Error("Unsupported website banner type.");
  }

  const { data, error } = await supabase.functions.invoke("website-banners", {
    body: {
      action: "get_published",
      banner_type: bannerType,
    },
  });

  if (error) {
    throw error;
  }

  const published = data?.published ?? {};
  const slot = BANNER_ORDER[bannerType].find((candidate) => typeof published[candidate]?.storage_path === "string");
  const configuration = slot ? published[slot] : null;

  if (!configuration?.storage_path) {
    return null;
  }

  const unchanged =
    currentBanner?.storagePath === configuration.storage_path &&
    currentBanner?.updatedAt === configuration.updated_at &&
    currentBanner?.expiresAt > Date.now() + SIGNED_URL_REFRESH_MARGIN_MS;

  if (unchanged) {
    return currentBanner;
  }

  const { data: urlData, error: urlError } = await supabase.storage
    .from(STORAGE_BUCKET)
    .createSignedUrl(configuration.storage_path, SIGNED_URL_TTL_SECONDS);

  if (urlError) {
    throw urlError;
  }

  if (!urlData?.signedUrl) {
    throw new Error("Storage did not return a signed banner URL.");
  }

  return {
    bannerType,
    imageUrl: urlData.signedUrl,
    storagePath: configuration.storage_path,
    updatedAt: configuration.updated_at,
    expiresAt: Date.now() + SIGNED_URL_TTL_SECONDS * 1000,
  };
}
