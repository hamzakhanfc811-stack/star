
import { supabase } from "../supabase.js";

export async function requireAuthentication() {
  try {
    const {
      data: { session },
      error,
    } = await supabase.auth.getSession();

    if (error) {
      console.error("STAR authentication check failed:", error);
      return false;
    }

    if (!session) {
      window.dispatchEvent(new CustomEvent("star:open-auth"));
      return false;
    }

    // Check whether the authenticated user is banned.
    const {
      data: isBlocked,
      error: moderationError,
    } = await supabase.rpc("is_user_moderation_blocked");

    if (moderationError) {
      console.error(
        "STAR moderation status check failed:",
        moderationError
      );

      window.alert(
        "Unable to verify your account status. Please try again."
      );

      return false;
    }

    if (isBlocked === true) {
      window.alert(
        "Your account is currently restricted. You cannot perform account actions while this restriction is active. You can still watch public videos."
      );

      return false;
    }

    return true;
  } catch (error) {
    console.error("STAR authentication check failed:", error);
    return false;
  }
}
