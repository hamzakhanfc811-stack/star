import { useEffect, useRef, useState } from "react";
import * as UpChunk from "@mux/upchunk";
import { supabase } from "../../../supabase";
import "./Upload.css";

async function getFunctionErrorMessage(functionError) {
  const response = functionError?.context;

  if (response instanceof Response) {
    try {
      const body = await response.clone().json();

      if (typeof body?.error === "string") {
        const diagnostic = body?.diagnostic;
        const details = [];

        if (
          typeof diagnostic?.operation === "string" &&
          typeof diagnostic?.table === "string"
        ) {
          details.push(`${diagnostic.operation} ${diagnostic.table}`);
        }

        if (Number.isInteger(diagnostic?.databaseHttpStatus)) {
          details.push(`HTTP ${diagnostic.databaseHttpStatus}`);
        }

        if (typeof diagnostic?.code === "string") {
          details.push(`Code ${diagnostic.code}`);
        }

        for (const field of ["message", "details", "hint"]) {
          if (
            typeof diagnostic?.[field] === "string" &&
            diagnostic[field]
          ) {
            details.push(diagnostic[field]);
          }
        }

        return details.length
          ? `${body.error} (${details.join("; ")})`
          : body.error;
      }
    } catch {
      // Use Supabase fallback error.
    }
  }

  return (
    functionError?.message ||
    "Unable to create a Mux Direct Upload."
  );
}

function formatDuration(totalSeconds) {
  const seconds = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remaining = seconds % 60;

  if (hours > 0) {
    return [
      hours,
      String(minutes).padStart(2, "0"),
      String(remaining).padStart(2, "0"),
    ].join(":");
  }

  return [
    String(minutes).padStart(2, "0"),
    String(remaining).padStart(2, "0"),
  ].join(":");
}

function getVideoDuration(file) {
  return new Promise((resolve, reject) => {
    const video = document.createElement("video");
    const objectUrl = URL.createObjectURL(file);
    let settled = false;

    const cleanup = () => {
      URL.revokeObjectURL(objectUrl);
      video.removeAttribute("src");
      video.load();
    };

    const finish = (callback, value) => {
      if (settled) return;
      settled = true;
      cleanup();
      callback(value);
    };

    video.preload = "metadata";
    video.muted = true;
    video.playsInline = true;

    video.onloadedmetadata = () => {
      const duration = Number(video.duration);

      if (!Number.isFinite(duration) || duration <= 0) {
        finish(
          reject,
          new Error("STAR could not read the video duration.")
        );
        return;
      }

      finish(resolve, Math.ceil(duration));
    };

    video.onerror = () => {
      finish(
        reject,
        new Error("STAR could not read this video's duration.")
      );
    };

    video.src = objectUrl;
  });
}

function Icon({ name, size = 20 }) {
  const paths = {
    upload: (
      <>
        <path d="M12 16V4" />
        <path d="m7 9 5-5 5 5" />
        <path d="M5 15v3.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V15" />
      </>
    ),
    video: (
      <>
        <rect x="3" y="5" width="13" height="14" rx="2" />
        <path d="m16 10 5-3v10l-5-3" />
      </>
    ),
    image: (
      <>
        <rect x="3" y="4" width="18" height="16" rx="2" />
        <circle cx="8.5" cy="9" r="1.5" />
        <path d="m21 15-5-5L5 20" />
      </>
    ),
    chevron: <path d="m6 9 6 6 6-6" />,
    check: <path d="m5 12 4 4L19 6" />,
    globe: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18" />
      </>
    ),
    lock: (
      <>
        <rect x="4" y="10" width="16" height="11" rx="2" />
        <path d="M8 10V7a4 4 0 0 1 8 0v3" />
      </>
    ),
    link: (
      <>
        <path d="M10 13a5 5 0 0 0 7.07 0l2-2A5 5 0 0 0 12 3.93l-1.14 1.14" />
        <path d="M14 11a5 5 0 0 0-7.07 0l-2 2A5 5 0 0 0 12 20.07l1.14-1.14" />
      </>
    ),
    close: <path d="m18 6-12 12M6 6l12 12" />,
    back: <path d="m15 18-6-6 6-6" />,
    info: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 11v5M12 8h.01" />
      </>
    ),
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
      {paths[name]}
    </svg>
  );
}

