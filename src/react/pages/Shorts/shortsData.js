import { supabase } from "../../../supabase.js";

function throwOnError({ data, error }) {
  if (error) {
    throw error;
  }

  return data;
}

export async function getShortUser() {
  const { data, error } = await supabase.auth.getSession();

  if (error) {
    throw error;
  }

  return data.session?.user || null;
}

export async function getShortChannels(channelIds = []) {
  const ids = [...new Set(channelIds.filter(Boolean))];

  if (!ids.length) {
    return {};
  }

  const channels = throwOnError(
    await supabase
      .from("channels")
      .select("id, name, handle, avatar_url, owner_user_id, subscriber_count")
      .in("id", ids)
  );

  return Object.fromEntries(
    channels.map((channel) => [channel.id, channel])
  );
}

export async function getShortViewerState(videoId, channelId, userId) {
  if (!userId) {
    return { liked: false, subscribed: false };
  }

  const requests = [
    supabase
      .from("video_likes")
      .select("reaction")
      .eq("video_id", videoId)
      .eq("user_id", userId)
      .maybeSingle(),
    channelId
      ? supabase
          .from("subscriptions")
          .select("id")
          .eq("channel_id", channelId)
          .eq("subscriber_user_id", userId)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ];

  const [reaction, subscription] = await Promise.all(requests);

  return {
    reaction: throwOnError(reaction)?.reaction || null,
    liked: throwOnError(reaction)?.reaction === "like",
    subscribed: Boolean(throwOnError(subscription)),
  };
}

export async function setShortReaction(videoId, userId, reaction) {
  if (reaction !== null && !["like", "dislike"].includes(reaction)) {
    throw new Error("This video reaction is not supported.");
  }

  const query = supabase.from("video_likes");
  throwOnError(
    reaction
      ? await query.upsert(
          {
            video_id: videoId,
            user_id: userId,
            reaction,
          },
          { onConflict: "video_id,user_id" }
        )
      : await query
          .delete()
          .eq("video_id", videoId)
          .eq("user_id", userId)
  );
}

export async function setShortLike(videoId, userId, liked) {
  if (liked) {
    throwOnError(
      await supabase
        .from("video_likes")
        .upsert(
          {
            video_id: videoId,
            user_id: userId,
            reaction: "like",
          },
          { onConflict: "video_id,user_id" }
        )
    );
    return;
  }

  throwOnError(
    await supabase
      .from("video_likes")
      .delete()
      .eq("video_id", videoId)
      .eq("user_id", userId)
      .eq("reaction", "like")
  );
}

export async function setShortSubscription(channelId, userId, subscribed) {
  if (subscribed) {
    throwOnError(
      await supabase
        .from("subscriptions")
        .upsert(
          {
            channel_id: channelId,
            subscriber_user_id: userId,
          },
          { onConflict: "subscriber_user_id,channel_id" }
        )
    );
    return;
  }

  throwOnError(
    await supabase
      .from("subscriptions")
      .delete()
      .eq("channel_id", channelId)
      .eq("subscriber_user_id", userId)
  );
}

export async function getShortComments(videoId) {
  const user = await getShortUser();
  const comments = throwOnError(
    await supabase
      .from("comments")
      .select("id, video_id, user_id, parent_comment_id, body, created_at")
      .eq("video_id", videoId)
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .limit(100)
  ) || [];

  if (!comments.length) {
    return { comments: [], userId: user?.id || null };
  }

  const userIds = [...new Set(comments.map((comment) => comment.user_id))];
  const [profiles, reactions] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, username, full_name, avatar_url")
      .in("id", userIds),
    user
      ? supabase
          .from("comment_reactions")
          .select("comment_id, reaction")
          .eq("user_id", user.id)
          .in("comment_id", comments.map((comment) => comment.id))
      : Promise.resolve({ data: [], error: null }),
  ]);
  const profileRows = throwOnError(profiles) || [];
  const reactionRows = throwOnError(reactions) || [];
  const profileById = new Map(
    profileRows.map((profile) => [profile.id, profile])
  );
  const reactionByCommentId = new Map(
    reactionRows.map((reaction) => [reaction.comment_id, reaction.reaction])
  );

  return {
    comments: comments.map((comment) => ({
      ...comment,
      profile: profileById.get(comment.user_id) || null,
      reaction: reactionByCommentId.get(comment.id) || null,
    })),
    userId: user?.id || null,
  };
}

export async function createShortComment(videoId, userId, body, parentCommentId = null) {
  throwOnError(
    await supabase
      .from("comments")
      .insert({
        video_id: videoId,
        user_id: userId,
        body,
        parent_comment_id: parentCommentId,
      })
  );
}

export async function updateShortComment(commentId, userId, body) {
  const updated = throwOnError(
    await supabase
      .from("comments")
      .update({ body })
      .eq("id", commentId)
      .eq("user_id", userId)
      .select("id")
      .maybeSingle()
  );

  if (!updated) {
    throw new Error("The comment could not be updated.");
  }
}

export async function deleteShortComment(commentId, userId) {
  throwOnError(
    await supabase
      .from("comments")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", commentId)
      .eq("user_id", userId)
  );
}

export async function setShortCommentReaction(commentId, userId, reaction) {
  const existing = throwOnError(
    await supabase
      .from("comment_reactions")
      .select("reaction")
      .eq("comment_id", commentId)
      .eq("user_id", userId)
      .maybeSingle()
  );

  if (existing?.reaction === reaction) {
    throwOnError(
      await supabase
        .from("comment_reactions")
        .delete()
        .eq("comment_id", commentId)
        .eq("user_id", userId)
    );
    return;
  }

  throwOnError(
    await supabase
      .from("comment_reactions")
      .upsert(
        {
          comment_id: commentId,
          user_id: userId,
          reaction,
        },
        { onConflict: "comment_id,user_id" }
      )
  );
}

export async function getShortPlaylists(videoId) {
  const user = await getShortUser();

  if (!user) {
    return { playlists: [], userId: null };
  }

  const playlists = throwOnError(
    await supabase
      .from("playlists")
      .select("id, name, description, visibility")
      .eq("owner_user_id", user.id)
      .order("created_at", { ascending: false })
  ) || [];

  if (!playlists.length) {
    return { playlists: [], userId: user.id };
  }

  const savedRows = throwOnError(
    await supabase
      .from("playlist_videos")
      .select("playlist_id")
      .eq("video_id", videoId)
      .in("playlist_id", playlists.map((playlist) => playlist.id))
  ) || [];
  const savedIds = new Set(savedRows.map((row) => row.playlist_id));

  return {
    playlists: playlists.map((playlist) => ({
      ...playlist,
      saved: savedIds.has(playlist.id),
    })),
    userId: user.id,
  };
}

export async function setShortPlaylistSaved(playlistId, videoId, saved) {
  if (saved) {
    throwOnError(
      await supabase
        .from("playlist_videos")
        .upsert(
          { playlist_id: playlistId, video_id: videoId },
          { onConflict: "playlist_id,video_id" }
        )
    );
    return;
  }

  throwOnError(
    await supabase
      .from("playlist_videos")
      .delete()
      .eq("playlist_id", playlistId)
      .eq("video_id", videoId)
  );
}
