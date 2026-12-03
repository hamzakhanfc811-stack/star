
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

const allowedRoles = ["admin", "moderation", "finance", "support"] as const;
type AdminRole = typeof allowedRoles[number];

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

    const authorization = request.headers.get("Authorization");
    const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];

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
      console.error("Admin management configuration incomplete.", requestId);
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

    // Verify the caller's access token.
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

    // Verify the caller's active Super Admin role.
    const { data: roleRows, error: roleError } =
      await userClient.rpc("get_my_admin_role");

    if (roleError) {
      console.error("Admin role verification failed.", requestId);
      return jsonResponse(
        { error: "Could not verify admin permissions." },
        403,
        origin,
      );
    }

    const callerRole = Array.isArray(roleRows) ? roleRows[0] : null;

    if (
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

    if (!isRecord(body) || typeof body.action !== "string") {
      return jsonResponse(
        { error: "A valid action is required." },
        400,
        origin,
      );
    }

    // Audit helper for actions that do not use a transactional RPC.
    const writeAudit = async (
      action: string,
      entityId: string,
      oldValues: Record<string, unknown> | null,
      newValues: Record<string, unknown> | null,
    ) => {
      const { error } = await adminClient
        .from("monetization_audit_logs")
        .insert({
          actor_user_id: actorId,
          action,
          entity_type: "admin_user",
          entity_id: entityId,
          old_values: oldValues,
          new_values: newValues,
        });

      if (error) {
        console.error("Admin audit log insert failed.", requestId);
        throw new Error("Audit log could not be saved.");
      }
    };

    // Retrieve an existing target Admin.
    const getTargetAdmin = async (targetId: string) => {
      const { data, error } = await adminClient
        .from("admin_users")
        .select("user_id, role, is_active")
        .eq("user_id", targetId)
        .maybeSingle();

      if (error) {
        console.error("Target Admin lookup failed.", requestId);
        throw new Error("Could not retrieve target admin.");
      }

      if (!data) {
        throw new Error("Admin account not found.");
      }

      if (data.role === "super_admin") {
        throw new Error("The Super Admin account cannot be modified.");
      }

      return data;
    };

    // 1. Create an invited Admin account.
    if (body.action === "create_admin") {
      const email = typeof body.email === "string"
        ? body.email.trim().toLowerCase()
        : "";

      const role = body.role;

      if (
        !email ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        typeof role !== "string" ||
        !allowedRoles.includes(role as AdminRole)
      ) {
        return jsonResponse(
          { error: "A valid email and permitted admin role are required." },
          400,
          origin,
        );
      }

      const inviteRedirectUrl = Deno.env.get(
        "ADMIN_INVITE_REDIRECT_URL",
      );

      if (!inviteRedirectUrl) {
        return jsonResponse(
          { error: "Admin invitation redirect URL is not configured." },
          500,
          origin,
        );
      }

      const { data: inviteData, error: inviteError } =
        await adminClient.auth.admin.inviteUserByEmail(email, {
          redirectTo: inviteRedirectUrl,
        });

      if (inviteError || !inviteData.user) {
        console.error("Admin invitation failed.", requestId);
        return jsonResponse(
          {
            error:
              "Could not invite this user. Check whether the account already exists.",
          },
          400,
          origin,
        );
      }

      const newUserId = inviteData.user.id;

      const { error: insertError } = await adminClient
        .from("admin_users")
        .insert({
          user_id: newUserId,
          role,
          is_active: true,
          created_by: actorId,
        });

      if (insertError) {
        await adminClient.auth.admin.deleteUser(newUserId);

        console.error("Admin role assignment failed.", requestId);

        return jsonResponse(
          {
            error:
              "Could not assign the admin role. The invited account was rolled back.",
          },
          500,
          origin,
        );
      }

      try {
        await writeAudit(
          "admin_created",
          newUserId,
          null,
          { email, role, is_active: true },
        );
      } catch {
        await adminClient
          .from("admin_users")
          .delete()
          .eq("user_id", newUserId);

        await adminClient.auth.admin.deleteUser(newUserId);

        return jsonResponse(
          {
            error:
              "Audit logging failed. The new admin account was rolled back.",
          },
          500,
          origin,
        );
      }

      return jsonResponse(
        {
          success: true,
          message: "Admin invitation sent successfully.",
          user_id: newUserId,
          role,
        },
        200,
        origin,
      );
    }

    // All remaining actions require a target user ID.
    const targetId = typeof body.target_user_id === "string"
      ? body.target_user_id
      : "";

    if (!isValidUUID(targetId)) {
      return jsonResponse(
        { error: "A valid target_user_id is required." },
        400,
        origin,
      );
    }

    // 2. Change an existing Admin role.
    if (body.action === "update_role") {
      const newRole = body.role;

      if (
        typeof newRole !== "string" ||
        !allowedRoles.includes(newRole as AdminRole)
      ) {
        return jsonResponse(
          { error: "Invalid admin role." },
          400,
          origin,
        );
      }

      const { data, error } = await userClient.rpc(
        "manage_admin_account",
        {
          p_target_user_id: targetId,
          p_action: "update_role",
          p_new_role: newRole,
          p_is_active: null,
        },
      );

      if (error) {
        console.error("Admin role update failed.", requestId);
        return jsonResponse(
          { error: "Could not update admin role." },
          400,
          origin,
        );
      }

      return jsonResponse(
        {
          success: true,
          message: "Admin role updated.",
          role: newRole,
          result: data,
        },
        200,
        origin,
      );
    }

    // 3. Activate or deactivate an Admin.
    if (body.action === "set_active") {
      if (typeof body.is_active !== "boolean") {
        return jsonResponse(
          { error: "is_active must be true or false." },
          400,
          origin,
        );
      }

      const { data, error } = await userClient.rpc(
        "manage_admin_account",
        {
          p_target_user_id: targetId,
          p_action: "set_active",
          p_new_role: null,
          p_is_active: body.is_active,
        },
      );

      if (error) {
        console.error("Admin status update failed.", requestId);
        return jsonResponse(
          { error: "Could not update admin status." },
          400,
          origin,
        );
      }

      return jsonResponse(
        {
          success: true,
          message: body.is_active
            ? "Admin activated."
            : "Admin deactivated.",
          is_active: body.is_active,
          result: data,
        },
        200,
        origin,
      );
    }

    // 4. Send Password Reset Email to an existing Admin.
    if (body.action === "send_password_reset") {
      const target = await getTargetAdmin(targetId);

      const resetRedirectUrl = Deno.env.get(
        "ADMIN_PASSWORD_RESET_REDIRECT_URL",
      );

      if (!resetRedirectUrl) {
        return jsonResponse(
          { error: "Password reset redirect URL is not configured." },
          500,
          origin,
        );
      }

      const { data: targetUserData, error: targetUserError } =
        await adminClient.auth.admin.getUserById(targetId);

      const targetEmail = targetUserData.user?.email;

      if (targetUserError || !targetEmail) {
        return jsonResponse(
          { error: "Admin email address not found." },
          404,
          origin,
        );
      }

      const { error: resetError } =
        await userClient.auth.resetPasswordForEmail(
          targetEmail,
          { redirectTo: resetRedirectUrl },
        );

      if (resetError) {
        console.error("Password reset email request failed.", requestId);

        return jsonResponse(
          { error: "Could not send Password Reset Email." },
          500,
          origin,
        );
      }

      await writeAudit(
        "admin_password_reset_requested",
        targetId,
        null,
        { email: targetEmail, role: target.role },
      );

      return jsonResponse(
        {
          success: true,
          message: "Password Reset Email requested successfully.",
        },
        200,
        origin,
      );
    }

    return jsonResponse(
      { error: "Unsupported action." },
      400,
      origin,
    );
  } catch (error) {
    console.error("Admin management request failed.", {
      requestId,
      message: error instanceof Error
        ? error.message
        : "Unknown error",
    });

    return jsonResponse(
      {
        error: "The request could not be completed.",
        request_id: requestId,
      },
      500,
      origin,
    );
  }
});
