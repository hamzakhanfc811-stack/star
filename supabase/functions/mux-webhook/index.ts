
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.117.2";

const encoder = new TextEncoder();
const WEBHOOK_TOLERANCE_SECONDS = 5 * 60;

function hexToBytes(hex: string) {
  const clean = hex.trim();

  if (clean.length % 2 !== 0) {
    throw new Error("Invalid hex string");
  }

  const bytes = new Uint8Array(clean.length / 2);

  for (let i = 0; i < clean.length; i += 2) {
    bytes[i / 2] = parseInt(clean.slice(i, i + 2), 16);
  }

  return bytes;
}

function timingSafeEqual(a: Uint8Array, b: Uint8Array) {
  if (a.length !== b.length) return false;

  let result = 0;

  for (let i = 0; i < a.length; i++) {
    result |= a[i] ^ b[i];
  }

  return result === 0;
}

async function hmacSha256(
  key: string,
  message: string
): Promise<ArrayBuffer> {
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    encoder.encode(key),
    {
      name: "HMAC",
      hash: "SHA-256",
    },
    false,
    ["sign"]
  );

  return crypto.subtle.sign(
    "HMAC",
    cryptoKey,
    encoder.encode(message)
  );
}

function arrayBufferToHex(buffer: ArrayBuffer) {
  return Array.from(new Uint8Array(buffer))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

async function validMuxSignature(
  signatureHeader: string,
  rawBody: string,
  secret: string
) {
  if (!signatureHeader) return false;

  const parts = signatureHeader.split(",");

  let timestamp = "";
  const signatures: string[] = [];

  for (const part of parts) {
    const [key, value] = part.split("=");

    if (key === "t") timestamp = value || "";
    if (key === "v1") signatures.push(value || "");
  }

  if (!timestamp || signatures.length === 0) return false;

  const timestampNumber = Number(timestamp);

  if (!Number.isFinite(timestampNumber)) return false;

  const now = Math.floor(Date.now() / 1000);

  if (
    Math.abs(now - timestampNumber) >
    WEBHOOK_TOLERANCE_SECONDS
  ) {
    return false;
  }

  const signedPayload = `${timestamp}.${rawBody}`;

  const expectedBuffer = await hmacSha256(
    secret,
    signedPayload
  );

  const expectedHex = arrayBufferToHex(expectedBuffer);

  for (const signature of signatures) {
    try {
      const expectedBytes = hexToBytes(expectedHex);
      const receivedBytes = hexToBytes(signature);

      if (timingSafeEqual(expectedBytes, receivedBytes)) {
        return true;
      }
    } catch {
      // Ignore malformed signatures.
    }
  }

  return false;
}

async function getMuxAssetDuration(
  assetId: string,
  muxTokenId: string,
  muxTokenSecret: string
): Promise<number | null> {
  try {
    const credentials = btoa(
      `${muxTokenId}:${muxTokenSecret}`
    );

    const response = await fetch(
      `https://api.mux.com/video/v1/assets/${encodeURIComponent(assetId)}`,
      {
        method: "GET",
        headers: {
          Authorization: `Basic ${credentials}`,
          Accept: "application/json",
        },
      }
    );

    if (!response.ok) {
      console.error(
        "Mux asset duration request failed:",
        response.status,
        await response.text()
      );

      return null;
    }

    const result = await response.json();
    const duration = Number(result?.data?.duration);

    if (!Number.isFinite(duration) || duration <= 0) {
      return null;
    }

    return Math.ceil(duration);
  } catch (error) {
    console.error("Failed to fetch Mux asset duration:", error);
    return null;
  }
}

function jsonResponse(
  body: Record<string, unknown>,
  status = 200
) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
    },
  });
}

