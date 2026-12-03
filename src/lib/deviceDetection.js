const TABLET_USER_AGENT = /\b(?:iPad|Tablet|PlayBook|Silk)\b/i;
const PHONE_USER_AGENT = /\b(?:iPhone|Windows Phone|IEMobile)\b/i;

export function isMobilePhoneDevice({
  userAgent = "",
  platform = "",
  maxTouchPoints = 0,
  mobileHint = null,
  developmentPreviewOverride = false,
} = {}) {
  const isAndroid = /\bAndroid\b/i.test(userAgent) || platform === "Android";
  const isAndroidPhone = /\bAndroid\b/i.test(userAgent) &&
    /\bMobile\b/i.test(userAgent);
  const isIPadOS =
    (/\bMacintosh\b/i.test(userAgent) ||
      platform === "MacIntel") &&
    Number(maxTouchPoints) > 1;
  const isAndroidTablet = isAndroid && !isAndroidPhone;

  if (
    isIPadOS ||
    TABLET_USER_AGENT.test(userAgent) ||
    isAndroidTablet
  ) {
    return false;
  }

  if (PHONE_USER_AGENT.test(userAgent) || isAndroidPhone) {
    return true;
  }

  if (developmentPreviewOverride) {
    return true;
  }

  if (mobileHint === false) {
    return false;
  }

  return false;
}

export function isMobilePhone() {
  if (typeof navigator === "undefined") {
    return false;
  }

  const mobileHint =
    typeof navigator.userAgentData?.mobile === "boolean"
      ? navigator.userAgentData.mobile
      : null;

  // In development, set VITE_SHORTS_MOBILE_PREVIEW=phone in .env.local
  // and restart Vite to enable preview; remove it or set it to false to disable.
  const developmentPreviewOverride =
    import.meta.env.DEV &&
    import.meta.env.VITE_SHORTS_MOBILE_PREVIEW === "phone";

  return isMobilePhoneDevice({
    userAgent: navigator.userAgent || "",
    platform: navigator.platform || "",
    maxTouchPoints: navigator.maxTouchPoints || 0,
    mobileHint,
    developmentPreviewOverride,
  });
}

export function subscribeToDeviceChanges(onChange) {
  const updateDeviceClassification = () => {
    onChange(isMobilePhone());
  };

  window.addEventListener("resize", updateDeviceClassification);
  window.addEventListener("orientationchange", updateDeviceClassification);
  window.addEventListener("pageshow", updateDeviceClassification);
  window.addEventListener("focus", updateDeviceClassification);

  return () => {
    window.removeEventListener("resize", updateDeviceClassification);
    window.removeEventListener("orientationchange", updateDeviceClassification);
    window.removeEventListener("pageshow", updateDeviceClassification);
    window.removeEventListener("focus", updateDeviceClassification);
  };
}
