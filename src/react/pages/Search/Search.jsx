import { useEffect, useRef, useState } from "react";
import "./Search.css";
import VideoCard from "../../components/VideoCard/VideoCard.jsx";
import { fetchSearchResults } from "../../../lib/starData.js";

function Search({ searchQuery = "" }) {
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searchError, setSearchError] = useState(false);
  const [retryCount, setRetryCount] = useState(0);

  /*
   * Each search gets its own request ID.
   *
   * This prevents an older Supabase response
   * from replacing a newer search result.
   */
  const searchRequestId = useRef(0);

  /* =========================================================
     SEARCH
  ========================================================= */

  useEffect(() => {
    const normalizedQuery =
      String(searchQuery ?? "").trim();

    /*
     * Empty search.
     */
    if (!normalizedQuery) {
      searchRequestId.current += 1;

      setResults([]);
      setLoading(false);
      setSearchError(false);

      return undefined;
    }

    /*
     * Create a unique ID for this search.
     */
    const currentRequestId =
      ++searchRequestId.current;

    /*
     * Remove previous results immediately.
     *
     * The new search must load fresh data
     * from Supabase before displaying videos.
     */
    setResults([]);
    setLoading(true);
    setSearchError(false);

    /*
     * Small debounce.
     *
     * Example:
     *
     * H
     * Ha
     * Ham
     * Hamd
     * Hamda
     *
     * Only the latest query will be sent.
     */
    const timer = window.setTimeout(
      async () => {
        try {
          /*
           * REAL SUPABASE SEARCH
           *
           * fetchSearchResults()
           * calls the search_star_videos RPC.
           *
           * The RPC searches ONLY:
           *
           * videos.title
           */
          const nextResults =
            await fetchSearchResults(
              normalizedQuery,
              12
            );

          /*
           * Ignore old requests.
           */
          if (
            currentRequestId !==
            searchRequestId.current
          ) {
            return;
          }

          setResults(
            Array.isArray(nextResults)
              ? nextResults
              : []
          );
        } catch (error) {
          console.error(
            "STAR search failed:",
            error
          );

          /*
           * Only clear results for
           * the active request.
           */
          if (
            currentRequestId ===
            searchRequestId.current
          ) {
            setResults([]);
            setSearchError(true);
          }
        } finally {
          if (
            currentRequestId ===
            searchRequestId.current
          ) {
            setLoading(false);
          }
        }
      },
      300
    );

    return () => {
      window.clearTimeout(timer);
    };
  }, [searchQuery, retryCount]);

  /* =========================================================
     VIDEO CLICK
  ========================================================= */

  const handleVideoClick = (video) => {
    window.dispatchEvent(
      new CustomEvent(
        "star:open-video",
        {
          detail: {
            video,
          },
        }
      )
    );
  };

  /* =========================================================
     VIDEO MENU
  ========================================================= */

  const handleVideoMenu = (video) => {
    window.dispatchEvent(
      new CustomEvent(
        "star:video-menu",
        {
          detail: {
            video,
          },
        }
      )
    );
  };

  /* =========================================================
     RENDER
  ========================================================= */

  /*
   * No search query:
   * show nothing.
   */
  if (!String(searchQuery ?? "").trim()) {
    return (
      <section className="star-search-page">
        <div className="star-search-container" />
      </section>
    );
  }

  return (
    <section className="star-search-page">
      <div className="star-search-container">

        {loading ? (
          /*
           * Loading state.
           *
           * No text.
           * No fake videos.
           *
           * Supabase request is running.
           */
          <div
            className="star-search-loading"
            aria-label="Loading"
          >
            <span />
          </div>
        ) : searchError ? (
          <div className="star-search-empty">
            <div className="star-search-empty-icon" aria-hidden="true">
              !
            </div>
            <h2>Unable to load search results</h2>
            <p>STAR could not reach search right now. Please try again.</p>
            <button
              type="button"
              onClick={() => setRetryCount((count) => count + 1)}
            >
              Retry
            </button>
          </div>
        ) : results.length > 0 ? (
          /*
           * Only real videos are displayed.
           */
          <div className="star-search-results-grid">
            {results.map((video) => (
              <VideoCard
                key={video.id}
                video={{
                  ...video,

                  channelName:
                    video.channelName ||
                    video.channel,

                  timeAgo:
                    video.timeAgo ||
                    video.time,

                  channelAvatar:
                    video.channelAvatar ||
                    video.avatar,
                }}
                onClick={handleVideoClick}
                onMenuClick={handleVideoMenu}
              />
            ))}
          </div>
        ) : (
          <div className="star-search-empty">
            <div className="star-search-empty-icon" aria-hidden="true">
              ★
            </div>
            <h2>No videos found</h2>
            <p>Try another search to find public STAR videos.</p>
          </div>
        )}

      </div>
    </section>
  );
}

export default Search;