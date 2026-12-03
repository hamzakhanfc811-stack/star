import { useEffect, useState } from "react";
import { fetchPublicVideos } from "../../../lib/starData.js";
import MobileVideoCard from "./MobileVideoCard.jsx";
import "./MobileVideoFeed.css";

export default function MobileVideoFeed({ categoryId = null }) {
  const [videos, setVideos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [retryToken, setRetryToken] = useState(0);

  useEffect(() => {
    let isActive = true;

    const loadVideos = async () => {
      try {
        setLoading(true);
        setError(false);

        const nextVideos = await fetchPublicVideos({
          limit: 8,
          categoryId,
          excludeShorts: true,
        });

        if (!isActive) return;
        setVideos(nextVideos);
      } catch (loadError) {
        console.warn("STAR mobile home feed failed:", loadError);
        if (isActive) setError(true);
      } finally {
        if (isActive) setLoading(false);
      }
    };

    loadVideos();

    return () => {
      isActive = false;
    };
  }, [categoryId, retryToken]);

  return (
    <section className="mobile-video-feed" aria-label="Videos">
      {loading ? (
        <div className="mobile-video-skeletons" aria-busy="true">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="mobile-video-skeleton" aria-hidden="true">
              <span className="mobile-skel-thumb" />
              <span className="mobile-skel-lines" />
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="mobile-feed-empty">
          <p>We couldn't load the feed right now.</p>
          <button type="button" onClick={() => setRetryToken((value) => value + 1)}>
            Try again
          </button>
        </div>
      ) : videos.length === 0 ? (
        <div className="mobile-feed-empty">
          <p>No videos are available right now.</p>
        </div>
      ) : (
        <div className="mobile-video-list">
          {videos.map((video) => (
            <MobileVideoCard key={video.id || video.title} video={video} />
          ))}
        </div>
      )}
    </section>
  );
}
