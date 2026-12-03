import { useEffect, useRef, useState } from "react";
import "./Search.css";

/* =========================================================
   ICONS
========================================================= */

function SearchIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="21"
      height="21"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}

function MicIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="21"
      height="21"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5.5 11a6.5 6.5 0 0 0 13 0" />
      <path d="M12 17.5V21" />
      <path d="M8.5 21h7" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m6 6 12 12" />
      <path d="m18 6-12 12" />
    </svg>
  );
}

/* =========================================================
   STAR SEARCH COMPONENT
========================================================= */

function Search({
  value,
  defaultValue = "",
  placeholder = "Search on STAR",
  onChange,
  onSubmit,
  onVoiceSearch,
  autoFocus = false,
  showVoice = true,
  className = "",
}) {
  const isControlled = value !== undefined;

  const [internalValue, setInternalValue] =
    useState(defaultValue);

  const [listening, setListening] =
    useState(false);

  const inputRef = useRef(null);
  const recognitionRef = useRef(null);

  const searchValue = isControlled
    ? String(value ?? "")
    : internalValue;

  /* =======================================================
     CHANGE
  ======================================================= */

  const updateValue = (nextValue) => {
    if (!isControlled) {
      setInternalValue(nextValue);
    }

    onChange?.(nextValue);
  };

  /* =======================================================
     SUBMIT
  ======================================================= */

  const handleSubmit = (event) => {
    event.preventDefault();

    const query = searchValue.trim();

    if (!query) {
      inputRef.current?.focus();
      return;
    }

    /*
     * Parent callback.
     */
    onSubmit?.(query);

    /*
     * Global STAR search event.
     *
     * This keeps the component compatible
     * with the existing STAR application.
     */
    window.dispatchEvent(
      new CustomEvent("star:search", {
        detail: {
          query,
        },
      })
    );
  };

  /* =======================================================
     CLEAR
  ======================================================= */

  const handleClear = () => {
    updateValue("");

    window.setTimeout(() => {
      inputRef.current?.focus();
    }, 0);
  };

  /* =======================================================
     VOICE SEARCH
  ======================================================= */

  const handleVoiceSearch = () => {
    /*
     * Allow parent to provide its own
     * voice-search implementation.
     */
    if (onVoiceSearch) {
      onVoiceSearch();
      return;
    }

    const SpeechRecognition =
      window.SpeechRecognition ||
      window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      inputRef.current?.focus();
      return;
    }

    if (listening) {
      recognitionRef.current?.stop();
      return;
    }

    const recognition =
      new SpeechRecognition();

    recognition.lang =
      navigator.language || "en-US";

    recognition.interimResults = false;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      setListening(true);
    };

    recognition.onresult = (event) => {
      const transcript =
        event.results?.[0]?.[0]?.transcript || "";

      const nextValue =
        transcript.trim();

      if (!nextValue) {
        return;
      }

      updateValue(nextValue);

      /*
       * Voice search behaves like
       * a normal STAR search.
       */
      onSubmit?.(nextValue);

      window.dispatchEvent(
        new CustomEvent("star:search", {
          detail: {
            query: nextValue,
          },
        })
      );
    };

    recognition.onerror = () => {
      setListening(false);
    };

    recognition.onend = () => {
      setListening(false);
    };

    recognitionRef.current = recognition;

    try {
      recognition.start();
    } catch (error) {
      console.error(
        "STAR voice search error:",
        error
      );

      setListening(false);
    }
  };

  /* =======================================================
     AUTO FOCUS
  ======================================================= */

  useEffect(() => {
    if (!autoFocus) {
      return;
    }

    inputRef.current?.focus();
  }, [autoFocus]);

  /* =======================================================
     CLEANUP
  ======================================================= */

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  /* =======================================================
     RENDER
  ======================================================= */

  return (
    <form
      className={`star-search-component ${className}`}
      onSubmit={handleSubmit}
      role="search"
    >
      <div className="star-search-box">

        <input
          ref={inputRef}
          type="search"
          value={searchValue}
          onChange={(event) =>
            updateValue(event.target.value)
          }
          placeholder={placeholder}
          aria-label="Search on STAR"
          autoComplete="off"
          spellCheck="false"
        />

        {searchValue && (
          <button
            type="button"
            className="star-search-component-clear"
            aria-label="Clear search"
            onClick={handleClear}
          >
            <CloseIcon />
          </button>
        )}

        <button
          type="submit"
          className="star-search-component-submit"
          aria-label="Search"
        >
          <SearchIcon />
        </button>

      </div>

      {showVoice && (
        <button
          type="button"
          className={`star-search-component-mic ${
            listening ? "is-listening" : ""
          }`}
          aria-label={
            listening
              ? "Stop voice search"
              : "Voice search"
          }
          aria-pressed={listening}
          onClick={handleVoiceSearch}
        >
          <MicIcon />
        </button>
      )}

    </form>
  );
}

export default Search;
