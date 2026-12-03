
import { useCallback, useEffect, useRef, useState } from "react";
import "./Watch.css";
import VideoPlayer from "../../components/VideoPlayer/VideoPlayer.jsx";
import { requireAuthentication } from "../../../lib/auth.js";
import { supabase } from "../../../supabase.js";

import {
  fetchVideoReactionForCurrentUser,
  setVideoReactionForCurrentUser,
  fetchPublicVideos,
  fetchChannelSubscriptionStatus,
  subscribeToChannel,
  unsubscribeFromChannel,
} from "../../../lib/starData.js";

function Icon({ name, size = 19 }) {
  const paths = {
    like: "M7 10v10H4a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2h3Zm0 10h9.2a2 2 0 0 0 1.9-1.4l2-6A2 2 0 0 0 18.2 10H14l.8-4.2A2.3 2.3 0 0 0 12.5 3L7 10v10Z",
    dislike: "M7 14V4H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h3Zm0-10h9.2a2 2 0 0 1 1.9 1.4l2 6A2 2 0 0 1 18.2 14H14l.8 4.2a2.3 2.3 0 0 1-2.3 2.8L7 14V4Z",
    share: "M12 16V4m0 0L7 9m5-5 5 5M5 12v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6",
    comment: "M20 11.5a7.5 7.5 0 0 1-8 7.5 8.7 8.7 0 0 1-3.5-.7L4 20l1.5-3.7A7.4 7.4 0 0 1 4 11.5 7.5 7.5 0 0 1 12 4a7.5 7.5 0 0 1 8 7.5Z",
    check: "m7 12 3 3 7-7",
    close: "M18 6 6 18M6 6l12 12",
    more: "M12 5v.01M12 12v.01M12 19v.01",
    play: "m8 5 11 7-11 7V5Z",
  };

  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name] || paths.play} />
    </svg>
  );
}

function Avatar({ src, name = "Creator", className = "" }) {
  return (
    <div className={`star-watch-avatar ${className}`}>
      {src ? (
        <img src={src} alt={name} />
      ) : (
        name?.charAt(0).toUpperCase() || "S"
      )}
    </div>
  );
}

