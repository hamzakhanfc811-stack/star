import { useEffect, useRef, useState } from "react";
import {
  fetchSearchResults,
  getRecentSearches,
  saveRecentSearch,
} from "../../../lib/starData.js";
import MobileSearchBar from "../components/MobileSearchBar.jsx";
import MobileVideoCard from "../components/MobileVideoCard.jsx";
import "./MobileSearch.css";

export default function MobileSearch({ searchQuery = "" }) {
  const [query, setQuery] = useState(String(searchQuery ?? "").trim());
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searchError, setSearchError] = useState(false);
  const [recentSearches, setRecentSearches] = useState(() => getRecentSearches());
  const requestIdRef = useRef(0);

  useEffect(() => {
    const nextQuery = String(searchQuery ?? "").trim();
    setQuery(nextQuery);

    if (nextQuery) {
      saveRecentSearch(nextQuery);
      setRecentSearches(getRecentSearches());
    }
  }, [searchQuery]);

  useEffect(() => {
    const normalizedQuery = query.trim();

    if (!normalizedQuery) {
      requestIdRef.current += 1;
      setResults([]);
      setLoading(false);
      setSearchError(false);
      return undefined;
    }

    const currentRequestId = ++requestIdRef.current;

    setResults([]);
    setLoading(true);
    setSearchError(false);

    const timer = window.setTimeout(async () => {
      try {
        const nextResults = await fetchSearchResults(normalizedQuery, 12);

        if (currentRequestId !== requestIdRef.current) {
          return;
        }

        setResults(Array.isArray(nextResults) ? nextResults : []);
      } catch (error) {
        console.error("STAR mobile search failed:", error);

        if (currentRequestId === requestIdRef.current) {
          setResults([]);
          setSearchError(true);
        }
      } finally {
        if (currentRequestId === requestIdRef.current) {
          setLoading(false);
        }
      }
    }, 250);

    return () => {
      window.clearTimeout(timer);
    };
  }, [query]);

  const handleSearchSubmit = (nextQuery) => {
    const trimmed = String(nextQuery ?? "").trim();
    setQuery(trimmed);

    if (trimmed) {
      saveRecentSearch(trimmed);
      setRecentSearches(getRecentSearches());
    }
  };

  const handleRecentSearch = (recentQuery) => {
    handleSearchSubmit(recentQuery);
  };

  const normalizedQuery = query.trim();

  return (
    <section className="mobile-search-page" aria-live="polite" aria-label="Search results">
      <div className="mobile-search-top-row">
        <MobileSearchBar
          value={query}
          onChange={setQuery}
          onSubmit={handleSearchSubmit}
          onClear={() => setQuery("")}
          placeholder="Search videos, creators…"
          showVoice={true}
          showSearchButton={true}
          showLeadingIcon={false}
        />
      </div>

      {!normalizedQuery ? (
        <section className="mobile-search-history" aria-label="Recent searches">
          <h2>Recent searches</h2>
          {recentSearches.length ? (
            <ul className="mobile-search-history-list">
              {recentSearches.map((recentQuery) => (
                <li key={recentQuery}>
                  <button
                    type="button"
                    className="mobile-search-history-item"
                    onClick={() => handleRecentSearch(recentQuery)}
                  >
                    <span className="mobile-search-history-clock" aria-hidden="true">↻</span>
                    <span>{recentQuery}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mobile-search-history-empty">
              Your previous searches will appear here.
            </p>
          )}
        </section>
      ) : loading ? (
        <div className="mobile-search-loading" aria-busy="true">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="mobile-search-skeleton" aria-hidden="true">
              <span className="mobile-search-skeleton-thumb" />
              <span className="mobile-search-skeleton-copy" />
            </div>
          ))}
        </div>
      ) : searchError ? (
        <div className="mobile-search-empty-state compact">
          <div className="mobile-search-empty-icon" aria-hidden="true">!</div>
          <h2>Search is unavailable</h2>
          <p>STAR could not load the search results right now.</p>
        </div>
      ) : results.length > 0 ? (
        <div className="mobile-search-results-list">
          {results.map((video) => (
            <MobileVideoCard key={video.id || video.title} video={video} />
          ))}
        </div>
      ) : (
        <div className="mobile-search-empty-state compact">
          <div className="mobile-search-empty-icon" aria-hidden="true">★</div>
          <h2>No videos found</h2>
          <p>Try another title to find public STAR videos.</p>
        </div>
      )}
    </section>
  );
}
