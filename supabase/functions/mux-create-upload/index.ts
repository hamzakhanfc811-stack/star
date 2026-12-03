import { createClient } from "https://esm.sh/@supabase/supabase-js@2.117.2";

const corsHeaders = (origin: string | null) => ({
  "Access-Control-Allow-Origin": origin ?? "null",
  "Access-Control-Allow-Headers":
    "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
});

const jsonResponse = (
  body: Record<string, unknown>,
  status: number,
  origin: string | null,
  requestId?: string,
) =>
  new Response(JSON.stringify({
    ...body,
    ...(requestId ? { requestId } : {}),
  }), {
    status,
    headers: {
      ...corsHeaders(origin),
      "Content-Type": "application/json",
    },
  });

const isUuid = (value: unknown): value is string =>
  typeof value === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    value,
  );

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

const safeDatabaseText = (value: unknown) => {
  if (typeof value !== "string") return null;

  return value
    .replace(/Bearer\s+[^\s,;]+/gi, "Bearer [REDACTED]")
    .replace(/\beyJ[\w-]+\.[\w-]+\.[\w-]+\b/g, "[REDACTED]")
    .replace(
      /\b(MUX_TOKEN_ID|MUX_TOKEN_SECRET|MUX_WEBHOOK_SECRET|SUPABASE_SERVICE_ROLE_KEY)\s*[:=]\s*[^\s,;]+/gi,
      "$1=[REDACTED]",
    )
    .replace(
      /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi,
      "[UUID]",
    )
    .slice(0, 500);
};

