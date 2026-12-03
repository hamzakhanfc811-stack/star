
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.117.2";

const allowedOrigins = (Deno.env.get("ADMIN_ALLOWED_ORIGINS") ?? "")
  .split(",")
  .map((value) => value.trim())
  .filter(Boolean);

const corsHeaders = (origin: string | null) => ({
  ...(origin && allowedOrigins.includes(origin)
    ? { "Access-Control-Allow-Origin": origin }
    : {}),
  "Access-Control-Allow-Headers":
    "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  Vary: "Origin",
});

const jsonResponse = (
  body: Record<string, unknown>,
  status: number,
  origin: string | null,
) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders(origin),
      "Content-Type": "application/json",
    },
  });

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

const isValidUUID = (value: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

Deno.serve(async (request) => {
  const requestId = crypto.randomUUID();
  const origin = request.headers.get("Origin");

  try {
    if (origin && !allowedOrigins.includes(origin)) {
      return jsonResponse({ error: "Origin not allowed." }, 403, null);
    }

    if (request.method === "OPTIONS") {
      return new Response("ok", {
        status: 204,
        headers: corsHeaders(origin),
      });
    }

    if (request.method !== "POST") {
      return jsonResponse({ error: "Method not allowed." }, 405, origin);
    }

    const token = request.headers
      .get("Authorization")
      ?.match(/^Bearer\s+(.+)$/i)?.[1];

    if (!token) {
      return jsonResponse(
        { error: "Authentication required." },
        401,
        origin,
      );
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (
      !supabaseUrl ||
      !anonKey ||
      !serviceRoleKey ||
      allowedOrigins.length === 0
    ) {
      console.error("User moderation configuration incomplete.", requestId);
      return jsonResponse(
        { error: "Server configuration error." },
        500,
        origin,
      );
    }

    const userClient = createClient(supabaseUrl, anonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
      global: {
        headers: { Authorization: `Bearer ${token}` },
      },
    });

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });

    const { data: authData, error: authError } =
      await userClient.auth.getUser(token);

    if (authError || !authData.user) {
      return jsonResponse(
        { error: "Invalid or expired session." },
        401,
        origin,
      );
    }

    const actorId = authData.user.id;

    const { data: roleRows, error: roleError } =
      await userClient.rpc("get_my_admin_role");

    const callerRole = Array.isArray(roleRows) ? roleRows[0] : null;

    if (
      roleError ||
      !callerRole ||
      callerRole.role !== "super_admin" ||
      callerRole.is_active !== true
    ) {
      return jsonResponse(
        { error: "Active Super Admin access required." },
        403,
        origin,
      );
    }

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return jsonResponse({ error: "Invalid JSON body." }, 400, origin);
    }

    if (!isRecord(body)) {
      return jsonResponse({ error: "Invalid request body." }, 400, origin);
    }

    const action = body.action;
    const targetUserId = body.target_user_id;
    const reason =
      typeof body.reason === "string" ? body.reason.trim() : "";

    if (
      typeof targetUserId !== "string" ||
      !isValidUUID(targetUserId)
    ) {
      return jsonResponse({ error: "Valid target_user_id is required." }, 400, origin);
    }

    if (targetUserId === actorId) {
      return jsonResponse(
        { error: "You cannot moderate your own account." },
        403,
        origin,
      );
    }

    if (!["temporary_ban", "permanent_ban", "delete_user"].includes(
      String(action),
    )) {
      return jsonResponse({ error: "Unsupported moderation action." }, 400, origin);
    }

    if (!reason || reason.length > 1000) {
      return jsonResponse(
        { error: "A reason between 1 and 1000 characters is required." },
        400,
        origin,
      );
    }

    // Protect every Admin account and Storage Admin account.
    const [adminResult, storageResult] = await Promise.all([
      adminClient
        .from("admin_users")
        .select("user_id")
        .eq("user_id", targetUserId)
        .maybeSingle(),
      adminClient
        .from("storage_admins")
        .select("user_id")
        .eq("user_id", targetUserId)
        .maybeSingle(),
    ]);

    if (adminResult.error || storageResult.error) {
      console.error("Protected account lookup failed.", requestId);
      return jsonResponse(
        { error: "Could not verify target account protection." },
        500,
        origin,
      );
    }

    if (adminResult.data || storageResult.data) {
      return jsonResponse(
        { error: "Admin and Storage Admin accounts are protected." },
        403,
        origin,
      );
    }

    const { data: targetResult, error: targetError } =
      await adminClient.auth.admin.getUserById(targetUserId);

    if (targetError || !targetResult.user) {
      return jsonResponse({ error: "Target user not found." }, 404, origin);
    }

    // Delete is deliberately disabled until its financial-safe,
    // transactional content purge has been implemented and verified.
    if (action === "delete_user") {
      return jsonResponse(
        {
          error: "User deletion is not enabled yet.",
          message:
            "The financial-safe deletion workflow must be completed before this action can run. No user data was changed.",
        },
        409,
        origin,
      );
    }

    let days: number | null = null;
    let moderationStatus: "temporary_ban" | "permanent_ban";
    let bannedUntil: string | null = null;
    let banDuration: string;

    if (action === "temporary_ban") {
      if (
        typeof body.days !== "number" ||
        !Number.isInteger(body.days) ||
        body.days < 1 ||
        body.days > 3650
      ) {
        return jsonResponse(
          { error: "Ban duration must be between 1 and 3650 days." },
          400,
          origin,
        );
      }

      days = body.days;
      moderationStatus = "temporary_ban";
      bannedUntil = new Date(
        Date.now() + days * 24 * 60 * 60 * 1000,
      ).toISOString();
      banDuration = `${days}d`;
    } else {
      moderationStatus = "permanent_ban";

      // Long Auth ban plus persistent moderation status.
      // Application/RLS enforcement is also required for permanent access denial.
      banDuration = "876000h";
    }

    const { data: previousStatus, error: previousError } =
      await adminClient
        .from("user_moderation_status")
        .select("*")
        .eq("user_id", targetUserId)
        .maybeSingle();

    if (previousError) {
      console.error("Could not read previous moderation status.", requestId);
      return jsonResponse(
        { error: "Could not read moderation status." },
        500,
        origin,
      );
    }

    const existingAppMetadata = isRecord(
      targetResult.user.app_metadata,
    )
      ? targetResult.user.app_metadata
      : {};

    const { data: updatedAuth, error: authUpdateError } =
      await adminClient.auth.admin.updateUserById(targetUserId, {
        ban_duration: banDuration,
        app_metadata: {
          ...existingAppMetadata,
          moderation_status: moderationStatus,
          moderation_updated_at: new Date().toISOString(),
        },
      });

    if (authUpdateError || !updatedAuth.user) {
      console.error("Auth ban update failed.", requestId);
      return jsonResponse(
        { error: "Could not apply account ban." },
        500,
        origin,
      );
    }

    const { error: statusError } = await adminClient
      .from("user_moderation_status")
      .upsert(
        {
          user_id: targetUserId,
          moderation_status: moderationStatus,
          banned_until: bannedUntil,
          reason,
          actor_user_id: actorId,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id" },
      );

    if (statusError) {
      console.error("Moderation status save failed.", requestId);

      // Best-effort rollback of the Auth ban if DB persistence fails.
      await adminClient.auth.admin.updateUserById(targetUserId, {
        ban_duration: "none",
        app_metadata: existingAppMetadata,
      });

      return jsonResponse(
        { error: "Could not save moderation status. Auth rollback was attempted." },
        500,
        origin,
      );
    }

    const { error: logError } = await adminClient
      .from("user_moderation_logs")
      .insert({
        target_user_id: targetUserId,
        actor_user_id: actorId,
        action: moderationStatus,
        reason,
        banned_until: bannedUntil,
        metadata: {
          request_id: requestId,
          days,
          previous_status: previousStatus?.moderation_status ?? "unknown",
        },
      });

    if (logError) {
      console.error("Moderation audit log insert failed.", requestId);
      return jsonResponse(
        {
          error: "Ban was applied, but the audit log could not be saved. Admin review is required.",
          request_id: requestId,
        },
        500,
        origin,
      );
    }

    return jsonResponse(
      {
        success: true,
        action: moderationStatus,
        target_user_id: targetUserId,
        banned_until: bannedUntil,
        message:
          moderationStatus === "temporary_ban"
            ? "Temporary ban applied."
            : "Permanent ban applied. Application and RLS enforcement must also reject this user's access.",
      },
      200,
      origin,
    );
  } catch (error) {
    console.error("User moderation unhandled error.", {
      request_id: requestId,
      error: error instanceof Error ? error.message : String(error),
    });

    return jsonResponse(
      { error: "Internal server error.", request_id: requestId },
      500,
      origin,
    );
  }
});
