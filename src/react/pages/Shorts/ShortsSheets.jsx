
import { useCallback, useEffect, useState } from "react";
import { requireAuthentication } from "../../../lib/auth.js";
import {
  createShortComment,
  deleteShortComment,
  getShortComments,
  getShortPlaylists,
  getShortUser,
  setShortCommentReaction,
  setShortPlaylistSaved,
  updateShortComment,
} from "./shortsData.js";

function CloseIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="m6 6 12 12M18 6 6 18" />
    </svg>
  );
}

function formatCommentDate(value) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
  }).format(date);
}

function CommentItem({
  comment,
  repliesByParent,
  userId,
  editingId,
  editingText,
  onEditText,
  onEditStart,
  onEditCancel,
  onEditSave,
  onReply,
  onDelete,
  onReaction,
}) {
  const author =
    comment.profile?.full_name ||
    comment.profile?.username ||
    "STAR member";
  const isOwner = userId === comment.user_id;
  const isEditing = editingId === comment.id;
  const replies = repliesByParent.get(comment.id) || [];

  return (
    <article className="star-shorts-comment">
      <div className="star-shorts-comment-avatar">
        {comment.profile?.avatar_url ? (
          <img src={comment.profile.avatar_url} alt="" />
        ) : (
          <span>{author.charAt(0).toUpperCase()}</span>
        )}
      </div>

      <div className="star-shorts-comment-content">
        <div className="star-shorts-comment-meta">
          <strong>{author}</strong>
          <time dateTime={comment.created_at}>
            {formatCommentDate(comment.created_at)}
          </time>
        </div>

        {isEditing ? (
          <form
            className="star-shorts-comment-edit"
            onSubmit={(event) => {
              event.preventDefault();
              onEditSave(comment.id);
            }}
          >
            <textarea
              value={editingText}
              onChange={(event) => onEditText(event.target.value)}
              maxLength={2000}
              aria-label="Edit comment"
            />
            <div>
              <button type="button" onClick={onEditCancel}>
                Cancel
              </button>
              <button type="submit" disabled={!editingText.trim()}>
                Save
              </button>
            </div>
          </form>
        ) : (
          <p className="star-shorts-comment-body">{comment.body}</p>
        )}

        {!isEditing && (
          <div className="star-shorts-comment-actions">
            <button
              type="button"
              className={comment.reaction === "like" ? "is-active" : ""}
              aria-pressed={comment.reaction === "like"}
              onClick={() => onReaction(comment, "like")}
            >
              Like
            </button>
            <button
              type="button"
              className={comment.reaction === "dislike" ? "is-active" : ""}
              aria-pressed={comment.reaction === "dislike"}
              onClick={() => onReaction(comment, "dislike")}
            >
              Dislike
            </button>
            <button type="button" onClick={() => onReply(comment)}>
              Reply
            </button>
            {isOwner && (
              <>
                <button type="button" onClick={() => onEditStart(comment)}>
                  Edit
                </button>
                <button type="button" onClick={() => onDelete(comment)}>
                  Delete
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {replies.length > 0 && (
        <div className="star-shorts-comment-replies">
          {replies.map((reply) => (
            <CommentItem
              key={reply.id}
              comment={reply}
              repliesByParent={repliesByParent}
              userId={userId}
              editingId={editingId}
              editingText={editingText}
              onEditText={onEditText}
              onEditStart={onEditStart}
              onEditCancel={onEditCancel}
              onEditSave={onEditSave}
              onReply={onReply}
              onDelete={onDelete}
              onReaction={onReaction}
            />
          ))}
        </div>
      )}
    </article>
  );
}

export function ShortsCommentsSheet({ video, onClose }) {
  const [comments, setComments] = useState([]);
  const [userId, setUserId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [commentText, setCommentText] = useState("");
  const [replyTo, setReplyTo] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [editingText, setEditingText] = useState("");

  const loadComments = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const result = await getShortComments(video.id);
      setComments(result.comments);
      setUserId(result.userId);
    } catch (loadError) {
      console.error("STAR Shorts comments failed to load:", loadError);
      setError("Comments couldn't be loaded. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [video.id]);

  useEffect(() => {
    loadComments();
  }, [loadComments]);

  const runAction = useCallback(async (action, successMessage = "") => {
    setError("");
    setFeedback("");

    try {
      await action();
      if (successMessage) {
        setFeedback(successMessage);
      }
      return true;
    } catch (actionError) {
      console.error("STAR Shorts comment action failed:", actionError);
      setError("That action couldn't be completed. Please try again.");
      return false;
    }
  }, []);

  const handleSubmit = async (event) => {
    event.preventDefault();
    const body = commentText.trim();

    if (!body || submitting) {
      return;
    }

    if (!await requireAuthentication()) {
      return;
    }

    setSubmitting(true);
    const success = await runAction(async () => {
      const user = await getShortUser();
      if (!user) {
        throw new Error("A signed-in user is required to comment.");
      }

      await createShortComment(
        video.id,
        user.id,
        body,
        replyTo?.id || null
      );
      setCommentText("");
      setReplyTo(null);
      await loadComments();
    });
    setSubmitting(false);

    if (success) {
      setFeedback("Comment posted.");
    }
  };

  const handleReaction = async (comment, reaction) => {
    if (!await requireAuthentication()) {
      return;
    }

    await runAction(async () => {
      const user = await getShortUser();
      if (!user) {
        throw new Error("A signed-in user is required to react.");
      }

      await setShortCommentReaction(comment.id, user.id, reaction);
      await loadComments();
    });
  };

  const handleEditStart = (comment) => {
    setEditingId(comment.id);
    setEditingText(comment.body);
    setError("");
  };

  const handleEditSave = async (commentId) => {
    const body = editingText.trim();

    if (!body) {
      return;
    }

    if (!await requireAuthentication()) {
      return;
    }

    const success = await runAction(async () => {
      const user = await getShortUser();
      if (!user) {
        throw new Error("A signed-in user is required to edit comments.");
      }

      await updateShortComment(commentId, user.id, body);
      setEditingId(null);
      setEditingText("");
      await loadComments();
    });

    if (success) {
      setFeedback("Comment updated.");
    }
  };

  const handleDelete = async (comment) => {
    if (!await requireAuthentication()) {
      return;
    }

    if (!window.confirm("Delete this comment?")) {
      return;
    }

    const success = await runAction(async () => {
      const user = await getShortUser();
      if (!user) {
        throw new Error("A signed-in user is required to delete comments.");
      }

      await deleteShortComment(comment.id, user.id);
      await loadComments();
    });

    if (success) {
      setFeedback("Comment deleted.");
    }
  };

  const rootComments = comments.filter(
    (comment) => !comment.parent_comment_id
  );

  const repliesByParent = new Map();

  for (const comment of comments) {
    if (!comment.parent_comment_id) continue;

    const siblings = repliesByParent.get(comment.parent_comment_id) || [];
    siblings.push(comment);
    repliesByParent.set(comment.parent_comment_id, siblings);
  }

  return (
    <div
      className="star-shorts-sheet-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <section
        className="star-shorts-sheet star-shorts-comments-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="star-shorts-comments-title"
      >
        <div className="star-shorts-sheet-handle" />

        <header className="star-shorts-sheet-header">
          <div>
            <h2 id="star-shorts-comments-title">Comments</h2>
            <span>{comments.length} loaded</span>
          </div>

          <button type="button" onClick={onClose} aria-label="Close comments">
            <CloseIcon />
          </button>
        </header>

        <div className="star-shorts-comments-list">
          {loading ? (
            <p className="star-shorts-sheet-message">Loading comments…</p>
          ) : error && !comments.length ? (
            <div className="star-shorts-sheet-message">
              <p>{error}</p>
              <button type="button" onClick={loadComments}>
                Try again
              </button>
            </div>
          ) : !rootComments.length ? (
            <p className="star-shorts-sheet-message">
              No comments yet. Start the conversation.
            </p>
          ) : (
            rootComments.map((comment) => (
              <CommentItem
                key={comment.id}
                comment={comment}
                repliesByParent={repliesByParent}
                userId={userId}
                editingId={editingId}
                editingText={editingText}
                onEditText={setEditingText}
                onEditStart={handleEditStart}
                onEditCancel={() => {
                  setEditingId(null);
                  setEditingText("");
                }}
                onEditSave={handleEditSave}
                onReply={setReplyTo}
                onDelete={handleDelete}
                onReaction={handleReaction}
              />
            ))
          )}
        </div>

        {(error || feedback) && (
          <p
            className={`star-shorts-sheet-feedback ${
              error ? "is-error" : ""
            }`}
            role={error ? "alert" : "status"}
          >
            {error || feedback}
          </p>
        )}

        {replyTo && (
          <div className="star-shorts-replying">
            Replying to{" "}
            {replyTo.profile?.full_name ||
              replyTo.profile?.username ||
              "comment"}
            <button type="button" onClick={() => setReplyTo(null)}>
              Cancel
            </button>
          </div>
        )}

        <form className="star-shorts-comment-form" onSubmit={handleSubmit}>
          <textarea
            value={commentText}
            onChange={(event) => setCommentText(event.target.value)}
            placeholder={replyTo ? "Write a reply…" : "Add a comment…"}
            maxLength={2000}
            aria-label={replyTo ? "Write a reply" : "Add a comment"}
          />

          <button
            type="submit"
            disabled={!commentText.trim() || submitting}
          >
            {submitting ? "Posting…" : "Post"}
          </button>
        </form>
      </section>
    </div>
  );
}

export function ShortsSaveSheet({ video, onClose }) {
  const [playlists, setPlaylists] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [busyPlaylistId, setBusyPlaylistId] = useState(null);

  const loadPlaylists = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const result = await getShortPlaylists(video.id);
      setPlaylists(result.playlists);
    } catch (loadError) {
      console.error("STAR Shorts playlists failed to load:", loadError);
      setError("Playlists couldn't be loaded. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [video.id]);

  useEffect(() => {
    loadPlaylists();
  }, [loadPlaylists]);

  const handleToggle = async (playlist) => {
    if (busyPlaylistId) {
      return;
    }

    if (!await requireAuthentication()) {
      return;
    }

    setBusyPlaylistId(playlist.id);
    setError("");
    setFeedback("");

    try {
      await setShortPlaylistSaved(
        playlist.id,
        video.id,
        !playlist.saved
      );

      setPlaylists((current) =>
        current.map((item) =>
          item.id === playlist.id
            ? { ...item, saved: !item.saved }
            : item
        )
      );

      setFeedback(
        playlist.saved
          ? "Removed from playlist."
          : "Saved to playlist."
      );
    } catch (saveError) {
      console.error("STAR Shorts save action failed:", saveError);
      setError("This Short couldn't be updated in that playlist.");
    } finally {
      setBusyPlaylistId(null);
    }
  };

  return (
    <div
      className="star-shorts-sheet-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <section
        className="star-shorts-sheet star-shorts-save-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="star-shorts-save-title"
      >
        <div className="star-shorts-sheet-handle" />

        <header className="star-shorts-sheet-header">
          <div>
            <h2 id="star-shorts-save-title">Save to playlist</h2>
            <span>Choose one of your playlists</span>
          </div>

          <button type="button" onClick={onClose} aria-label="Close playlists">
            <CloseIcon />
          </button>
        </header>

        <div className="star-shorts-playlist-list">
          {loading ? (
            <p className="star-shorts-sheet-message">Loading playlists…</p>
          ) : error && !playlists.length ? (
            <div className="star-shorts-sheet-message">
              <p>{error}</p>
              <button type="button" onClick={loadPlaylists}>
                Try again
              </button>
            </div>
          ) : !playlists.length ? (
            <p className="star-shorts-sheet-message">
              You don’t have any playlists yet.
            </p>
          ) : (
            playlists.map((playlist) => (
              <button
                key={playlist.id}
                type="button"
                className="star-shorts-playlist-row"
                onClick={() => handleToggle(playlist)}
                disabled={busyPlaylistId === playlist.id}
                aria-pressed={playlist.saved}
              >
                <span className="star-shorts-playlist-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24">
                    <path d="M5 4h14v16l-7-4-7 4V4Z" />
                  </svg>
                </span>

                <span className="star-shorts-playlist-name">
                  <strong>{playlist.name}</strong>
                  <small>{playlist.visibility}</small>
                </span>

                <span
                  className={`star-shorts-playlist-check ${
                    playlist.saved ? "is-saved" : ""
                  }`}
                  aria-hidden="true"
                >
                  {playlist.saved ? "✓" : "+"}
                </span>
              </button>
            ))
          )}
        </div>

        {(error || feedback) && (
          <p
            className={`star-shorts-sheet-feedback ${
              error ? "is-error" : ""
            }`}
            role={error ? "alert" : "status"}
          >
            {error || feedback}
          </p>
        )}
      </section>
    </div>
  );
}
