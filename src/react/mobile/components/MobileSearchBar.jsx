import { useId, useRef, useState } from "react";
import "./MobileSearchBar.css";

function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 5 5" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 6l12 12" />
      <path d="M18 6L6 18" />
    </svg>
  );
}

function MicIcon() {
  return (
    <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3Z" />
      <path d="M5 11a7 7 0 0 0 14 0" />
      <path d="M12 18v3" />
      <path d="M9 21h6" />
    </svg>
  );
}

export default function MobileSearchBar({
  value = "",
  onChange,
  onSubmit,
  onClear,
  onFocus,
  placeholder = "Search videos, creators…",
  showVoice = true,
  showSearchButton = true,
  showLeadingIcon = true,
}) {
  const inputId = useId();
  const recognitionRef = useRef(null);
  const [listening, setListening] = useState(false);
  const [unsupported, setUnsupported] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");

  const handleSubmit = (event) => {
    event.preventDefault();
    if (typeof onSubmit === "function") {
      onSubmit(value);
    }
  };

  const stopVoiceSearch = () => {
    recognitionRef.current?.stop();
    setListening(false);
  };

  const handleVoiceSearch = async () => {
    const SpeechRecognition =
      window.SpeechRecognition ||
      window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setUnsupported(true);
      setStatusMessage("Voice search is not supported in this browser.");
      return;
    }

    if (listening) {
      stopVoiceSearch();
      return;
    }

    try {
      if (navigator.mediaDevices?.getUserMedia) {
        await navigator.mediaDevices.getUserMedia({ audio: true });
      }
    } catch (error) {
      console.warn("STAR mobile voice search permission denied:", error);
      setUnsupported(true);
      setStatusMessage("Microphone access was denied. Please allow mic access and try again.");
      return;
    }

    setUnsupported(false);
    setStatusMessage("");

    const recognition = new SpeechRecognition();
    recognition.lang = navigator.language || "en-US";
    recognition.interimResults = false;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      setListening(true);
    };

    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || "";
      const nextValue = transcript.trim();

      if (!nextValue) {
        return;
      }

      if (typeof onChange === "function") {
        onChange(nextValue);
      }

      if (typeof onSubmit === "function") {
        onSubmit(nextValue);
      }
    };

    recognition.onerror = (event) => {
      console.warn("STAR mobile voice search error:", event?.error || event);
      setListening(false);
      setStatusMessage("Voice search could not hear your input. Please try again.");
    };

    recognition.onend = () => {
      setListening(false);
    };

    recognitionRef.current = recognition;

    try {
      recognition.start();
    } catch (error) {
      console.error("STAR mobile voice search start failed:", error);
      setListening(false);
      setStatusMessage("Voice search is unavailable right now.");
    }
  };

  return (
    <form className="mobile-search-bar" onSubmit={handleSubmit}>
      {showLeadingIcon ? (
        <label htmlFor={inputId} className="mobile-search-label" aria-label="Search STAR">
          <SearchIcon />
        </label>
      ) : null}

      <input
        id={inputId}
        type="search"
        aria-label="Search STAR"
        value={value}
        onChange={(event) => {
          if (typeof onChange === "function") onChange(event.target.value);
        }}
        onFocus={onFocus}
        placeholder={placeholder}
        autoComplete="off"
        spellCheck={false}
      />

      {showSearchButton ? (
        <button type="submit" className="mobile-search-submit" aria-label="Search">
          <SearchIcon />
        </button>
      ) : null}

      {showVoice ? (
        <button
          type="button"
          className={`mobile-search-voice ${listening ? "is-listening" : ""} ${unsupported ? "is-unsupported" : ""}`}
          aria-label={listening ? "Stop voice search" : "Voice search"}
          aria-pressed={listening}
          onClick={handleVoiceSearch}
        >
          <MicIcon />
        </button>
      ) : null}

      {value ? (
        <button
          type="button"
          className="mobile-search-clear"
          onClick={() => {
            if (typeof onClear === "function") onClear();
          }}
          aria-label="Clear search"
        >
          <CloseIcon />
        </button>
      ) : null}

      {statusMessage ? (
        <span className="mobile-search-status" aria-live="polite">{statusMessage}</span>
      ) : null}
    </form>
  );
}