function formatCount(value) {
  const number = Number(value || 0);
  if (!Number.isFinite(number)) return "0";

  return new Intl.NumberFormat("en", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(number);
}

function formatTimeAgo(value) {
  if (!value) return "Just now";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Just now";

  const seconds = Math.max(
    0,
    Math.floor((Date.now() - date.getTime()) / 1000)
  );

  if (seconds < 60) return "Just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)} minutes ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)} hours ago`;
  if (seconds < 604800) return `${Math.floor(seconds / 86400)} days ago`;

  return date.toLocaleDateString();
}

function formatDuration(value) {
  if (!value) return "";

  if (typeof value === "string" && value.includes(":")) {
    return value;
  }

  const seconds = Math.max(0, Number(value) || 0);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainingSeconds = Math.floor(seconds % 60);

  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, "0")}:${String(
      remainingSeconds
    ).padStart(2, "0")}`;
  }

  return `${minutes}:${String(remainingSeconds).padStart(2, "0")}`;
}

function getVideoChannelId(video) {
  return (
    video?.channel_id ||
    video?.channels?.id ||
    (typeof video?.channel === "object" ? video.channel?.id : null) ||
    null
  );
}

function normalizeComment(row, profile, reaction, totals, currentUserId) {
  return {
    id: row.id,
    userId: row.user_id,
    parentId: row.parent_comment_id,
    text: row.body,
    name: profile?.full_name || profile?.username || "STAR User",
    avatar: profile?.avatar_url || "",
    time: formatTimeAgo(row.created_at),
    createdAt: row.created_at,
    isOwner: Boolean(currentUserId && row.user_id === currentUserId),
    liked: reaction?.reaction === "like",
    disliked: reaction?.reaction === "dislike",
    likes: totals?.likes || 0,
    dislikes: totals?.dislikes || 0,
    replies: [],
  };
}

function Watch({ video, onBack, source = "direct" }) {
  const commentInputRef = useRef(null);
  const descriptionCloseRef = useRef(null);

  const [liked, setLiked] = useState(false);
  const [disliked, setDisliked] = useState(false);
  const [likeCount, setLikeCount] = useState(0);
  const [dislikeCount, setDislikeCount] = useState(0);
  const [reactionBusy, setReactionBusy] = useState(false);
  const [reactionError, setReactionError] = useState("");

  const [subscribed, setSubscribed] = useState(false);
  const [subscribeBusy, setSubscribeBusy] = useState(false);
  const [subscriberCount, setSubscriberCount] = useState(null);
  const [channelInfo, setChannelInfo] = useState(null);

  const [showDescription, setShowDescription] = useState(false);

  const [commentText, setCommentText] = useState("");
  const [comments, setComments] = useState([]);
  const [commentTotal, setCommentTotal] = useState(0);
  const [commentsLoading, setCommentsLoading] = useState(true);
  const [commentError, setCommentError] = useState("");
  const [commentBusy, setCommentBusy] = useState(false);
  const [commentReactionBusy, setCommentReactionBusy] = useState(null);

  const [replyingTo, setReplyingTo] = useState(null);
  const [replyText, setReplyText] = useState("");
  const [replyBusy, setReplyBusy] = useState(false);

  const [editingId, setEditingId] = useState(null);
  const [editingText, setEditingText] = useState("");
  const [openMenuId, setOpenMenuId] = useState(null);
  const [commentSort, setCommentSort] = useState("newest");

  const [relatedVideos, setRelatedVideos] = useState([]);
  const [relatedLoading, setRelatedLoading] = useState(true);

  const [currentUserId, setCurrentUserId] = useState(null);

  const channelId = getVideoChannelId(video);

  const title = video?.title || "Untitled video";
  const channel =
    video?.channelName ||
    (typeof video?.channel === "string" ? video.channel : "") ||
    channelInfo?.name ||
    "STAR Creator";

  const views = video?.views || `${formatCount(video?.view_count)} views`;
  const timeAgo =
    video?.timeAgo || video?.time || formatTimeAgo(video?.published_at);
  const description = video?.description || "No description available.";

  const thumbnail =
    video?.thumbnail ||
    video?.thumbnailUrl ||
    video?.thumbnail_url ||
    "";

  const avatar =
    video?.channelAvatar ||
    video?.avatar ||
    channelInfo?.avatar ||
    channelInfo?.avatar_url ||
    "";

  const playbackId =
    typeof video?.mux_playback_id === "string" &&
    /^[A-Za-z0-9_-]+$/.test(video.mux_playback_id)
      ? video.mux_playback_id
      : "";

  useEffect(() => {
    let active = true;

    const loadUser = async () => {
      try {
        const {
          data: { user },
          error,
        } = await supabase.auth.getUser();

        if (error) throw error;
        if (active) setCurrentUserId(user?.id || null);
      } catch (error) {
        console.error("STAR user lookup failed:", error);
        if (active) setCurrentUserId(null);
      }
    };

    loadUser();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) setCurrentUserId(session?.user?.id || null);
    });

    return () => {
      active = false;
      subscription?.unsubscribe();
    };
  }, []);

  const loadComments = useCallback(async () => {
    if (!video?.id) return;

    setCommentsLoading(true);
    setCommentError("");

    try {
      const { data: rows, error } = await supabase
        .from("comments")
        .select(
          "id, video_id, user_id, parent_comment_id, body, created_at, updated_at"
        )
        .eq("video_id", video.id)
        .is("deleted_at", null)
        .order("created_at", { ascending: false });

      if (error) throw error;

      const commentRows = rows || [];
      setCommentTotal(commentRows.length);

      if (!commentRows.length) {
        setComments([]);
        return;
      }

      const userIds = [
        ...new Set(commentRows.map((row) => row.user_id).filter(Boolean)),
      ];
      const commentIds = commentRows.map((row) => row.id);

      const [profileResult, reactionResult] = await Promise.all([
        supabase
          .from("profiles")
          .select("id, username, full_name, avatar_url")
          .in("id", userIds),
        supabase
          .from("comment_reactions")
          .select("comment_id, user_id, reaction")
          .in("comment_id", commentIds),
      ]);

      if (profileResult.error) throw profileResult.error;
      if (reactionResult.error) throw reactionResult.error;

      const profileMap = new Map(
        (profileResult.data || []).map((profile) => [profile.id, profile])
      );

      const totalsMap = new Map();
      const userReactionMap = new Map();

      (reactionResult.data || []).forEach((reaction) => {
        const totals = totalsMap.get(reaction.comment_id) || {
          likes: 0,
          dislikes: 0,
        };

        if (reaction.reaction === "like") totals.likes += 1;
        if (reaction.reaction === "dislike") totals.dislikes += 1;

        totalsMap.set(reaction.comment_id, totals);

        if (reaction.user_id === currentUserId) {
          userReactionMap.set(reaction.comment_id, reaction);
        }
      });

      const normalized = commentRows.map((row) =>
        normalizeComment(
          row,
          profileMap.get(row.user_id),
          userReactionMap.get(row.id),
          totalsMap.get(row.id),
          currentUserId
        )
      );

      const commentMap = new Map(
        normalized.map((comment) => [comment.id, comment])
      );
      const roots = [];

      normalized.forEach((comment) => {
        if (comment.parentId && commentMap.has(comment.parentId)) {
          commentMap.get(comment.parentId).replies.push(comment);
        } else if (!comment.parentId) {
          roots.push(comment);
        }
      });

      roots.forEach((comment) => {
        comment.replies.sort(
          (a, b) => new Date(a.createdAt) - new Date(b.createdAt)
        );
      });

      setComments(roots);
    } catch (error) {
      console.error("STAR comments load failed:", error);
      setCommentError(error?.message || "Comments could not be loaded.");
    } finally {
      setCommentsLoading(false);
    }
  }, [video?.id, currentUserId]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });

    setLiked(false);
    setDisliked(false);
    setLikeCount(Number(video?.like_count || 0));
    setDislikeCount(Number(video?.dislike_count || 0));
    setReactionError("");

    setSubscribed(false);
    setSubscriberCount(null);
    setChannelInfo(null);

    setComments([]);
    setCommentTotal(0);
    setCommentText("");
    setCommentError("");
    setReplyingTo(null);
    setReplyText("");
    setEditingId(null);
    setEditingText("");
    setOpenMenuId(null);

    setRelatedVideos([]);
    setRelatedLoading(true);
    setShowDescription(false);
  }, [video?.id]);

  useEffect(() => {
    let active = true;

    const loadReaction = async () => {
      if (!video?.id) return;

      try {
        const reaction = await fetchVideoReactionForCurrentUser(video.id);
        if (!active) return;

        setLiked(reaction === "like");
        setDisliked(reaction === "dislike");
      } catch (error) {
        console.error("STAR video reaction lookup failed:", error);
        if (active) setReactionError("Your reaction could not be loaded.");
      }
    };

    loadReaction();
    return () => {
      active = false;
    };
  }, [video?.id, currentUserId]);

  useEffect(() => {
    let active = true;

    const loadChannel = async () => {
      if (!channelId) return;

      try {
        const { data: info, error } = await supabase
          .from("channels")
          .select("id, owner_user_id, name, avatar_url, subscriber_count")
          .eq("id", channelId)
          .maybeSingle();

        if (error) throw error;
        if (!active) return;

        setChannelInfo(info || null);
        setSubscriberCount(info ? Number(info.subscriber_count || 0) : null);

        if (info) {
          const status = await fetchChannelSubscriptionStatus(
            channelId,
            info.owner_user_id
          );

          if (active) setSubscribed(Boolean(status?.isSubscribed));
        }
      } catch (error) {
        console.error("STAR channel lookup failed:", error);
      }
    };

    loadChannel();
    return () => {
      active = false;
    };
  }, [channelId, video?.id, currentUserId]);

  useEffect(() => {
    let active = true;

    const loadRelatedVideos = async () => {
      if (!video?.id) return;

      setRelatedLoading(true);

      try {
        const result = await fetchPublicVideos({
          limit: 30,
          excludeShorts: true,
        });

        if (!active) return;

        const uniqueVideos = (result || [])
          .filter(
            (item, index, items) =>
              item &&
              item.id !== video.id &&
              items.findIndex((other) => other?.id === item.id) === index
          )
          .slice(0, 12);

        setRelatedVideos(uniqueVideos);
      } catch (error) {
        console.error("STAR related videos load failed:", error);
        if (active) setRelatedVideos([]);
      } finally {
        if (active) setRelatedLoading(false);
      }
    };

    loadRelatedVideos();
    return () => {
      active = false;
    };
  }, [video?.id]);

  useEffect(() => {
    loadComments();
  }, [loadComments]);

  useEffect(() => {
    if (!showDescription) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event) => {
      if (event.key === "Escape") setShowDescription(false);
    };

    document.addEventListener("keydown", handleKeyDown);
    descriptionCloseRef.current?.focus();

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [showDescription]);

  useEffect(() => {
    const closeMenu = () => setOpenMenuId(null);
    document.addEventListener("click", closeMenu);
    return () => document.removeEventListener("click", closeMenu);
  }, []);

  const refreshVideoCounts = async () => {
    const { data, error } = await supabase
      .from("videos")
      .select("like_count, dislike_count")
      .eq("id", video.id)
      .maybeSingle();

    if (error) throw error;

    if (data) {
      setLikeCount(Number(data.like_count || 0));
      setDislikeCount(Number(data.dislike_count || 0));
    }
  };

  const handleVideoReaction = async (requestedReaction) => {
    if (reactionBusy) return;

    setReactionBusy(true);
    setReactionError("");

    try {
      if (!(await requireAuthentication())) return;

      const previousReaction = liked
        ? "like"
        : disliked
          ? "dislike"
          : null;

      const nextReaction =
        previousReaction === requestedReaction ? null : requestedReaction;

      await setVideoReactionForCurrentUser(video.id, nextReaction);

      setLiked(nextReaction === "like");
      setDisliked(nextReaction === "dislike");

      await refreshVideoCounts();
    } catch (error) {
      console.error("STAR video reaction update failed:", error);
      setReactionError(error?.message || "Your reaction could not be saved.");
    } finally {
      setReactionBusy(false);
    }
  };

  const handleSubscribe = async () => {
    if (!channelId || subscribeBusy) return;

    setSubscribeBusy(true);

    try {
      if (!(await requireAuthentication())) return;

      if (subscribed) {
        await unsubscribeFromChannel(channelId);
      } else {
        await subscribeToChannel(channelId);
      }

      const status = await fetchChannelSubscriptionStatus(
        channelId,
        channelInfo?.owner_user_id
      );

      setSubscribed(Boolean(status?.isSubscribed));

      const { data, error } = await supabase
        .from("channels")
        .select("subscriber_count")
        .eq("id", channelId)
        .maybeSingle();

      if (error) throw error;
      if (data) setSubscriberCount(Number(data.subscriber_count || 0));
    } catch (error) {
      console.error("STAR subscription update failed:", error);
      window.alert(error?.message || "Subscription could not be updated.");
    } finally {
      setSubscribeBusy(false);
    }
  };

  const handleShare = async () => {
    const shareUrl = new URL(window.location.href);
    shareUrl.searchParams.set("video", video.id);
    const url = shareUrl.toString();

    try {
      if (navigator.share) {
        await navigator.share({
          title,
          text: `Watch "${title}" on STAR`,
          url,
        });
      } else {
        await navigator.clipboard.writeText(url);
        window.alert("Video link copied.");
      }
    } catch (error) {
      if (error?.name === "AbortError") return;

      try {
        await navigator.clipboard.writeText(url);
        window.alert("Video link copied.");
      } catch {
        window.prompt("Copy this video link:", url);
      }
    }
  };

  const focusComment = async () => {
    if (!(await requireAuthentication())) return;

    commentInputRef.current?.focus();
    commentInputRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "center",
    });
  };

  const handleCommentSubmit = async (event) => {
    event.preventDefault();

    const text = commentText.trim();
    if (!text || commentBusy) return;
    if (!(await requireAuthentication())) return;

    setCommentBusy(true);
    setCommentError("");

    try {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError) throw userError;
      if (!user) throw new Error("Please sign in to comment.");

      const { error } = await supabase.from("comments").insert({
        video_id: video.id,
        user_id: user.id,
        parent_comment_id: null,
        body: text,
      });

      if (error) throw error;

      setCommentText("");
      await loadComments();
    } catch (error) {
      console.error("STAR comment submit failed:", error);
      setCommentError(error?.message || "Your comment could not be posted.");
    } finally {
      setCommentBusy(false);
    }
  };

  const handleReply = async (event, commentId) => {
    event.preventDefault();

    const text = replyText.trim();
    if (!text || replyBusy) return;
    if (!(await requireAuthentication())) return;

    setReplyBusy(true);
    setCommentError("");

    try {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError) throw userError;
      if (!user) throw new Error("Please sign in to reply.");

      const { error } = await supabase.from("comments").insert({
        video_id: video.id,
        user_id: user.id,
        parent_comment_id: commentId,
        body: text,
      });

      if (error) throw error;

      setReplyText("");
      setReplyingTo(null);
      await loadComments();
    } catch (error) {
      console.error("STAR reply submit failed:", error);
      setCommentError(error?.message || "Your reply could not be posted.");
    } finally {
      setReplyBusy(false);
    }
  };

  const handleEdit = async (event, commentId) => {
    event.preventDefault();

    const text = editingText.trim();
    if (!text) return;
    if (!(await requireAuthentication())) return;

    try {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError) throw userError;
      if (!user) throw new Error("Please sign in again.");

      const { error } = await supabase
        .from("comments")
        .update({
          body: text,
          updated_at: new Date().toISOString(),
        })
        .eq("id", commentId)
        .eq("user_id", user.id);

      if (error) throw error;

      setEditingId(null);
      setEditingText("");
      await loadComments();
    } catch (error) {
      console.error("STAR comment edit failed:", error);
      setCommentError(error?.message || "Comment could not be edited.");
    }
  };

  const handleDelete = async (commentId) => {
    if (!(await requireAuthentication())) return;
    if (!window.confirm("Delete this comment?")) return;

    try {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError) throw userError;
      if (!user) throw new Error("Please sign in again.");

      const { error } = await supabase
        .from("comments")
        .update({ deleted_at: new Date().toISOString() })
        .eq("id", commentId)
        .eq("user_id", user.id);

      if (error) throw error;

      setOpenMenuId(null);
      await loadComments();
    } catch (error) {
      console.error("STAR comment delete failed:", error);
      setCommentError(error?.message || "Comment could not be deleted.");
    }
  };

  const handleCommentReaction = async (comment, requestedReaction) => {
    if (commentReactionBusy) return;
    if (!(await requireAuthentication())) return;

    setCommentReactionBusy(comment.id);
    setCommentError("");

    try {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError) throw userError;
      if (!user) throw new Error("Please sign in again.");

      const currentReaction = comment.liked
        ? "like"
        : comment.disliked
          ? "dislike"
          : null;

      const nextReaction =
        currentReaction === requestedReaction ? null : requestedReaction;

      if (nextReaction) {
        const { error } = await supabase
          .from("comment_reactions")
          .upsert(
            {
              comment_id: comment.id,
              user_id: user.id,
              reaction: nextReaction,
            },
            { onConflict: "comment_id,user_id" }
          );

        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("comment_reactions")
          .delete()
          .eq("comment_id", comment.id)
          .eq("user_id", user.id);

        if (error) throw error;
      }

      await loadComments();
    } catch (error) {
      console.error("STAR comment reaction failed:", error);
      setCommentError(
        error?.message || "Comment reaction could not be saved."
      );
    } finally {
      setCommentReactionBusy(null);
    }
  };

  if (!video) {
    return (
      <section className="star-watch-empty">
        <div>
          <h2>No video selected</h2>
          <button
            className="star-watch-primary-button"
            onClick={onBack}
            type="button"
          >
            Back to Home
          </button>
        </div>
      </section>
    );
  }

  const sortedComments = [...comments].sort((a, b) => {
    if (commentSort === "top") return b.likes - a.likes;
    return new Date(b.createdAt) - new Date(a.createdAt);
  });

  const openRelatedVideo = (item) => {
    window.dispatchEvent(
      new CustomEvent("star:open-video", {
        detail: {
          video: item,
          source: "related",
        },
      })
    );
  };

  const renderComment = (comment, isReply = false) => (
    <article
      className={`star-watch-comment ${isReply ? "star-watch-reply" : ""}`}
      key={comment.id}
    >
      <Avatar
        src={comment.avatar}
        name={comment.name}
        className={isReply ? "star-watch-reply-avatar" : ""}
      />

      <div className="star-watch-comment-content">
        <div className="star-watch-comment-header">
          <div className="star-watch-comment-name">
            {comment.name}
            <span>{comment.time}</span>
          </div>

          {comment.isOwner && (
            <div
              className="star-watch-comment-menu-wrap"
              onClick={(event) => event.stopPropagation()}
            >
              <button
                type="button"
                className="star-watch-comment-menu-button"
                onClick={() =>
                  setOpenMenuId(
                    openMenuId === comment.id ? null : comment.id
                  )
                }
                aria-label="Comment options"
                aria-expanded={openMenuId === comment.id}
              >
                <Icon name="more" />
              </button>

              {openMenuId === comment.id && (
                <div className="star-watch-comment-menu">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(comment.id);
                      setEditingText(comment.text);
                      setOpenMenuId(null);
                    }}
                  >
                    Edit comment
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDelete(comment.id)}
                  >
                    Delete comment
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {editingId === comment.id ? (
          <form
            className="star-watch-comment-edit-form"
            onSubmit={(event) => handleEdit(event, comment.id)}
          >
            <input
              value={editingText}
              onChange={(event) => setEditingText(event.target.value)}
              maxLength={500}
              autoFocus
            />

            <div>
              <button
                type="button"
                onClick={() => {
                  setEditingId(null);
                  setEditingText("");
                }}
              >
                Cancel
              </button>
              <button type="submit" disabled={!editingText.trim()}>
                Save changes
              </button>
            </div>
          </form>
        ) : (
          <p>{comment.text}</p>
        )}

        <div className="star-watch-comment-actions">
          <button
            type="button"
            className={`star-watch-comment-reaction ${
              comment.liked ? "is-active" : ""
            }`}
            onClick={() => handleCommentReaction(comment, "like")}
            aria-pressed={Boolean(comment.liked)}
            aria-label="Like comment"
            disabled={commentReactionBusy === comment.id}
          >
            <Icon name="like" size={15} />
            <span>{formatCount(comment.likes)}</span>
          </button>

          <button
            type="button"
            className={`star-watch-comment-reaction ${
              comment.disliked ? "is-active is-dislike" : ""
            }`}
            onClick={() => handleCommentReaction(comment, "dislike")}
            aria-pressed={Boolean(comment.disliked)}
            aria-label="Dislike comment"
            disabled={commentReactionBusy === comment.id}
          >
            <Icon name="dislike" size={15} />
            {comment.dislikes > 0 && (
              <span>{formatCount(comment.dislikes)}</span>
            )}
          </button>

          {!isReply && (
            <button
              type="button"
              className="star-watch-reply-action"
              onClick={async () => {
                if (!(await requireAuthentication())) return;
                setReplyingTo(comment.id);
                setReplyText("");
              }}
            >
              Reply
            </button>
          )}
        </div>

        {!isReply && replyingTo === comment.id && (
          <form
            className="star-watch-reply-form"
            onSubmit={(event) => handleReply(event, comment.id)}
          >
            <input
              value={replyText}
              onChange={(event) => setReplyText(event.target.value)}
              placeholder="Write a thoughtful reply..."
              maxLength={500}
              autoFocus
            />
            <button type="button" onClick={() => setReplyingTo(null)}>
              Cancel
            </button>
            <button type="submit" disabled={!replyText.trim() || replyBusy}>
              {replyBusy ? "Sending..." : "Reply"}
            </button>
          </form>
        )}

        {!isReply && comment.replies?.length > 0 && (
          <div className="star-watch-replies">
            {comment.replies.map((reply) => renderComment(reply, true))}
          </div>
        )}
      </div>
    </article>
  );

  return (
    <section className="star-watch-page">
      <div className="star-watch-container">
        <div className="star-watch-layout">
          <main className="star-watch-main">
            <div className="star-watch-player">
              <VideoPlayer
                key={video.id || playbackId}
                videoId={video.id}
                source={source}
                playbackId={playbackId}
                thumbnail={thumbnail}
                title={title}
                historyVideo={{
                  ...video,
                  isShort: Boolean(
                    video.isShort ||
                      video.is_short ||
                      video.type === "short" ||
                      video.type === "shorts"
                  ),
                }}
                autoPlay
                muted
              />
            </div>

            <header className="star-watch-title-section">
              <h1>{title}</h1>
              <div className="star-watch-meta">
                <span>{views}</span>
                <span className="star-watch-meta-dot">•</span>
                <span>{timeAgo}</span>
              </div>
            </header>

            <section className="star-watch-channel-row">
              <div className="star-watch-channel">
                <Avatar src={avatar} name={channel} />

                <div className="star-watch-channel-info">
                  <div className="star-watch-channel-name">
                    <span>{channel}</span>
                    {video.verified && (
                      <span className="star-watch-verified">
                        <Icon name="check" size={13} />
                      </span>
                    )}
                  </div>
                  <span className="star-watch-subscriber-count">
                    {subscriberCount !== null
                      ? `${formatCount(subscriberCount)} subscribers`
                      : "Subscriber count unavailable"}
                  </span>
                </div>

                <button
                  className={`star-watch-subscribe ${
                    subscribed ? "is-subscribed" : ""
                  }`}
                  onClick={handleSubscribe}
                  type="button"
                  disabled={!channelId || subscribeBusy}
                >
                  {subscribeBusy
                    ? "Please wait..."
                    : subscribed
                      ? "Subscribed"
                      : "Subscribe"}
                </button>
              </div>

              <div className="star-watch-actions">
                <div className="star-watch-like-group">
                  <button
                    className={`star-watch-video-reaction ${
                      liked ? "is-active" : ""
                    }`}
                    onClick={() => handleVideoReaction("like")}
                    type="button"
                    disabled={reactionBusy}
                    aria-pressed={liked}
                    aria-label="Like video"
                  >
                    <Icon name="like" />
                    <span>Like</span>
                    <span>{formatCount(likeCount)}</span>
                  </button>

                  <button
                    className={`star-watch-video-reaction ${
                      disliked ? "is-active is-dislike" : ""
                    }`}
                    onClick={() => handleVideoReaction("dislike")}
                    type="button"
                    disabled={reactionBusy}
                    aria-pressed={disliked}
                    aria-label="Dislike video"
                  >
                    <Icon name="dislike" />
                    <span>Dislike</span>
                    <span>{formatCount(dislikeCount)}</span>
                  </button>
                </div>

                <button
                  className="star-watch-action-button"
                  onClick={focusComment}
                  type="button"
                >
                  <Icon name="comment" />
                  <span>Comment</span>
                </button>

                <button
                  className="star-watch-action-button"
                  onClick={handleShare}
                  type="button"
                >
                  <Icon name="share" />
                  <span>Share</span>
                </button>
              </div>

              {reactionError && (
                <p className="star-watch-reaction-error" role="alert">
                  {reactionError}
                </p>
              )}
            </section>

            <button
              type="button"
              className="star-watch-description-card"
              onClick={() => setShowDescription(true)}
              aria-haspopup="dialog"
            >
              <span className="star-watch-description-heading">
                <strong>{views}</strong>
                <span>{timeAgo}</span>
              </span>
              <span className="star-watch-description-preview">
                {description}
              </span>
              <span className="star-watch-see-more">
                See full description
              </span>
            </button>

            <section className="star-watch-comments">
              <div className="star-watch-comments-heading">
                <div>
                  <span className="star-watch-section-eyebrow">
                    COMMUNITY DISCUSSION
                  </span>
                  <h2>
                    Comments <span>{formatCount(commentTotal)}</span>
                  </h2>
                  <p className="star-watch-comments-subtitle">
                    Join the conversation and share your thoughts.
                  </p>
                </div>

                <select
                  value={commentSort}
                  onChange={(event) => setCommentSort(event.target.value)}
                  aria-label="Sort comments"
                  className="star-watch-comment-sort"
                >
                  <option value="newest">Newest first</option>
                  <option value="top">Top comments</option>
                </select>
              </div>

              <form
                className="star-watch-comment-form"
                onSubmit={handleCommentSubmit}
              >
                <Avatar name="You" />
                <div className="star-watch-comment-compose">
                  <input
                    ref={commentInputRef}
                    value={commentText}
                    onChange={(event) => setCommentText(event.target.value)}
                    onFocus={async (event) => {
                      if (!(await requireAuthentication())) {
                        event.currentTarget.blur();
                      }
                    }}
                    placeholder="Share something meaningful..."
                    maxLength={500}
                    aria-label="Write a comment"
                  />
                  <div className="star-watch-comment-compose-footer">
                    <span>{commentText.length}/500</span>
                    <button
                      type="submit"
                      disabled={!commentText.trim() || commentBusy}
                    >
                      {commentBusy ? "Posting..." : "Post comment"}
                    </button>
                  </div>
                </div>
              </form>

              {commentError && (
                <p className="star-watch-reaction-error" role="alert">
                  {commentError}
                </p>
              )}

              <div className="star-watch-comment-list">
                {commentsLoading ? (
                  <div className="star-watch-comments-empty">
                    <span className="star-watch-loading-dot" />
                    <strong>Loading conversation...</strong>
                  </div>
                ) : commentError && comments.length === 0 ? (
                  <div className="star-watch-comments-empty">
                    <strong>Comments could not be loaded</strong>
                    <p>{commentError}</p>
                    <button type="button" onClick={loadComments}>
                      Try again
                    </button>
                  </div>
                ) : sortedComments.length === 0 ? (
                  <div className="star-watch-comments-empty">
                    <span className="star-watch-comments-empty-icon">
                      <Icon name="comment" size={24} />
                    </span>
                    <strong>Start the conversation</strong>
                    <p>
                      Be the first to share your thoughts about this video.
                    </p>
                  </div>
                ) : (
                  sortedComments.map((comment) => renderComment(comment))
                )}
              </div>
            </section>
          </main>

          <aside className="star-watch-sidebar">
            <div className="star-watch-sidebar-heading">
              <h2>More Videos</h2>
              <span>
                {relatedLoading
                  ? "Loading..."
                  : `${relatedVideos.length} videos`}
              </span>
            </div>

            {relatedLoading ? (
              <div className="star-watch-recommendations-empty">
                <strong>Loading videos...</strong>
              </div>
            ) : relatedVideos.length > 0 ? (
              <div className="star-watch-recommendations">
                {relatedVideos.map((item, index) => {
                  const image =
                    item.thumbnail ||
                    item.thumbnailUrl ||
                    item.thumbnail_url ||
                    "";

                  return (
                    <button
                      type="button"
                      className="star-watch-recommendation"
                      key={item.id || item.mux_playback_id || index}
                      onClick={() => openRelatedVideo(item)}
                    >
                      <span className="star-watch-recommendation-thumb">
                        {image ? (
                          <img src={image} alt="" loading="lazy" />
                        ) : (
                          <span className="star-watch-thumb-fallback">
                            <Icon name="play" size={25} />
                          </span>
                        )}
                        {item.duration && (
                          <span className="star-watch-duration">
                            {formatDuration(item.duration)}
                          </span>
                        )}
                      </span>

                      <span className="star-watch-recommendation-info">
                        <strong>{item.title || "Untitled video"}</strong>
                        <span>
                          {item.channelName ||
                            item.channel ||
                            "STAR Creator"}
                        </span>
                        <span>
                          {item.views ||
                            `${formatCount(item.view_count)} views`}
                          {item.timeAgo || item.time
                            ? ` · ${item.timeAgo || item.time}`
                            : ""}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="star-watch-recommendations-empty">
                <span className="star-watch-empty-icon">
                  <Icon name="play" size={24} />
                </span>
                <strong>No more videos available</strong>
                <p>Published public videos will appear here.</p>
              </div>
            )}
          </aside>
        </div>
      </div>

      {showDescription && (
        <div
          className="star-watch-modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setShowDescription(false);
            }
          }}
        >
          <section
            className="star-watch-description-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="star-watch-details-title"
          >
            <header className="star-watch-modal-header">
              <div>
                <span className="star-watch-modal-eyebrow">
                  VIDEO INFORMATION
                </span>
                <h2 id="star-watch-details-title">About this video</h2>
              </div>
              <button
                ref={descriptionCloseRef}
                type="button"
                onClick={() => setShowDescription(false)}
                aria-label="Close details"
              >
                <Icon name="close" />
              </button>
            </header>

            <div className="star-watch-modal-meta">
              <span>{views}</span>
              <span>•</span>
              <span>{timeAgo}</span>
            </div>
            <h3>{title}</h3>
            <div className="star-watch-modal-description">
              {description}
            </div>
            <div className="star-watch-modal-creator">
              <Avatar src={avatar} name={channel} />
              <div>
                <strong>{channel}</strong>
                <span>
                  {subscriberCount !== null
                    ? `${formatCount(subscriberCount)} subscribers`
                    : "Subscriber count unavailable"}
                </span>
              </div>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}

export default Watch;