Deno.serve(async (request) => {
  const requestId = crypto.randomUUID();

  try {
    if (request.method !== "POST") {
      return jsonResponse(
        { error: "Method not allowed" },
        405
      );
    }

    const webhookSecret = Deno.env.get("MUX_WEBHOOK_SECRET");
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    const muxTokenId = Deno.env.get("MUX_TOKEN_ID");
    const muxTokenSecret = Deno.env.get("MUX_TOKEN_SECRET");

    if (!webhookSecret || !supabaseUrl || !serviceRoleKey) {
      console.error("Missing required environment variables", {
        requestId,
        hasWebhookSecret: Boolean(webhookSecret),
        hasSupabaseUrl: Boolean(supabaseUrl),
        hasServiceRoleKey: Boolean(serviceRoleKey),
      });

      return jsonResponse(
        { error: "Server configuration error" },
        500
      );
    }

    const rawBody = await request.text();

    const signatureHeader =
      request.headers.get("mux-signature") ||
      request.headers.get("Mux-Signature") ||
      "";

    const signatureValid = await validMuxSignature(
      signatureHeader,
      rawBody,
      webhookSecret
    );

    if (!signatureValid) {
      console.error("Invalid Mux webhook signature", {
        requestId,
      });

      return jsonResponse(
        { error: "Invalid signature" },
        401
      );
    }

    let event: any;

    try {
      event = JSON.parse(rawBody);
    } catch {
      return jsonResponse(
        { error: "Invalid JSON" },
        400
      );
    }

    const eventType = event?.type;
    const eventData = event?.data || {};

    console.log("Mux webhook received", {
      requestId,
      eventType,
      eventId: event?.id || null,
    });

    const supabase = createClient(
      supabaseUrl,
      serviceRoleKey,
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
      }
    );

    /*
     * ---------------------------------------------------------
     * 1. MUX ASSET DELETED
     * ---------------------------------------------------------
     */

    if (eventType === "video.asset.deleted") {
      const deletedAssetId =
        typeof eventData?.id === "string"
          ? eventData.id
          : null;

      const deletedPlaybackIds = Array.isArray(
        eventData?.playback_ids
      )
        ? eventData.playback_ids
            .map((item: any) => item?.id)
            .filter(
              (id: unknown): id is string =>
                typeof id === "string" && id.length > 0
            )
        : [];

      console.log("Mux asset deletion received", {
        requestId,
        deletedAssetId,
        playbackIdCount: deletedPlaybackIds.length,
      });

      if (!deletedAssetId && deletedPlaybackIds.length === 0) {
        console.error("Deletion event has no usable IDs", {
          requestId,
        });

        return jsonResponse(
          { error: "Missing asset and playback IDs" },
          400
        );
      }

      let matchingVideos: Array<{ id: string }> = [];

      // First search using the Mux asset ID.
      if (deletedAssetId) {
        const { data, error } = await supabase
          .from("videos")
          .select("id")
          .eq("mux_asset_id", deletedAssetId);

        if (error) {
          console.error(
            "Failed to find deleted asset by asset ID",
            { requestId, error }
          );

          return jsonResponse(
            { error: "Database lookup failed" },
            500
          );
        }

        matchingVideos = data || [];
      }

      // Fallback: search using playback IDs.
      if (
        matchingVideos.length === 0 &&
        deletedPlaybackIds.length > 0
      ) {
        const { data, error } = await supabase
          .from("videos")
          .select("id")
          .in("mux_playback_id", deletedPlaybackIds);

        if (error) {
          console.error(
            "Failed to find deleted asset by playback ID",
            { requestId, error }
          );

          return jsonResponse(
            { error: "Database lookup failed" },
            500
          );
        }

        matchingVideos = data || [];
      }

      console.log("Mux deletion matching result", {
        requestId,
        deletedAssetId,
        matchedVideoCount: matchingVideos.length,
        matchedVideoIds: matchingVideos.map((video) => video.id),
      });

      if (matchingVideos.length === 0) {
        console.error(
          "No STAR video matched deleted Mux asset",
          {
            requestId,
            deletedAssetId,
            deletedPlaybackIds,
          }
        );

        return jsonResponse({
          ok: true,
          correlated: false,
        });
      }

      // Synchronize every matching STAR video.
      for (const video of matchingVideos) {
        const { data, error } = await supabase
          .from("videos")
          .update({
            status: "deleted",
            deleted_at: new Date().toISOString(),
            mux_playback_id: null,
            published_at: null,
            visibility: "private",
          })
          .eq("id", video.id)
          .neq("status", "deleted")
          .select("id");

        if (error) {
          console.error(
            "Failed to mark STAR video as deleted",
            {
              requestId,
              videoId: video.id,
              error,
            }
          );

          return jsonResponse(
            { error: "Failed to update deleted video" },
            500
          );
        }

        console.log("STAR video deletion synchronized", {
          requestId,
          videoId: video.id,
          updated: Boolean(data?.length),
        });
      }

      return jsonResponse({
        ok: true,
        deleted: matchingVideos.length,
      });
    }

    /*
     * ---------------------------------------------------------
     * 2. UPLOAD CREATED
     * ---------------------------------------------------------
     */

    if (eventType === "video.upload.asset_created") {
      const uploadId =
        eventData?.upload_id ||
        eventData?.id ||
        null;

      const assetId = eventData?.asset_id || null;

      if (!uploadId) {
        console.error("asset_created missing upload_id", {
          requestId,
        });

        return jsonResponse({
          ok: true,
          ignored: true,
        });
      }

      const { error } = await supabase
        .from("videos")
        .update({
          mux_asset_id: assetId,
          status: "processing",
        })
        .eq("mux_upload_id", uploadId);

      if (error) {
        console.error(
          "Failed to update video for asset_created",
          { requestId, error }
        );

        return jsonResponse(
          { error: error.message },
          500
        );
      }

      return jsonResponse({ ok: true });
    }

    /*
     * ---------------------------------------------------------
     * 3. UPLOAD ERROR
     * ---------------------------------------------------------
     */

    if (eventType === "video.upload.errored") {
      const uploadId =
        eventData?.upload_id ||
        eventData?.id ||
        null;

      if (uploadId) {
        const { error } = await supabase
          .from("videos")
          .update({
            status: "failed",
          })
          .eq("mux_upload_id", uploadId);

        if (error) {
          console.error(
            "Failed to update upload error",
            { requestId, error }
          );

          return jsonResponse(
            { error: error.message },
            500
          );
        }
      }

      return jsonResponse({ ok: true });
    }

    /*
     * ---------------------------------------------------------
     * Ignore unrelated events
     * ---------------------------------------------------------
     */

    if (
      eventType !== "video.asset.created" &&
      eventType !== "video.asset.errored" &&
      eventType !== "video.asset.ready"
    ) {
      console.log("Ignoring unrelated Mux event", {
        requestId,
        eventType,
      });

      return jsonResponse({
        ok: true,
        ignored: true,
      });
    }

    /*
     * ---------------------------------------------------------
     * 4. FIND STAR VIDEO
     * ---------------------------------------------------------
     */

    const assetId =
      eventData?.id ||
      eventData?.asset_id ||
      null;

    const uploadId = eventData?.upload_id || null;
    const passthrough = eventData?.passthrough || null;

    let videoId =
      typeof passthrough === "string"
        ? passthrough
        : null;

    let video: any = null;

    // First try passthrough as STAR video ID.
    if (videoId) {
      const { data, error } = await supabase
        .from("videos")
        .select(
          "id, thumbnail_url, duration, mux_asset_id, mux_upload_id"
        )
        .eq("id", videoId)
        .maybeSingle();

      if (error) {
        console.error("Passthrough lookup failed", {
          requestId,
          error,
        });
      }

      video = data || null;
    }

    // Try Mux asset ID.
    if (!video && assetId) {
      const { data, error } = await supabase
        .from("videos")
        .select(
          "id, thumbnail_url, duration, mux_asset_id, mux_upload_id"
        )
        .eq("mux_asset_id", assetId)
        .maybeSingle();

      if (error) {
        console.error("Asset ID lookup failed", {
          requestId,
          error,
        });
      }

      video = data || null;

      if (video) {
        videoId = video.id;
      }
    }

    // Try upload ID.
    if (!video && uploadId) {
      const { data, error } = await supabase
        .from("videos")
        .select(
          "id, thumbnail_url, duration, mux_asset_id, mux_upload_id"
        )
        .eq("mux_upload_id", uploadId)
        .maybeSingle();

      if (error) {
        console.error("Upload ID lookup failed", {
          requestId,
          error,
        });
      }

      video = data || null;

      if (video) {
        videoId = video.id;
      }
    }

    if (!videoId || !video) {
      console.error(
        "Could not correlate Mux event to STAR video",
        {
          requestId,
          eventType,
          assetId,
          uploadId,
          passthrough,
        }
      );

      return jsonResponse({
        ok: true,
        correlated: false,
      });
    }

    /*
     * ---------------------------------------------------------
     * 5. ASSET CREATED
     * ---------------------------------------------------------
     */

    if (eventType === "video.asset.created") {
      const { error } = await supabase
        .from("videos")
        .update({
          mux_asset_id: assetId,
          status: "processing",
        })
        .eq("id", videoId);

      if (error) {
        console.error("Failed to update asset.created", {
          requestId,
          error,
        });

        return jsonResponse(
          { error: error.message },
          500
        );
      }

      return jsonResponse({ ok: true });
    }

    /*
     * ---------------------------------------------------------
     * 6. ASSET ERROR
     * ---------------------------------------------------------
     */

    if (eventType === "video.asset.errored") {
      const { error } = await supabase
        .from("videos")
        .update({
          status: "failed",
        })
        .eq("id", videoId);

      if (error) {
        console.error("Failed to update asset.errored", {
          requestId,
          error,
        });

        return jsonResponse(
          { error: error.message },
          500
        );
      }

      return jsonResponse({ ok: true });
    }

    /*
     * ---------------------------------------------------------
     * 7. ASSET READY
     * ---------------------------------------------------------
     */

    if (eventType === "video.asset.ready") {
      const playbackIds = Array.isArray(eventData?.playback_ids)
        ? eventData.playback_ids
        : [];

      const publicPlayback =
        playbackIds.find(
          (item: any) =>
            item?.policy === "public" && item?.id
        ) ||
        playbackIds.find(
          (item: any) => item?.id
        );

      const playbackId = publicPlayback?.id || null;

      if (!playbackId) {
        console.error("Mux asset.ready has no playback ID", {
          requestId,
          assetId,
          videoId,
        });

        return jsonResponse(
          { error: "Missing playback ID" },
          500
        );
      }

      let durationSeconds: number | null = null;

      const eventDuration = Number(eventData?.duration);

      if (
        Number.isFinite(eventDuration) &&
        eventDuration > 0
      ) {
        durationSeconds = Math.ceil(eventDuration);
      }

      if (
        durationSeconds === null &&
        assetId &&
        muxTokenId &&
        muxTokenSecret
      ) {
        durationSeconds = await getMuxAssetDuration(
          assetId,
          muxTokenId,
          muxTokenSecret
        );
      }

      if (
        durationSeconds === null &&
        Number(video.duration) > 0
      ) {
        durationSeconds = Number(video.duration);
      }

      console.log("Resolved video duration", {
        requestId,
        videoId,
        assetId,
        durationSeconds,
      });

      const thumbnailUrl =
        video.thumbnail_url ||
        `https://image.mux.com/${playbackId}/thumbnail.jpg?time=0`;

      const readyUpdate: Record<string, unknown> = {
        mux_asset_id: assetId,
        mux_playback_id: playbackId,
        thumbnail_url: thumbnailUrl,
        status: "ready",
        published_at: new Date().toISOString(),
      };

      if (
        durationSeconds !== null &&
        Number.isFinite(durationSeconds) &&
        durationSeconds > 0
      ) {
        readyUpdate.duration = Math.ceil(durationSeconds);
      }

      const { error } = await supabase
        .from("videos")
        .update(readyUpdate)
        .eq("id", videoId);

      if (error) {
        console.error("Failed to update ready video", {
          requestId,
          error,
          videoId,
        });

        return jsonResponse(
          { error: error.message },
          500
        );
      }

      console.log("Video successfully marked ready", {
        requestId,
        videoId,
        playbackId,
        duration: durationSeconds,
      });

      return jsonResponse({
        ok: true,
        videoId,
        playbackId,
        duration: durationSeconds,
      });
    }

    return jsonResponse({ ok: true });
  } catch (error) {
    console.error("Mux webhook unexpected error", {
      requestId,
      error:
        error instanceof Error
          ? error.message
          : String(error),
    });

    return jsonResponse(
      { error: "Internal server error" },
      500
    );
  }
});