const categoryGroups = [
  {
    label: "Popular categories",
    options: [
      "Entertainment",
      "Music",
      "Gaming",
      "News",
      "Sports",
      "Education",
    ],
  },
  {
    label: "Entertainment",
    options: [
      "Pakistani Dramas",
      "Movies",
      "Comedy",
      "Documentary",
      "Lifestyle",
    ],
  },
  {
    label: "Knowledge & Learning",
    options: [
      "Technology",
      "Science",
      "Business",
      "Islamic",
      "Health",
    ],
  },
  {
    label: "Other categories",
    options: [
      "Kids",
      "Travel",
      "Food",
      "Fashion",
      "Automotive",
    ],
  },
];

function Upload({ onBack }) {
  const fileInputRef = useRef(null);
  const thumbnailInputRef = useRef(null);
  const uploadInFlightRef = useRef(false);
  const cancelledRef = useRef(false);
  const cancelUploadRef = useRef(null);
  const currentUploadRef = useRef(null);
  const currentVideoIdRef = useRef("");
  const thumbnailObjectUrlRef = useRef("");

  const [videoFile, setVideoFile] = useState(null);
  const [videoDuration, setVideoDuration] = useState(0);
  const [thumbnailFile, setThumbnailFile] = useState(null);
  const [thumbnailPreview, setThumbnailPreview] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("All");
  const [isShort, setIsShort] = useState(false);
  const [visibility, setVisibility] = useState("Public");

  const [uploadError, setUploadError] = useState("");
  const [draftStatus, setDraftStatus] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadStatus, setUploadStatus] = useState("");
  const [uploadState, setUploadState] = useState("draft");
  const [uploadedVideoId, setUploadedVideoId] = useState("");
  const [isDragging, setIsDragging] = useState(false);

  const formLocked =
    uploading ||
    uploadState === "processing" ||
    uploadState === "ready";

  useEffect(() => {
    return () => {
      cancelUploadRef.current?.();

      if (thumbnailObjectUrlRef.current) {
        URL.revokeObjectURL(thumbnailObjectUrlRef.current);
      }
    };
  }, []);

  const processVideoFile = async (file) => {
    if (!file) return;

    if (!file.type.startsWith("video/")) {
      setUploadError("Please select a valid video file.");
      return;
    }

    setUploadError("");
    setUploadStatus("Reading video information...");
    setUploadState("draft");
    setUploadProgress(0);
    setUploadedVideoId("");
    currentVideoIdRef.current = "";
    setVideoFile(file);
    setVideoDuration(0);

    try {
      const duration = await getVideoDuration(file);
      setVideoDuration(duration);
      setUploadStatus("");
      setUploadError("");
    } catch (error) {
      setVideoFile(null);
      setVideoDuration(0);
      setUploadError(
        error?.message || "Could not read video duration."
      );
      setUploadStatus("");

      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const handleVideoSelect = (event) => {
    const file = event.target.files?.[0];
    processVideoFile(file);
    event.target.value = "";
  };

  const handleDrop = (event) => {
    event.preventDefault();
    setIsDragging(false);

    if (formLocked) return;

    const file = event.dataTransfer.files?.[0];

    if (file) {
      processVideoFile(file);
    }
  };

  const handleThumbnailSelect = (event) => {
    if (formLocked) return;

    const file = event.target.files?.[0];
    if (!file) return;

    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      setUploadError("Thumbnail must be JPG, PNG or WebP.");
      event.target.value = "";
      return;
    }

    if (thumbnailObjectUrlRef.current) {
      URL.revokeObjectURL(thumbnailObjectUrlRef.current);
    }

    const previewUrl = URL.createObjectURL(file);
    thumbnailObjectUrlRef.current = previewUrl;

    setUploadError("");
    setUploadStatus("");
    setUploadState("draft");
    setUploadProgress(0);
    setThumbnailFile(file);
    setThumbnailPreview(previewUrl);
    event.target.value = "";
  };

  const openVideoPicker = () => {
    if (!formLocked) {
      fileInputRef.current?.click();
    }
  };

  const openThumbnailPicker = () => {
    if (!formLocked) {
      thumbnailInputRef.current?.click();
    }
  };

  const removeVideo = () => {
    if (uploading) return;

    setVideoFile(null);
    setVideoDuration(0);
    setUploadError("");
    setUploadStatus("");
    setUploadProgress(0);
    setUploadState("draft");
    setUploadedVideoId("");
    currentVideoIdRef.current = "";

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const removeThumbnail = () => {
    if (uploading) return;

    if (thumbnailObjectUrlRef.current) {
      URL.revokeObjectURL(thumbnailObjectUrlRef.current);
      thumbnailObjectUrlRef.current = "";
    }

    setThumbnailFile(null);
    setThumbnailPreview("");

    if (thumbnailInputRef.current) {
      thumbnailInputRef.current.value = "";
    }
  };

  const markVideoFailed = async (videoId) => {
    if (!videoId) return;

    const { error } = await supabase
      .from("videos")
      .update({ status: "failed" })
      .eq("id", videoId);

    if (error) {
      setUploadStatus(
        "Upload stopped, but STAR could not update its status. Refresh and check the video status."
      );
    }
  };

  const uploadFileToMux = (uploadUrl, file) =>
    new Promise((resolve, reject) => {
      let settled = false;

      const upload = UpChunk.createUpload({
        endpoint: uploadUrl,
        file,
        chunkSize: 5120,
        attempts: 5,
        delayBeforeAttempt: 2,
        dynamicChunkSize: true,
        minChunkSize: 5120,
        maxChunkSize: 51200,
      });

      currentUploadRef.current = upload;

      const finish = (callback, value) => {
        if (settled) return;

        settled = true;
        currentUploadRef.current = null;
        cancelUploadRef.current = null;
        callback(value);
      };

      const cancel = () => {
        cancelledRef.current = true;
        upload.abort();
        finish(reject, new Error("Video upload was cancelled."));
      };

      cancelUploadRef.current = cancel;

      upload.on("progress", (event) => {
        const progress = Math.min(
          100,
          Math.round(Number(event.detail) || 0)
        );

        setUploadProgress(progress);
        setUploadStatus(`Uploading to Mux... ${progress}%`);
      });

      upload.on("success", () => finish(resolve));

      upload.on("error", (event) => {
        finish(
          reject,
          new Error(
            cancelledRef.current
              ? "Video upload was cancelled."
              : event.detail?.message ||
                "Mux could not complete the video upload."
          )
        );
      });
    });

  const waitForMuxProcessing = async (videoId) => {
    const timeoutAt = Date.now() + 30 * 60 * 1000;

    while (Date.now() < timeoutAt) {
      const { data, error } = await supabase
        .from("videos")
        .select("status, mux_asset_id, mux_playback_id, duration")
        .eq("id", videoId)
        .maybeSingle();

      if (error) {
        setUploadState("processing");
        setUploadStatus(
          "The video reached Mux, but STAR could not verify its processing status. Check again later."
        );
        return false;
      }

      if (data?.status === "ready") {
        if (!data.mux_asset_id || !data.mux_playback_id) {
          throw new Error(
            "Mux marked the video ready without returning its asset or playback ID."
          );
        }

        setVideoDuration(Number(data.duration) || videoDuration);
        setUploadState("ready");
        setUploadedVideoId(videoId);
        setUploadStatus(
          "Mux processed the video. It is ready on STAR."
        );

        return true;
      }

      if (data?.status === "failed") {
        throw new Error(
          "Mux could not process this video. Please retry with another file."
        );
      }

      await new Promise((resolve) =>
        window.setTimeout(resolve, 5000)
      );
    }

    setUploadState("processing");
    setUploadStatus(
      "The file is uploaded. Mux is still processing it; STAR will make it available when processing finishes."
    );

    return false;
  };

  const handlePublish = async (event) => {
    event.preventDefault();

    if (uploadInFlightRef.current) return;

    setUploadError("");
    setUploadStatus("");
    setUploadProgress(0);

    if (!videoFile) {
      setUploadError("Please select a video file.");
      return;
    }

    if (!videoFile.type.startsWith("video/")) {
      setUploadError("Please select a supported video file.");
      return;
    }

    if (!Number.isInteger(videoDuration) || videoDuration <= 0) {
      setUploadError(
        "STAR could not determine the video duration. Please select the video again."
      );
      return;
    }

    if (!title.trim()) {
      setUploadError("Please enter a video title.");
      return;
    }

    uploadInFlightRef.current = true;
    cancelledRef.current = false;
    setUploading(true);
    setUploadState("uploading");

    let videoId = currentVideoIdRef.current;
    let bytesUploaded = false;

    try {
      setUploadStatus("Checking your STAR account...");

      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        throw new Error("Please sign in before uploading a video.");
      }

      if (!videoId) {
        videoId = crypto.randomUUID();
        currentVideoIdRef.current = videoId;
      }

      let thumbnailUrl = null;

      if (thumbnailFile) {
        const extensionByType = {
          "image/jpeg": "jpg",
          "image/png": "png",
          "image/webp": "webp",
        };

        const extension = extensionByType[thumbnailFile.type];

        if (!extension) {
          throw new Error("Thumbnail must be JPG, PNG or WebP.");
        }

        const thumbnailPath =
          `${user.id}/${crypto.randomUUID()}.${extension}`;

        setUploadStatus("Uploading thumbnail...");

        const { error: thumbnailError } = await supabase.storage
          .from("thumbnails")
          .upload(thumbnailPath, thumbnailFile, {
            contentType: thumbnailFile.type,
            cacheControl: "31536000",
            upsert: false,
          });

        if (thumbnailError) {
          throw new Error(
            `Unable to save the selected thumbnail: ${thumbnailError.message}`
          );
        }

        const { data: thumbnailData } = supabase.storage
          .from("thumbnails")
          .getPublicUrl(thumbnailPath);

        thumbnailUrl = thumbnailData.publicUrl;
      }

      setUploadStatus(
        `Requesting a secure Mux upload... Duration ${formatDuration(videoDuration)}`
      );

      const { data: uploadData, error: functionError } =
        await supabase.functions.invoke("mux-create-upload", {
          body: {
            videoId,
            title: title.trim(),
            description,
            category,
            visibility: visibility.toLowerCase(),
            isShort,
            thumbnailUrl,
            corsOrigin: window.location.origin,
            duration: videoDuration,
          },
        });

      if (functionError) {
        throw new Error(
          await getFunctionErrorMessage(functionError)
        );
      }

      if (
        uploadData?.videoId !== videoId ||
        typeof uploadData?.uploadUrl !== "string"
      ) {
        throw new Error(
          "Mux did not return a valid Direct Upload URL."
        );
      }

      setUploadStatus("Uploading your video to Mux...");

      await uploadFileToMux(uploadData.uploadUrl, videoFile);
      bytesUploaded = true;

      setUploadProgress(100);
      setUploadState("processing");
      setUploadStatus(
        "Upload sent. Waiting for Mux to process the video..."
      );

      await waitForMuxProcessing(videoId);
    } catch (error) {
      const wasCancelled =
        cancelledRef.current ||
        error?.message === "Video upload was cancelled.";

      if (videoId && !bytesUploaded) {
        await markVideoFailed(videoId);
      }

      if (wasCancelled) {
        setUploadState("failed");
        setUploadStatus("Upload cancelled.");
      } else {
        setUploadState("failed");
        setUploadError(
          error?.message ||
            "Something went wrong while uploading the video."
        );
        setUploadStatus("");
      }
    } finally {
      currentUploadRef.current = null;
      cancelUploadRef.current = null;
      uploadInFlightRef.current = false;
      setUploading(false);
    }
  };

  const statusLabel = uploading
    ? "Uploading"
    : uploadState === "processing"
    ? "Processing"
    : uploadState === "ready"
    ? "Ready"
    : uploadState === "failed"
    ? "Upload failed"
    : "Draft";

  return (
    <section className="star-upload-page">
      <header className="star-upload-header">
        <div className="star-upload-heading">
          <button
            type="button"
            className="star-upload-back"
            onClick={onBack}
            disabled={uploading}
            aria-label="Go back"
          >
            <Icon name="back" />
          </button>

          <div>
            <span className="star-upload-eyebrow">
              STAR STUDIO
            </span>
            <h1>Upload videos</h1>
            <p>
              Manage your video details and publishing settings.
            </p>
          </div>
        </div>

        <div className={`star-upload-status ${uploadState}`}>
          <span className="star-upload-status-dot" />
          {statusLabel}
        </div>
      </header>

      <form
        className="star-upload-layout"
        onSubmit={handlePublish}
      >
        <main className="star-upload-main">
          <section className="star-upload-card">
            <div className="star-upload-card-heading">
              <div>
                <span className="star-upload-step">STEP 01</span>
                <h2>Video file</h2>
                <p>
                  Select the video you want to upload to STAR.
                </p>
              </div>

              <span className="star-upload-heading-icon">
                <Icon name="video" size={23} />
              </span>
            </div>

            {!videoFile ? (
              <button
                type="button"
                className={`star-upload-dropzone ${
                  isDragging ? "dragging" : ""
                }`}
                onClick={openVideoPicker}
                onDragOver={(event) => {
                  event.preventDefault();

                  if (!formLocked) {
                    setIsDragging(true);
                  }
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                disabled={formLocked}
              >
                <span className="star-upload-icon-circle">
                  <Icon name="upload" size={34} />
                </span>

                <strong>
                  Drag and drop your video here
                </strong>

                <span>
                  Or choose a video file from your device
                </span>

                <span className="star-upload-select-file">
                  Select files
                </span>

                <small>
                  MP4, MOV, WebM and other supported formats
                </small>
              </button>
            ) : (
              <div className="star-upload-selected">
                <div className="star-upload-selected-icon">
                  <Icon name="video" size={24} />
                </div>

                <div className="star-upload-selected-info">
                  <strong>{videoFile.name}</strong>

                  <span>
                    {(videoFile.size / (1024 * 1024)).toFixed(1)} MB
                    <span className="star-upload-meta-separator">
                      ·
                    </span>
                    {formatDuration(videoDuration)}
                  </span>
                </div>

                <button
                  type="button"
                  className="star-upload-change-btn"
                  onClick={openVideoPicker}
                  disabled={uploading}
                >
                  Change file
                </button>

                <button
                  type="button"
                  className="star-upload-remove-btn"
                  onClick={removeVideo}
                  disabled={uploading}
                  aria-label="Remove video"
                >
                  <Icon name="close" size={18} />
                </button>
              </div>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept="video/*"
              hidden
              onChange={handleVideoSelect}
              disabled={uploading}
            />

            {(uploading || uploadStatus) && (
              <div
                className="star-upload-progress-area"
                role="status"
              >
                <div className="star-upload-progress-heading">
                  <span>{uploadStatus}</span>

                  {uploading && (
                    <strong>{uploadProgress}%</strong>
                  )}
                </div>

                {uploading && (
                  <div
                    className="star-upload-progress-track"
                    role="progressbar"
                    aria-valuenow={uploadProgress}
                    aria-valuemin="0"
                    aria-valuemax="100"
                  >
                    <span
                      style={{
                        width: `${uploadProgress}%`,
                      }}
                    />
                  </div>
                )}

                {uploading && (
                  <button
                    type="button"
                    className="star-upload-cancel-btn"
                    onClick={() =>
                      cancelUploadRef.current?.()
                    }
                  >
                    Cancel upload
                  </button>
                )}

                {uploadedVideoId && (
                  <p className="star-upload-video-id">
                    Video ID: {uploadedVideoId}
                  </p>
                )}
              </div>
            )}

            {uploadError && (
              <div
                className="star-upload-error"
                role="alert"
              >
                <Icon name="info" size={18} />
                <span>{uploadError}</span>
              </div>
            )}
          </section>

          <section className="star-upload-card">
            <div className="star-upload-card-heading">
              <div>
                <span className="star-upload-step">STEP 02</span>
                <h2>Video details</h2>
                <p>
                  Add information to help viewers discover your video.
                </p>
              </div>
            </div>

            <div className="star-upload-field">
              <label htmlFor="star-upload-title">
                Title <span>*</span>
              </label>

              <input
                id="star-upload-title"
                type="text"
                value={title}
                onChange={(event) =>
                  setTitle(event.target.value)
                }
                placeholder="Add a clear and descriptive title"
                maxLength={100}
                disabled={formLocked}
              />

              <span className="star-upload-counter">
                {title.length}/100
              </span>
            </div>

            <div className="star-upload-field">
              <label htmlFor="star-upload-description">
                Description
              </label>

              <textarea
                id="star-upload-description"
                value={description}
                onChange={(event) =>
                  setDescription(event.target.value)
                }
                placeholder="Tell viewers what your video is about..."
                rows={6}
                maxLength={5000}
                disabled={formLocked}
              />

              <span className="star-upload-counter">
                {description.length}/5000
              </span>
            </div>

            <div className="star-upload-field">
              <label htmlFor="star-upload-category">
                Category
              </label>

              <p className="star-upload-field-help">
                Choose the category that best describes your video.
              </p>

              <div className="star-upload-select-wrap">
                <select
                  id="star-upload-category"
                  value={category}
                  onChange={(event) =>
                    setCategory(event.target.value)
                  }
                  disabled={formLocked}
                >
                  <option value="All">
                    Select a category
                  </option>

                  {categoryGroups.map((group) => (
                    <optgroup
                      label={group.label}
                      key={group.label}
                    >
                      {group.options.map((option) => (
                        <option
                          value={option}
                          key={option}
                        >
                          {option}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>

                <Icon name="chevron" size={18} />
              </div>
            </div>

            <div className="star-upload-short-option">
              <div className="star-upload-short-copy">
                <strong>Publish as a Short</strong>
                <span>
                  Identify this upload as a STAR Short.
                </span>
              </div>

              <label className="star-upload-switch">
                <input
                  type="checkbox"
                  checked={isShort}
                  onChange={(event) =>
                    setIsShort(event.target.checked)
                  }
                  disabled={formLocked}
                />
                <span />
              </label>
            </div>
          </section>

          <section className="star-upload-card">
            <div className="star-upload-card-heading">
              <div>
                <span className="star-upload-step">STEP 03</span>
                <h2>Thumbnail</h2>
                <p>
                  Choose a thumbnail that represents your video.
                </p>
              </div>

              <span className="star-upload-heading-icon">
                <Icon name="image" size={23} />
              </span>
            </div>

            {!thumbnailPreview ? (
              <button
                type="button"
                className="star-thumbnail-picker"
                onClick={openThumbnailPicker}
                disabled={formLocked}
              >
                <Icon name="image" size={30} />
                <strong>Upload a thumbnail</strong>
                <span>
                  Choose an image from your device
                </span>
                <small>JPG, PNG or WebP</small>
              </button>
            ) : (
              <div className="star-thumbnail-preview">
                <img
                  src={thumbnailPreview}
                  alt="Selected video thumbnail"
                />

                <div className="star-thumbnail-overlay">
                  <button
                    type="button"
                    onClick={openThumbnailPicker}
                    disabled={formLocked}
                  >
                    Change thumbnail
                  </button>

                  <button
                    type="button"
                    onClick={removeThumbnail}
                    disabled={formLocked}
                  >
                    Remove
                  </button>
                </div>
              </div>
            )}

            <input
              ref={thumbnailInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              hidden
              onChange={handleThumbnailSelect}
              disabled={formLocked}
            />

            <p className="star-upload-thumbnail-hint">
              For best results, use a 16:9 image with a resolution
              of at least 1280 × 720.
            </p>
          </section>
        </main>

        <aside className="star-upload-sidebar">
          <section className="star-upload-card star-upload-publish-card">
            <div className="star-upload-card-heading">
              <div>
                <h2>Publishing</h2>
                <p>Set who can watch your video.</p>
              </div>
            </div>

            <div className="star-upload-visibility">
              <label htmlFor="star-upload-visibility">
                Visibility
              </label>

              <div className="star-upload-select-wrap">
                <select
                  id="star-upload-visibility"
                  value={visibility}
                  onChange={(event) =>
                    setVisibility(event.target.value)
                  }
                  disabled={formLocked}
                >
                  <option value="Public">Public</option>
                  <option value="Unlisted">Unlisted</option>
                  <option value="Private">Private</option>
                </select>

                <Icon name="chevron" size={18} />
              </div>

              <div className="star-upload-visibility-description">
                {visibility === "Public" && (
                  <>
                    <Icon name="globe" size={18} />
                    <span>
                      Anyone can search for and watch this video.
                    </span>
                  </>
                )}

                {visibility === "Unlisted" && (
                  <>
                    <Icon name="link" size={18} />
                    <span>
                      Anyone with the video link can watch it.
                    </span>
                  </>
                )}

                {visibility === "Private" && (
                  <>
                    <Icon name="lock" size={18} />
                    <span>
                      Only you can watch this video.
                    </span>
                  </>
                )}
              </div>
            </div>

            <div className="star-upload-publish-note">
              <strong>Before you publish</strong>
              <p>
                Your video will be uploaded to Mux and will become
                available after processing is complete.
              </p>
            </div>

            <button
              type="submit"
              className="star-upload-publish-btn"
              disabled={
                !videoFile ||
                videoDuration <= 0 ||
                !title.trim() ||
                uploading ||
                uploadState === "processing" ||
                uploadState === "ready"
              }
            >
              {uploading
                ? `Uploading ${uploadProgress}%`
                : uploadState === "processing"
                ? "Processing video..."
                : uploadState === "ready"
                ? "Video ready on STAR"
                : "Publish"}
            </button>

            <button
              type="button"
              className="star-upload-save-btn"
              onClick={() =>
                setDraftStatus(
                  "Draft saved locally for this session."
                )
              }
              disabled={uploading}
            >
              Save draft
            </button>

            {draftStatus && (
              <p
                className="star-upload-draft-status"
                role="status"
              >
                {draftStatus}
              </p>
            )}
          </section>

          <section className="star-upload-card star-upload-preview-card">
            <div className="star-upload-card-heading">
              <div>
                <h2>Video preview</h2>
                <p>
                  Preview how your video may appear.
                </p>
              </div>
            </div>

            <div className="star-upload-preview">
              <div className="star-upload-preview-thumb">
                {thumbnailPreview ? (
                  <img
                    src={thumbnailPreview}
                    alt="Video preview thumbnail"
                  />
                ) : (
                  <div className="star-upload-preview-placeholder">
                    <Icon name="video" size={34} />
                  </div>
                )}

                <span>
                  {videoDuration > 0
                    ? formatDuration(videoDuration)
                    : "00:00"}
                </span>
              </div>

              <div className="star-upload-preview-content">
                <div className="star-upload-preview-avatar">
                  S
                </div>

                <div className="star-upload-preview-text">
                  <strong>
                    {title ||
                      "Your video title will appear here"}
                  </strong>
                  <span>STAR Creator</span>
                  <span>0 views · Just now</span>
                </div>
              </div>
            </div>
          </section>

          <div className="star-upload-sidebar-tip">
            <Icon name="info" size={18} />
            <p>
              Complete your video details before publishing to
              give viewers the best experience.
            </p>
          </div>
        </aside>
      </form>
    </section>
  );
}

export default Upload;