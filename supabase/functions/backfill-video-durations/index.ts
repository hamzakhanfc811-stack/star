import { createClient } from "https://esm.sh/@supabase/supabase-js@2.117.2";

const BATCH_SIZE = 100;
const MAX_POSTGRES_INTEGER = 2_147_483_647;

const jsonResponse = (
  body: Record<string, unknown>,
  status: number,
) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

const matchesSecret = (provided: string | null, expected: string) => {
  if (!provided) return false;

  let difference = provided.length ^ expected.length;
  const length = Math.max(provided.length, expected.length);

  for (let index = 0; index < length; index += 1) {
    difference |=
      (provided.charCodeAt(index) || 0) ^
      (expected.charCodeAt(index) || 0);
  }

  return difference === 0;
};

Deno.serve(async (request) => {
  if (request.method !== "POST") {
    return jsonResponse({ error: "Method not allowed." }, 405);
  }

  const backfillSecret = Deno.env.get("DURATION_BACKFILL_SECRET");
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const muxTokenId = Deno.env.get("MUX_TOKEN_ID");
  const muxTokenSecret = Deno.env.get("MUX_TOKEN_SECRET");

  if (
    !backfillSecret ||
    !supabaseUrl ||
    !serviceRoleKey ||
    !muxTokenId ||
    !muxTokenSecret
  ) {
    console.error("Video duration backfill is missing server configuration.");
    return jsonResponse({ error: "Video duration backfill is not configured." }, 500);
  }

  if (
    !matchesSecret(
      request.headers.get("x-duration-backfill-secret"),
      backfillSecret,
    )
  ) {
    return jsonResponse({ error: "Unauthorized." }, 401);
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const summary = {
    scanned: 0,
    updated: 0,
    skipped: 0,
    failures: [] as Array<{ videoId: string; reason: string }>,
  };
  let lastId: string | null = null;

  while (true) {
    let candidatesQuery = supabase
      .from("videos")
      .select("id, mux_asset_id")
      .not("mux_asset_id", "is", null)
      .or("duration.is.null,duration.lte.0")
      .order("id", { ascending: true })
      .limit(BATCH_SIZE);

    if (lastId) {
      candidatesQuery = candidatesQuery.gt("id", lastId);
    }

    const { data: candidates, error: candidatesError } =
      await candidatesQuery;

    if (candidatesError) {
      console.error("Unable to load video duration backfill candidates.", {
        code: candidatesError.code ?? null,
      });
      return jsonResponse({
        error: "Unable to load video duration backfill candidates.",
        ...summary,
      }, 500);
    }

    if (!candidates || candidates.length === 0) {
      break;
    }

    summary.scanned += candidates.length;
    lastId = candidates[candidates.length - 1].id;

    for (const candidate of candidates) {
      const assetId = candidate.mux_asset_id;
      if (
        typeof candidate.id !== "string" ||
        typeof assetId !== "string" ||
        !assetId
      ) {
        summary.skipped += 1;
        continue;
      }

      let assetResponse: Response;
      try {
        assetResponse = await fetch(
          `https://api.mux.com/video/v1/assets/${encodeURIComponent(assetId)}`,
          {
            headers: {
              Authorization: `Basic ${btoa(`${muxTokenId}:${muxTokenSecret}`)}`,
            },
          },
        );
      } catch {
        summary.failures.push({
          videoId: candidate.id,
          reason: "Mux asset request failed.",
        });
        continue;
      }

      if (!assetResponse.ok) {
        summary.failures.push({
          videoId: candidate.id,
          reason: `Mux asset API returned HTTP ${assetResponse.status}.`,
        });
        continue;
      }

      let assetResult: unknown;
      try {
        assetResult = await assetResponse.json();
      } catch {
        summary.failures.push({
          videoId: candidate.id,
          reason: "Mux asset API returned invalid JSON.",
        });
        continue;
      }

      const assetData =
        isRecord(assetResult) && isRecord(assetResult.data)
          ? assetResult.data
          : null;
      const duration = Number(assetData?.duration);
      const durationSeconds = Math.ceil(duration);

      if (
        !Number.isFinite(duration) ||
        duration <= 0 ||
        !Number.isSafeInteger(durationSeconds) ||
        durationSeconds > MAX_POSTGRES_INTEGER
      ) {
        summary.failures.push({
          videoId: candidate.id,
          reason: "Mux asset did not provide a valid positive duration.",
        });
        continue;
      }

      const { data: updatedVideo, error: updateError } = await supabase
        .from("videos")
        .update({ duration: durationSeconds })
        .eq("id", candidate.id)
        .eq("mux_asset_id", assetId)
        .or("duration.is.null,duration.lte.0")
        .select("id")
        .maybeSingle();

      if (updateError) {
        summary.failures.push({
          videoId: candidate.id,
          reason: "Database update failed.",
        });
        console.error("Unable to update video duration during backfill.", {
          videoId: candidate.id,
          code: updateError.code ?? null,
        });
        continue;
      }

      if (updatedVideo) {
        summary.updated += 1;
      } else {
        summary.skipped += 1;
      }
    }
  }

  return jsonResponse({
    ...summary,
    success: summary.failures.length === 0,
  }, summary.failures.length === 0 ? 200 : 207);
});