const safeMuxMessage = (value: unknown) => {
  if (typeof value !== "string") return null;

  return value
    .replace(/(?:Bearer|Basic)\s+\S+/gi, "[REDACTED AUTHORIZATION]")
    .replace(/\beyJ[\w-]+\.[\w-]+\.[\w-]+\b/g, "[REDACTED TOKEN]")
    .replace(/\b(?:sk|pk)_[A-Za-z0-9_-]{8,}\b/gi, "[REDACTED KEY]")
    .replace(
      /\b(MUX_TOKEN_ID|MUX_TOKEN_SECRET|SUPABASE_SERVICE_ROLE_KEY)\s*[:=]\s*[^\s,;]+/gi,
      "$1=[REDACTED]",
    )
    .replace(/(https?:\/\/[^\s?"']+)\?[^\s"']*/gi, "$1?[REDACTED]")
    .slice(0, 300);
};

Deno.serve(async (request) => {
  const requestId = crypto.randomUUID();
  const origin = request.headers.get("Origin");

  try {
  if (request.method === "OPTIONS") {
    return new Response("ok", {
      headers: corsHeaders(origin),
    });
  }

  if (request.method !== "POST") {
    return jsonResponse({ error: "Method not allowed." }, 405, origin);
  }

  const authorization = request.headers.get("Authorization");
  const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const muxTokenId = Deno.env.get("MUX_TOKEN_ID");
  const muxTokenSecret = Deno.env.get("MUX_TOKEN_SECRET");

  if (!token) {
    return jsonResponse({ error: "Sign in before uploading a video." }, 401, origin);
  }

  if (!supabaseUrl || !anonKey || !muxTokenId || !muxTokenSecret) {
    console.error(JSON.stringify({
      event: "mux_create_upload_configuration_error",
      requestId,
      missing: [
        !supabaseUrl ? "SUPABASE_URL" : null,
        !anonKey ? "SUPABASE_ANON_KEY" : null,
        !muxTokenId ? "MUX_TOKEN_ID" : null,
        !muxTokenSecret ? "MUX_TOKEN_SECRET" : null,
      ].filter(Boolean),
    }));
    return jsonResponse({ error: "Mux upload is not configured on the server." }, 500, origin, requestId);
  }

  const supabase = createClient(supabaseUrl, anonKey, {
    global: {
      headers: { Authorization: `Bearer ${token}` },
    },
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser(token);

  if (authError || !user) {
    return jsonResponse({ error: "Your STAR session is invalid or expired." }, 401, origin);
  }

  let body: Record<string, unknown>;
  try {
    const parsedBody: unknown = await request.json();
    if (
      !parsedBody ||
      typeof parsedBody !== "object" ||
      Array.isArray(parsedBody)
    ) {
      return jsonResponse({ error: "Invalid JSON request body." }, 400, origin);
    }
    body = parsedBody as Record<string, unknown>;
  } catch {
    return jsonResponse({ error: "Invalid JSON request body." }, 400, origin);
  }

  const {
    videoId,
    title,
    description,
    category,
    visibility,
    isShort,
    thumbnailUrl,
    duration,
    corsOrigin,
  } = body;

  const parsedDuration = Number(duration);

  if (
    !isUuid(videoId) ||
    typeof title !== "string" ||
    !title.trim() ||
    title.trim().length > 100 ||
    typeof description !== "string" ||
    description.length > 5000 ||
    typeof category !== "string" ||
    !["public", "unlisted", "private"].includes(String(visibility)) ||
    typeof isShort !== "boolean" ||
    (thumbnailUrl !== null && typeof thumbnailUrl !== "string") ||
    !Number.isInteger(parsedDuration) ||
    parsedDuration <= 0
  ) {
    return jsonResponse({ error: "Upload metadata is invalid." }, 400, origin);
  }

  const durationSeconds = Math.round(parsedDuration);

  let muxCorsOrigin: string;
  if (origin) {
    let parsedOrigin: URL;
    try {
      parsedOrigin = new URL(origin);
    } catch {
      return jsonResponse({ error: "Browser origin is invalid." }, 400, origin);
    }

    if (!["http:", "https:"].includes(parsedOrigin.protocol)) {
      return jsonResponse({ error: "Browser origin is invalid." }, 400, origin);
    }

    if (
      corsOrigin !== undefined &&
      corsOrigin !== "*" &&
      corsOrigin !== parsedOrigin.origin
    ) {
      return jsonResponse({ error: "Browser origin does not match the request." }, 400, origin);
    }

    muxCorsOrigin = parsedOrigin.origin;
  } else if (corsOrigin === "*") {
    muxCorsOrigin = "*";
  } else {
    return jsonResponse(
      { error: "A browser origin or native Mux upload mode is required." },
      400,
      origin,
    );
  }

  const markVideoFailed = async (stage: string) => {
    const { data: failedVideo, error } = await supabase
      .from("videos")
      .update({ status: "failed" })
      .eq("id", videoId)
      .eq("owner_user_id", user.id)
      .select("id")
      .maybeSingle();

    if (error || !failedVideo) {
      console.error(JSON.stringify({
        event: "mux_create_upload_database_error",
        requestId,
        stage,
        code: error?.code ?? "NO_ROW_UPDATED",
      }));
    }
  };

  if (thumbnailUrl !== null) {
    let parsedThumbnail: URL;
    try {
      parsedThumbnail = new URL(String(thumbnailUrl));
    } catch {
      return jsonResponse({ error: "Thumbnail URL is invalid." }, 400, origin);
    }

    const expectedThumbnailPrefix =
      `${supabaseUrl.replace(/\/$/, "")}/storage/v1/object/public/thumbnails/${user.id}/`;
    if (!parsedThumbnail.href.startsWith(expectedThumbnailPrefix)) {
      return jsonResponse({ error: "Thumbnail URL is not owned by this STAR user." }, 400, origin);
    }
  }

  const { data: existingVideo, error: existingError } = await supabase
    .from("videos")
    .select("id, mux_upload_id, status")
    .eq("id", videoId)
    .maybeSingle();

  if (existingError) {
    console.error(JSON.stringify({
      event: "mux_create_upload_database_error",
      requestId,
      stage: "load_existing_video",
      code: existingError.code ?? null,
    }));
    return jsonResponse({ error: "Unable to check the existing video upload." }, 500, origin, requestId);
  }

  if (existingVideo && !existingVideo.mux_upload_id && existingVideo.status !== "failed") {
    return jsonResponse({ error: "This video upload is already being initialized." }, 409, origin);
  }

  if (existingVideo?.mux_upload_id && existingVideo.status === "processing") {
    let existingUploadResponse: Response;
    try {
      existingUploadResponse = await fetch(
        `https://api.mux.com/video/v1/uploads/${encodeURIComponent(existingVideo.mux_upload_id)}`,
        {
          headers: {
            Authorization: `Basic ${btoa(`${muxTokenId}:${muxTokenSecret}`)}`,
          },
        },
      );
    } catch (error) {
      console.error(JSON.stringify({
        event: "mux_create_upload_network_error",
        requestId,
        stage: "recover_existing_upload",
        errorName: error instanceof Error ? error.name : "UnknownError",
      errorMessage: error instanceof Error ? error.message : String(error),
      errorStack: error instanceof Error ? error.stack : null,
      }));
      return jsonResponse({ error: "Unable to check the existing Mux upload." }, 502, origin, requestId);
    }

    const existingUploadResult: unknown = await existingUploadResponse
      .json()
      .catch(() => null);
    const existingUploadData =
      isRecord(existingUploadResult) && isRecord(existingUploadResult.data)
        ? existingUploadResult.data
        : null;
    if (
      existingUploadResponse.ok &&
      existingUploadData?.status === "waiting" &&
      typeof existingUploadData.url === "string"
    ) {
      return jsonResponse({
        videoId,
        uploadUrl: existingUploadData.url,
      }, 200, origin, requestId);
    }

    return jsonResponse({
      error: "This video already has an active or completed Mux upload.",
    }, 409, origin, requestId);
  }

  let categoryId: string | null = null;
  const { data: categoryRow, error: categoryError } = await supabase
    .from("categories")
    .select("id")
    .eq("name", category)
    .maybeSingle();

  if (categoryError) {
    console.error(JSON.stringify({
      event: "mux_create_upload_database_error",
      requestId,
      stage: "validate_category",
      code: categoryError.code ?? null,
    }));
    return jsonResponse({ error: "Unable to validate the selected category." }, 500, origin, requestId);
  }

  if (!categoryRow) {
    return jsonResponse({ error: "The selected category is not available." }, 400, origin);
  }
  categoryId = categoryRow.id;

  const { data: channel, error: channelError } = await supabase
    .from("channels")
    .select("id")
    .eq("owner_user_id", user.id)
    .maybeSingle();

  if (channelError) {
    console.error(JSON.stringify({
      event: "mux_create_upload_database_error",
      requestId,
      stage: "load_channel",
      code: channelError.code ?? null,
    }));
    return jsonResponse({ error: "Unable to load your STAR channel." }, 500, origin, requestId);
  }

  if (existingVideo) {
    const { error: retryError } = await supabase
      .from("videos")
      .update({
        title: title.trim(),
        description: description.trim() || null,
        category_id: categoryId,
        visibility,
        is_short: isShort,
        thumbnail_url: thumbnailUrl,
        duration: durationSeconds,
        status: "processing",
        published_at: null,
        mux_asset_id: null,
        mux_playback_id: null,
        mux_upload_id: null,
      })
      .eq("id", videoId)
      .eq("owner_user_id", user.id);

    if (retryError) {
      console.error(JSON.stringify({
        event: "mux_create_upload_database_error",
        requestId,
        stage: "reset_failed_video",
        code: retryError.code ?? null,
      }));
      return jsonResponse({ error: "Unable to retry the video upload." }, 500, origin, requestId);
    }
  } else {
    const {
      error: insertError,
      status: insertStatus,
    } = await supabase
      .from("videos")
      .insert({
        id: videoId,
        owner_user_id: user.id,
        channel_id: channel?.id ?? null,
        title: title.trim(),
        description: description.trim() || null,
        category_id: categoryId,
        visibility,
        is_short: isShort,
        thumbnail_url: thumbnailUrl,
        duration: durationSeconds,
        status: "processing",
        published_at: null,
      });

    if (insertError) {
      const diagnostic = {
        table: "videos",
        operation: "INSERT",
        databaseHttpStatus: insertStatus,
        code: insertError.code ?? null,
        message: safeDatabaseText(insertError.message),
        details: safeDatabaseText(insertError.details),
        hint: safeDatabaseText(insertError.hint),
      };
      console.error(JSON.stringify({
        event: "mux_create_upload_database_error",
        requestId,
        stage: "create_video",
        ...diagnostic,
      }));
      if (insertError.code === "23505") {
        return jsonResponse({
          error: "This upload already exists. Refresh the page and check its status before retrying.",
          diagnostic,
        }, 409, origin, requestId);
      }
      return jsonResponse({
        error: "Unable to create the STAR video record.",
        diagnostic,
      }, 500, origin, requestId);
    }
  }

  let muxResponse: Response;
  let muxResult: unknown;
  try {
    muxResponse = await fetch("https://api.mux.com/video/v1/uploads", {
      method: "POST",
      headers: {
        Authorization: `Basic ${btoa(`${muxTokenId}:${muxTokenSecret}`)}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        cors_origin: muxCorsOrigin,
        timeout: 3600,
        new_asset_settings: {
          playback_policies: ["public"],
          video_quality: "basic",
          passthrough: videoId,
          meta: {
            title: title.trim(),
            external_id: videoId,
          },
        },
      }),
    });
    muxResult = await muxResponse.json().catch(() => null);
  } catch (error) {
    console.error(JSON.stringify({
      event: "mux_create_upload_network_error",
      requestId,
      stage: "create_mux_direct_upload",
      errorName: error instanceof Error ? error.name : "UnknownError",
      errorMessage: error instanceof Error ? error.message : String(error),
      errorStack: error instanceof Error ? error.stack : null,
    }));
    await markVideoFailed("mark_failed_after_mux_network_error");
    return jsonResponse({ error: "Could not connect to Mux to create the upload." }, 502, origin, requestId);
  }

  const muxData =
    isRecord(muxResult) && isRecord(muxResult.data) ? muxResult.data : null;
  const muxError =
    isRecord(muxResult) && isRecord(muxResult.error) ? muxResult.error : null;
  if (
    !muxResponse.ok ||
    typeof muxData?.id !== "string" ||
    typeof muxData.url !== "string"
  ) {
    const muxErrorMessages = Array.isArray(muxError?.messages)
      ? muxError.messages
        .map(safeMuxMessage)
        .filter((message): message is string => Boolean(message))
        .slice(0, 5)
      : [];
    const muxErrorMessage = safeMuxMessage(muxError?.message);
    const muxDetail =
      muxErrorMessage ||
      muxErrorMessages.join("; ") ||
      "Mux did not provide a validation message.";

    console.error(JSON.stringify({
      event: "mux_create_upload_mux_error",
      requestId,
      stage: "create_mux_direct_upload",
      status: muxResponse.status,
      errorType: typeof muxError?.type === "string"
        ? muxError.type
        : null,
      errorCode: typeof muxError?.code === "string"
        ? muxError.code
        : null,
      errorMessage: muxErrorMessage,
      errorMessages: muxErrorMessages,
      corsOriginMode: muxCorsOrigin === "*" ? "native-wildcard" : "browser-origin",
    }));
    await markVideoFailed("mark_failed_after_mux_api_error");

    return jsonResponse(
      {
        error: `Mux rejected the direct upload request (${muxDetail}).`,
        diagnostic: {
          status: muxResponse.status,
          type: typeof muxError?.type === "string"
            ? safeMuxMessage(muxError.type)
            : null,
          code: typeof muxError?.code === "string"
            ? safeMuxMessage(muxError.code)
            : null,
        },
        requestId,
      },
      502,
      origin,
    );
  }

  const { data: savedVideo, error: updateError } = await supabase
    .from("videos")
    .update({
      mux_upload_id: muxData.id,
      duration: durationSeconds,
    })
    .eq("id", videoId)
    .eq("owner_user_id", user.id)
    .select("id")
    .maybeSingle();

  if (updateError || !savedVideo) {
    console.error(JSON.stringify({
      event: "mux_create_upload_database_error",
      requestId,
      stage: "save_mux_upload_reference",
      code: updateError?.code ?? "NO_ROW_UPDATED",
    }));
    await markVideoFailed("mark_failed_after_upload_reference_error");
    return jsonResponse({ error: "Mux created an upload, but STAR could not save its upload reference." }, 500, origin, requestId);
  }

  return jsonResponse({
    videoId,
    uploadUrl: muxData.url,
  }, 200, origin);
  } catch (error) {
    console.error(JSON.stringify({
      event: "mux_create_upload_unhandled_error",
      requestId,
      errorName: error instanceof Error ? error.name : "UnknownError",
      errorMessage: error instanceof Error ? error.message : String(error),
      errorStack: error instanceof Error ? error.stack : null,
    }));
    return jsonResponse({
      error: "Unable to create the Mux upload. Please try again.",
    }, 500, origin, requestId);
  }
});



