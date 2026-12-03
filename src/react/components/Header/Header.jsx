
import {
  useEffect,
  useRef,
  useState,
} from "react";

import "./Header.css";

import { supabase } from "../../../supabase.js";

import {
  fetchProfileForCurrentUser,
  fetchSearchSuggestions,
  fetchTrendingSearchSuggestions,
  getRecentSearches,
  saveRecentSearch,
  removeRecentSearch,
  clearRecentSearches,
} from "../../../lib/starData.js";

/* =========================================================
   USER PROFILE HELPERS
========================================================= */

function getInitial(name = "") {
  const cleanName = String(name || "").trim();

  return cleanName
    ? cleanName.charAt(0).toUpperCase()
    : "?";
}

function getUserName(user, profile) {
  const metadata = user?.user_metadata || {};

  return (
    profile?.name ||
    metadata.full_name ||
    metadata.name ||
    metadata.display_name ||
    metadata.user_name ||
    user?.email?.split("@")[0] ||
    "STAR User"
  );
}

function getUserAvatar(user, profile) {
  const metadata = user?.user_metadata || {};

  return (
    profile?.avatar ||
    metadata.avatar_url ||
    metadata.avatar ||
    metadata.picture ||
    metadata.photo_url ||
    ""
  );
}

function getUserEmail(user) {
  return user?.email || "Signed in";
}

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

function BellIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="22"
      height="22"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
      <path d="M10 21h4" />
    </svg>
  );
}

function MenuIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="23"
      height="23"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4 7h16" />
      <path d="M4 12h16" />
      <path d="M4 17h16" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="19"
      height="19"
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

function ChevronIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="17"
      height="17"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m7 10 5 5 5-5" />
    </svg>
  );
}

function UserIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="19"
      height="19"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="8" r="3.5" />
      <path d="M5 20c.8-3.5 3.1-5.5 7-5.5s6.2 2 7 5.5" />
    </svg>
  );
}

function SettingsIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="19"
      height="19"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-1.8 1.8-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5v.1h-2.5v-.1a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1-1.8-1.8.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H6.5v-2.5h.1a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.9l-.1-.1 1.8-1.8.1.1a1.7 1.7 0 0 0 1.9.3 1.7 1.7 0 0 0 1.9-0.3 1.7 1.7 0 0 0 1-1.5V4.5h2.5v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1 1.8 1.8-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 .3 1.9 1.7 1.7 0 0 0 1.5 1h.1V13h-.1a1.7 1.7 0 0 0-1.5 1Z" />
    </svg>
  );
}

function PlusIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="19"
      height="19"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 5v14" />
      <path d="M5 12h14" />
    </svg>
  );
}

function HistoryIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3 12a9 9 0 1 0 3-6.7" />
      <path d="M3 4v5h5" />
      <path d="M12 7v5l3 2" />
    </svg>
  );
}

function TrendingIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M13 3s1 4-2 7c-2 2-4 1-4 4a5 5 0 0 0 10 0c0-3-2-5-4-7 0 2-1 3-2 4" />
    </svg>
  );
}

/* =========================================================
   HEADER
========================================================= */

function Header({
  onMenuClick,
  isHomePage = false,
}) {
  const [isHomeHeaderSticky, setIsHomeHeaderSticky] =
    useState(false);

  const [searchOpen, setSearchOpen] =
    useState(false);

  const [searchValue, setSearchValue] =
    useState("");

  const [searchSuggestions, setSearchSuggestions] =
    useState([]);

  const [trendingSuggestions, setTrendingSuggestions] =
    useState([]);

  const [recentSearches, setRecentSearches] =
    useState([]);

  const [suggestionsLoading, setSuggestionsLoading] =
    useState(false);

  const [trendingLoading, setTrendingLoading] =
    useState(false);

  const [notificationsOpen, setNotificationsOpen] =
    useState(false);

  const [profileOpen, setProfileOpen] =
    useState(false);

  const [listening, setListening] =
    useState(false);

  const [voiceError, setVoiceError] =
    useState("");

  const [unreadNotificationCount, setUnreadNotificationCount] =
    useState(0);

  const [isLoggedIn, setIsLoggedIn] =
    useState(false);

  const [currentUser, setCurrentUser] =
    useState(null);

  const [currentProfile, setCurrentProfile] =
    useState(null);

  const [avatarFailed, setAvatarFailed] =
    useState(false);

  const [selectedSuggestionIndex, setSelectedSuggestionIndex] =
    useState(-1);

  const searchInputRef = useRef(null);
  const recognitionRef = useRef(null);
  const searchWrapperRef = useRef(null);
  const trendingRequestRef = useRef(0);
  const authRequestRef = useRef(0);

  /* =======================================================
     DERIVED USER DETAILS
  ======================================================= */

  const displayName = currentUser
    ? getUserName(currentUser, currentProfile)
    : "Guest User";

  const displayAvatar = currentUser
    ? getUserAvatar(currentUser, currentProfile)
    : "";

  const displayEmail = currentUser
    ? getUserEmail(currentUser)
    : "Not signed in";

  const displayInitial = currentUser
    ? getInitial(displayName)
    : "?";

  useEffect(() => {
    setAvatarFailed(false);
  }, [displayAvatar, currentUser?.id]);

  /* =======================================================
     HOME HEADER POSITION
  ======================================================= */

  useEffect(() => {
    if (!isHomePage) {
      setIsHomeHeaderSticky(false);
      return undefined;
    }

    const updateHomeHeaderPosition = () => {
      const hero = document.querySelector(
        ".star-home-banner-primary"
      );

      const heroBottom = hero
        ? hero.getBoundingClientRect().bottom
        : window.innerHeight;

      const headerHeight =
        document.querySelector(".star-header")?.offsetHeight || 72;

      setIsHomeHeaderSticky(heroBottom <= headerHeight);
    };

    updateHomeHeaderPosition();

    window.addEventListener(
      "scroll",
      updateHomeHeaderPosition,
      { passive: true }
    );

    window.addEventListener(
      "resize",
      updateHomeHeaderPosition
    );

    return () => {
      window.removeEventListener(
        "scroll",
        updateHomeHeaderPosition
      );

      window.removeEventListener(
        "resize",
        updateHomeHeaderPosition
      );
    };
  }, [isHomePage]);

  /* =======================================================
     MODERATION STATUS CHECK
     Uses the database helper already created in Supabase.
     A blocked user is displayed as signed out in the Header.
     The Supabase session is intentionally not deleted.
  ======================================================= */

  const checkModerationStatus = async () => {
    const { data, error } = await supabase.rpc(
      "is_user_moderation_blocked"
    );

    if (error) {
      throw error;
    }

    return data === true;
  };

  /* =======================================================
     AUTH SESSION + REAL PROFILE + MODERATION
  ======================================================= */

  useEffect(() => {
    let isMounted = true;

    const loadAuthenticatedProfile = async (
      expectedUserId = null
    ) => {
      const requestId = ++authRequestRef.current;

      try {
        const {
          data: { user },
          error: userError,
        } = await supabase.auth.getUser();

        if (!isMounted || requestId !== authRequestRef.current) {
          return;
        }

        if (userError) {
          throw userError;
        }

        if (!user) {
          setCurrentUser(null);
          setCurrentProfile(null);
          setIsLoggedIn(false);
          setAvatarFailed(false);
          return;
        }

        if (
          expectedUserId &&
          user.id !== expectedUserId
        ) {
          return;
        }

        /*
         * Check moderation before exposing account actions.
         */

        let isBlocked = false;

        try {
          isBlocked = await checkModerationStatus();
        } catch (moderationError) {
          console.error(
            "STAR moderation status lookup error:",
            moderationError
          );

          /*
           * Database RLS policies remain the security layer
           * if this display check cannot be completed.
           */
        }

        if (!isMounted || requestId !== authRequestRef.current) {
          return;
        }

        if (isBlocked) {
          setCurrentUser(null);
          setCurrentProfile(null);
          setIsLoggedIn(false);
          setAvatarFailed(false);
          setProfileOpen(false);
          return;
        }

        setCurrentUser(user);
        setIsLoggedIn(true);

        let profile = null;

        try {
          profile = await fetchProfileForCurrentUser();
        } catch (profileError) {
          console.warn(
            "STAR profile loading error:",
            profileError
          );
        }

        if (!isMounted || requestId !== authRequestRef.current) {
          return;
        }

        const {
          data: { user: latestUser },
          error: latestUserError,
        } = await supabase.auth.getUser();

        if (
          latestUserError ||
          !latestUser ||
          latestUser.id !== user.id ||
          requestId !== authRequestRef.current
        ) {
          return;
        }

        /*
         * Check moderation again in case status changed
         * while the profile was loading.
         */

        try {
          const blockedAgain = await checkModerationStatus();

          if (
            !isMounted ||
            requestId !== authRequestRef.current
          ) {
            return;
          }

          if (blockedAgain) {
            setCurrentUser(null);
            setCurrentProfile(null);
            setIsLoggedIn(false);
            setAvatarFailed(false);
            setProfileOpen(false);
            return;
          }
        } catch (moderationError) {
          console.warn(
            "STAR final moderation check error:",
            moderationError
          );
        }

        setCurrentUser(latestUser);
        setCurrentProfile(profile || null);
        setIsLoggedIn(true);
      } catch (error) {
        if (!isMounted || requestId !== authRequestRef.current) {
          return;
        }

        console.error(
          "STAR authenticated profile lookup error:",
          error
        );

        try {
          const {
            data: { user },
          } = await supabase.auth.getUser();

          if (
            !isMounted ||
            requestId !== authRequestRef.current ||
            !user
          ) {
            return;
          }

          let isBlocked = false;

          try {
            isBlocked = await checkModerationStatus();
          } catch (moderationError) {
            console.warn(
              "STAR moderation fallback check error:",
              moderationError
            );
          }

          if (
            !isMounted ||
            requestId !== authRequestRef.current
          ) {
            return;
          }

          if (isBlocked) {
            setCurrentUser(null);
            setCurrentProfile(null);
            setIsLoggedIn(false);
            setProfileOpen(false);
            return;
          }

          setCurrentUser(user);
          setCurrentProfile(null);
          setIsLoggedIn(true);
        } catch (fallbackError) {
          console.warn(
            "STAR user fallback lookup error:",
            fallbackError
          );
        }
      }
    };

    const syncInitialSession = async () => {
      try {
        const {
          data: { session },
          error,
        } = await supabase.auth.getSession();

        if (!isMounted) {
          return;
        }

        if (error) {
          console.error(
            "STAR session lookup error:",
            error
          );
        }

        if (!session?.user) {
          setCurrentUser(null);
          setCurrentProfile(null);
          setIsLoggedIn(false);
          setAvatarFailed(false);
          return;
        }

        await loadAuthenticatedProfile(
          session.user.id
        );
      } catch (error) {
        if (!isMounted) return;

        console.error(
          "STAR initial session error:",
          error
        );

        setCurrentUser(null);
        setCurrentProfile(null);
        setIsLoggedIn(false);
      }
    };

    syncInitialSession();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(
      (event, session) => {
        if (
          event === "SIGNED_OUT" ||
          !session?.user
        ) {
          authRequestRef.current += 1;

          setCurrentUser(null);
          setCurrentProfile(null);
          setIsLoggedIn(false);
          setAvatarFailed(false);
          setProfileOpen(false);

          return;
        }

        if (
          event === "SIGNED_IN" ||
          event === "TOKEN_REFRESHED" ||
          event === "USER_UPDATED"
        ) {
          const userId = session.user.id;

          /*
           * Do not expose Create/Profile/Settings while
           * moderation status is being checked.
           */

          setCurrentUser(null);
          setCurrentProfile(null);
          setIsLoggedIn(false);
          setAvatarFailed(false);

          Promise.resolve().then(() => {
            if (isMounted) {
              loadAuthenticatedProfile(userId);
            }
          });
        }
      }
    );

    return () => {
      isMounted = false;
      authRequestRef.current += 1;
      subscription?.unsubscribe?.();
    };
  }, []);

  /* =======================================================
     LOAD RECENT SEARCHES
  ======================================================= */

  useEffect(() => {
    setRecentSearches(
      getRecentSearches()
    );
  }, []);

  /* =======================================================
     NOTIFICATION COUNT BRIDGE
  ======================================================= */

  useEffect(() => {
    const handleNotificationsUpdated = (event) => {
      const count = Number(event?.detail?.unreadCount);

      setUnreadNotificationCount(
        Number.isFinite(count)
          ? Math.max(0, Math.floor(count))
          : 0
      );
    };

    const handleNotificationReceived = () => {
      setUnreadNotificationCount((current) => current + 1);
    };

    window.addEventListener(
      "star:notifications-updated",
      handleNotificationsUpdated
    );

    window.addEventListener(
      "star:notification-received",
      handleNotificationReceived
    );

    return () => {
      window.removeEventListener(
        "star:notifications-updated",
        handleNotificationsUpdated
      );

      window.removeEventListener(
        "star:notification-received",
        handleNotificationReceived
      );
    };
  }, []);

  /* =======================================================
     LOAD REAL TRENDING STAR CONTENT
  ======================================================= */

  useEffect(() => {
    if (!searchOpen) {
      return undefined;
    }

    const requestId =
      ++trendingRequestRef.current;

    let cancelled = false;

    setTrendingLoading(true);

    const loadTrending = async () => {
      try {
        const results =
          await fetchTrendingSearchSuggestions(24);

        if (
          cancelled ||
          requestId !== trendingRequestRef.current
        ) {
          return;
        }

        const shuffled = [
          ...(Array.isArray(results) ? results : []),
        ];

        for (
          let i = shuffled.length - 1;
          i > 0;
          i -= 1
        ) {
          const randomIndex =
            Math.floor(Math.random() * (i + 1));

          [
            shuffled[i],
            shuffled[randomIndex],
          ] = [
            shuffled[randomIndex],
            shuffled[i],
          ];
        }

        setTrendingSuggestions(
          shuffled.slice(0, 6)
        );
      } catch (error) {
        if (!cancelled) {
          console.warn(
            "STAR trending content error:",
            error
          );

          setTrendingSuggestions([]);
        }
      } finally {
        if (!cancelled) {
          setTrendingLoading(false);
        }
      }
    };

    loadTrending();

    return () => {
      cancelled = true;
    };
  }, [searchOpen]);

  /* =======================================================
     SEARCH SUGGESTIONS
  ======================================================= */

  useEffect(() => {
    if (!searchOpen) {
      return undefined;
    }

    const query = searchValue.trim();

    if (!query) {
      setSearchSuggestions([]);
      setRecentSearches(getRecentSearches());
      setSuggestionsLoading(false);
      setSelectedSuggestionIndex(-1);

      return undefined;
    }

    let cancelled = false;

    setSuggestionsLoading(true);
    setSelectedSuggestionIndex(-1);

    const timer = window.setTimeout(
      async () => {
        try {
          const suggestions =
            await fetchSearchSuggestions(query, 8);

          if (cancelled) return;

          setSearchSuggestions(
            Array.isArray(suggestions)
              ? suggestions
              : []
          );
        } catch (error) {
          if (!cancelled) {
            console.warn(
              "STAR header suggestions error:",
              error
            );

            setSearchSuggestions([]);
          }
        } finally {
          if (!cancelled) {
            setSuggestionsLoading(false);
          }
        }
      },
      180
    );

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [searchValue, searchOpen]);

  /* =======================================================
     CLOSE SEARCH ON OUTSIDE CLICK
  ======================================================= */

  useEffect(() => {
    const handlePointerDown = (event) => {
      if (!searchWrapperRef.current) {
        return;
      }

      if (
        searchWrapperRef.current.contains(event.target)
      ) {
        return;
      }

      setSearchOpen(false);
      setSelectedSuggestionIndex(-1);
    };

    document.addEventListener(
      "mousedown",
      handlePointerDown
    );

    return () => {
      document.removeEventListener(
        "mousedown",
        handlePointerDown
      );
    };
  }, []);

  /* =======================================================
     SEARCH ITEMS FOR KEYBOARD NAVIGATION
  ======================================================= */

  const recentItems = recentSearches.map(
    (item, index) => ({
      id: `recent-${index}`,
      text: item,
      type: "recent",
    })
  );

  const trendingItems = trendingSuggestions.map(
    (item, index) => ({
      ...item,
      id: item?.id || `trending-${index}`,
      type: "trending",
    })
  );

  const keyboardItems = searchValue.trim()
    ? searchSuggestions
    : [
        ...recentItems,
        ...trendingItems,
      ];

  /* =======================================================
     SEARCH
  ======================================================= */

  const submitSearch = (value = searchValue) => {
    const query = String(value ?? "").trim();

    setNotificationsOpen(false);
    setProfileOpen(false);

    if (!query) {
      setSearchOpen(true);
      setRecentSearches(getRecentSearches());

      window.setTimeout(() => {
        searchInputRef.current?.focus();
      }, 0);

      return;
    }

    saveRecentSearch(query);

    setRecentSearches(getRecentSearches());
    setSearchSuggestions([]);
    setSelectedSuggestionIndex(-1);
    setSearchOpen(false);

    window.dispatchEvent(
      new CustomEvent("star:search", {
        detail: { query },
      })
    );

    setSearchValue(query);
  };

  const handleSearch = (event) => {
    event.preventDefault();

    if (selectedSuggestionIndex >= 0) {
      const selected =
        keyboardItems[selectedSuggestionIndex];

      if (selected?.text) {
        submitSearch(selected.text);
        return;
      }
    }

    submitSearch(searchValue);
  };

  const handleSearchButtonClick = (event) => {
    event.preventDefault();

    if (selectedSuggestionIndex >= 0) {
      const selected =
        keyboardItems[selectedSuggestionIndex];

      if (selected?.text) {
        submitSearch(selected.text);
        return;
      }
    }

    submitSearch(searchValue);
  };

  const clearSearch = () => {
    setSearchValue("");
    setSearchSuggestions([]);
    setSelectedSuggestionIndex(-1);
    setSearchOpen(true);
    setRecentSearches(getRecentSearches());

    window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 0);
  };

  /* =======================================================
     SUGGESTION CLICK
  ======================================================= */

  const handleSuggestionClick = (suggestion) => {
    const query = String(
      suggestion?.text || ""
    ).trim();

    if (!query) return;

    submitSearch(query);
  };

  /* =======================================================
     REMOVE RECENT SEARCH
  ======================================================= */

  const handleRecentSearchRemove = (
    event,
    query
  ) => {
    event.stopPropagation();

    const next = removeRecentSearch(query);

    setRecentSearches(next);
    setSelectedSuggestionIndex(-1);
  };

  /* =======================================================
     SEARCH KEYBOARD NAVIGATION
  ======================================================= */

  const handleSearchKeyDown = (event) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();

      if (!keyboardItems.length) return;

      setSelectedSuggestionIndex((current) =>
        current >= keyboardItems.length - 1
          ? 0
          : current + 1
      );

      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();

      if (!keyboardItems.length) return;

      setSelectedSuggestionIndex((current) =>
        current <= 0
          ? keyboardItems.length - 1
          : current - 1
      );

      return;
    }

    if (event.key === "Enter") {
      if (selectedSuggestionIndex >= 0) {
        event.preventDefault();

        const selected =
          keyboardItems[selectedSuggestionIndex];

        if (selected?.text) {
          submitSearch(selected.text);
        }
      }

      return;
    }

    if (event.key === "Escape") {
      event.preventDefault();

      setSearchOpen(false);
      setSelectedSuggestionIndex(-1);
    }
  };

  /* =======================================================
     VOICE SEARCH
  ======================================================= */

  const handleVoiceSearch = () => {
    const SpeechRecognition =
      window.SpeechRecognition ||
      window.webkitSpeechRecognition;

    setVoiceError("");

    if (!window.isSecureContext) {
      setVoiceError("Voice search requires HTTPS or localhost.");
      setSearchOpen(true);

      window.setTimeout(() => {
        searchInputRef.current?.focus();
      }, 50);

      return;
    }

    if (!SpeechRecognition) {
      setVoiceError("Voice search is not supported in this browser. Try Chrome or Edge.");
      setSearchOpen(true);

      window.setTimeout(() => {
        searchInputRef.current?.focus();
      }, 50);

      return;
    }

    if (listening) {
      try {
        recognitionRef.current?.stop();
      } catch (error) {
        console.warn("STAR voice search stop error:", error);
        setListening(false);
      }

      return;
    }

    const recognition = new SpeechRecognition();

    recognition.lang =
      document.documentElement.lang ||
      navigator.language ||
      "en-US";

    recognition.interimResults = false;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      setListening(true);
      setSearchOpen(true);
      setVoiceError("");
    };

    recognition.onresult = (event) => {
      const transcript =
        event.results?.[0]?.[0]?.transcript || "";

      const query = transcript.trim();

      if (query) {
        setSearchValue(query);
        submitSearch(query);
      }
    };

    recognition.onerror = (event) => {
      const messages = {
        "not-allowed": "Microphone access is blocked. Allow microphone access in your browser settings.",
        "service-not-allowed": "Your browser has blocked voice recognition.",
        "audio-capture": "No microphone was found. Connect or enable a microphone.",
        "no-speech": "No speech was detected. Please try again.",
        network: "Voice recognition could not connect. Check your internet connection.",
        aborted: "Voice search was cancelled.",
      };

      setVoiceError(
        messages[event?.error] ||
        "Voice search could not start. Please try again."
      );

      setListening(false);
    };

    recognition.onend = () => {
      setListening(false);
      recognitionRef.current = null;
    };

    recognitionRef.current = recognition;

    try {
      recognition.start();
    } catch (error) {
      console.error(
        "STAR voice recognition start error:",
        error
      );

      setVoiceError(
        "Could not start the microphone. Please try again."
      );

      setListening(false);
      recognitionRef.current = null;
    }
  };

  /* =======================================================
     SIGN IN
  ======================================================= */

  const openSignIn = () => {
    setNotificationsOpen(false);
    setProfileOpen(false);
    setSearchOpen(false);

    window.dispatchEvent(
      new CustomEvent("star:open-auth")
    );
  };

  /* =======================================================
     CREATE
  ======================================================= */

  const openCreate = () => {
    if (!isLoggedIn) {
      openSignIn();
      return;
    }

    setNotificationsOpen(false);
    setProfileOpen(false);
    setSearchOpen(false);

    window.dispatchEvent(
      new CustomEvent("star:open-create")
    );
  };

  /* =======================================================
     NOTIFICATIONS
  ======================================================= */

  const toggleNotifications = () => {
    setNotificationsOpen((current) => !current);

    setProfileOpen(false);
    setSearchOpen(false);
  };

  const openNotificationsPage = () => {
    setNotificationsOpen(false);
    setProfileOpen(false);

    window.dispatchEvent(
      new CustomEvent("star:open-notifications")
    );
  };

  /* =======================================================
     PROFILE
  ======================================================= */

  const toggleProfile = () => {
    setProfileOpen((current) => !current);

    setNotificationsOpen(false);
    setSearchOpen(false);
  };

  const openProfilePage = () => {
    if (!isLoggedIn) {
      openSignIn();
      return;
    }

    setProfileOpen(false);
    setNotificationsOpen(false);

    window.dispatchEvent(
      new CustomEvent("star:open-profile")
    );
  };

  /* =======================================================
     SETTINGS
  ======================================================= */

  const openSettingsPage = () => {
    if (!isLoggedIn) {
      openSignIn();
      return;
    }

    setProfileOpen(false);
    setNotificationsOpen(false);

    window.dispatchEvent(
      new CustomEvent("star:open-settings")
    );
  };

  /* =======================================================
     MOBILE SEARCH
  ======================================================= */

  const openMobileSearch = () => {
    setSearchOpen(true);
    setRecentSearches(getRecentSearches());

    window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 50);
  };

  /* =======================================================
     ESCAPE
  ======================================================= */

  useEffect(() => {
    const handleEscape = (event) => {
      if (event.key !== "Escape") {
        return;
      }

      setNotificationsOpen(false);
      setProfileOpen(false);
      setSearchOpen(false);
      setSelectedSuggestionIndex(-1);

      if (recognitionRef.current) {
        recognitionRef.current.stop();
      }
    };

    document.addEventListener(
      "keydown",
      handleEscape
    );

    return () => {
      document.removeEventListener(
        "keydown",
        handleEscape
      );
    };
  }, []);

  /* =======================================================
     CLEANUP VOICE SEARCH
  ======================================================= */

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        recognitionRef.current.stop();
      }
    };
  }, []);

  /* =======================================================
     AUTH LOGOUT EVENT
  ======================================================= */

  useEffect(() => {
    const handleAuthLogout = () => {
      authRequestRef.current += 1;

      setCurrentUser(null);
      setCurrentProfile(null);
      setIsLoggedIn(false);
      setAvatarFailed(false);
      setProfileOpen(false);
    };

    window.addEventListener(
      "star:auth-logout",
      handleAuthLogout
    );

    return () => {
      window.removeEventListener(
        "star:auth-logout",
        handleAuthLogout
      );
    };
  }, []);

  /* =======================================================
     LOGOUT
  ======================================================= */

  const handleLogout = async () => {
    setProfileOpen(false);

    try {
      const { error } =
        await supabase.auth.signOut();

      if (error) {
        throw error;
      }

      authRequestRef.current += 1;

      setCurrentUser(null);
      setCurrentProfile(null);
      setIsLoggedIn(false);
      setAvatarFailed(false);

      window.dispatchEvent(
        new CustomEvent("star:auth-logout")
      );
    } catch (error) {
      console.error(
        "STAR logout error:",
        error
      );
    }
  };

  /* =======================================================
     SEARCH DROPDOWN
  ======================================================= */

  const showDropdown = searchOpen;
  const showRecent = !searchValue.trim();

  /* =======================================================
     USER AVATAR
  ======================================================= */

  const renderAvatar = (className) => {
    if (displayAvatar && !avatarFailed) {
      return (
        <img
          key={displayAvatar}
          className={`${className}-image`}
          src={displayAvatar}
          alt={`${displayName} profile`}
          referrerPolicy="no-referrer"
          onError={() => {
            setAvatarFailed(true);
          }}
        />
      );
    }

    return (
      <span className={`${className}-initial`}>
        {displayInitial}
      </span>
    );
  };

  /* =======================================================
     HEADER UI
  ======================================================= */

  return (
    <header
      className={`star-header ${
        isHomePage
          ? `star-header-home-overlay ${
              isHomeHeaderSticky ? "is-sticky" : ""
            }`
          : ""
      }`}
    >
      <div className="star-header-left">
        <button
          type="button"
          className="star-menu-btn"
          aria-label="Open menu"
          onClick={onMenuClick}
        >
          <MenuIcon />
        </button>

        <button
          type="button"
          className="star-brand"
          aria-label="STAR Home"
          onClick={() => {
            window.dispatchEvent(
              new CustomEvent("star:go-home")
            );

            window.scrollTo({
              top: 0,
              behavior: "smooth",
            });
          }}
        >
          <span className="star-brand-mark" aria-hidden="true">
            <span className="star-brand-star">★</span>
          </span>

          <span className="star-brand-text">
            STAR
          </span>
        </button>
      </div>

      {/* SEARCH */}

      <div
        ref={searchWrapperRef}
        className={`star-search-wrapper ${
          searchOpen ? "is-open" : ""
        }`}
      >
        <form
          className={`star-search ${
            searchOpen ? "is-open" : ""
          }`}
          onSubmit={handleSearch}
        >
          <input
            ref={searchInputRef}
            type="search"
            value={searchValue}
            onFocus={() => {
              setSearchOpen(true);
              setRecentSearches(getRecentSearches());
            }}
            onChange={(event) => {
              setSearchValue(event.target.value);
              setSearchOpen(true);
              setSelectedSuggestionIndex(-1);
            }}
            onKeyDown={handleSearchKeyDown}
            placeholder="Search on STAR"
            aria-label="Search on STAR"
            aria-expanded={showDropdown}
            aria-autocomplete="list"
          />

          {searchValue && (
            <button
              type="button"
              className="star-search-clear"
              aria-label="Clear search"
              onClick={clearSearch}
            >
              <CloseIcon />
            </button>
          )}

          <button
            type="submit"
            className="star-search-btn"
            aria-label="Search"
            onClick={handleSearchButtonClick}
          >
            <SearchIcon />
          </button>
        </form>

        {showDropdown && (
          <div
            className="star-search-suggestions"
            role="listbox"
          >
            {showRecent &&
              recentSearches.length > 0 && (
                <div className="star-suggestion-section">
                  <div className="star-suggestion-heading">
                    <div className="star-suggestion-heading-title">
                      <HistoryIcon />
                      <span>Recent searches</span>
                    </div>

                    <button
                      type="button"
                      onMouseDown={(event) =>
                        event.preventDefault()
                      }
                      onClick={() => {
                        clearRecentSearches();
                        setRecentSearches([]);
                        setSelectedSuggestionIndex(-1);
                      }}
                    >
                      Clear all
                    </button>
                  </div>

                  {recentSearches.map((item, index) => (
                    <button
                      key={`recent-${item}-${index}`}
                      type="button"
                      className={`star-suggestion-item ${
                        selectedSuggestionIndex === index
                          ? "is-selected"
                          : ""
                      }`}
                      onMouseDown={(event) =>
                        event.preventDefault()
                      }
                      onClick={() =>
                        handleSuggestionClick({
                          text: item,
                          type: "recent",
                        })
                      }
                    >
                      <span className="star-suggestion-icon">
                        <HistoryIcon />
                      </span>

                      <span className="star-suggestion-text">
                        {item}
                      </span>

                      <span
                        className="star-suggestion-remove"
                        onMouseDown={(event) =>
                          event.preventDefault()
                        }
                        onClick={(event) =>
                          handleRecentSearchRemove(
                            event,
                            item
                          )
                        }
                        role="button"
                        tabIndex={0}
                        aria-label={`Remove ${item}`}
                      >
                        ×
                      </span>
                    </button>
                  ))}
                </div>
              )}

            {showRecent && (
              <div className="star-suggestion-section">
                <div className="star-suggestion-heading">
                  <div className="star-suggestion-heading-title">
                    <TrendingIcon />
                    <span>Trending on STAR</span>
                  </div>
                </div>

                {trendingLoading ? (
                  <div className="star-suggestion-loading">
                    <span />
                    Finding trending STAR content...
                  </div>
                ) : trendingSuggestions.length > 0 ? (
                  trendingSuggestions.map(
                    (suggestion, index) => {
                      const actualIndex =
                        recentItems.length + index;

                      return (
                        <button
                          key={`${suggestion.id}-${index}`}
                          type="button"
                          className={`star-suggestion-item ${
                            selectedSuggestionIndex === actualIndex
                              ? "is-selected"
                              : ""
                          }`}
                          onMouseDown={(event) =>
                            event.preventDefault()
                          }
                          onClick={() =>
                            handleSuggestionClick(suggestion)
                          }
                        >
                          <span className="star-suggestion-icon">
                            <TrendingIcon />
                          </span>

                          <span className="star-suggestion-text">
                            {suggestion.text}
                          </span>
                        </button>
                      );
                    }
                  )
                ) : (
                  <div className="star-trending-empty">
                    No trending STAR content yet.
                  </div>
                )}
              </div>
            )}

            {!showRecent && (
              <div className="star-suggestion-section">
                <div className="star-suggestion-heading">
                  <div className="star-suggestion-heading-title">
                    <SearchIcon />
                    <span>Suggestions</span>
                  </div>
                </div>

                {suggestionsLoading ? (
                  <div className="star-suggestion-loading">
                    <span />
                    Finding on STAR...
                  </div>
                ) : searchSuggestions.length > 0 ? (
                  searchSuggestions.map(
                    (suggestion, index) => (
                      <button
                        key={`${suggestion.id}-${index}`}
                        type="button"
                        className={`star-suggestion-item ${
                          selectedSuggestionIndex === index
                            ? "is-selected"
                            : ""
                        }`}
                        onMouseDown={(event) =>
                          event.preventDefault()
                        }
                        onClick={() =>
                          handleSuggestionClick(suggestion)
                        }
                      >
                        <span className="star-suggestion-icon">
                          <SearchIcon />
                        </span>

                        <span className="star-suggestion-text">
                          {suggestion.text}
                        </span>
                      </button>
                    )
                  )
                ) : (
                  <div className="star-trending-empty">
                    No matching STAR content found.
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* VOICE SEARCH */}

      <button
        type="button"
        className={`star-voice-btn ${
          listening ? "is-listening" : ""
        }`}
        aria-label={
          listening
            ? "Stop voice search"
            : "Voice search"
        }
        aria-pressed={listening}
        aria-describedby={
          voiceError ? "star-voice-status" : undefined
        }
        title={
          voiceError ||
          (listening
            ? "Listening… click to stop"
            : "Voice search")
        }
        onClick={handleVoiceSearch}
      >
        <MicIcon />
      </button>

      {voiceError && (
        <span
          id="star-voice-status"
          className="star-visually-hidden"
          role="status"
        >
          {voiceError}
        </span>
      )}

      {/* RIGHT ACTIONS */}

      <div className="star-header-actions">
        <button
          type="button"
          className="star-mobile-search"
          aria-label="Open search"
          onClick={openMobileSearch}
        >
          <SearchIcon />
        </button>

        {isLoggedIn ? (
          <button
            type="button"
            className="star-create-btn"
            aria-label="Create"
            onClick={openCreate}
          >
            <PlusIcon />
            <span>Create</span>
          </button>
        ) : (
          <button
            type="button"
            className="star-signin-btn"
            onClick={openSignIn}
          >
            Sign In
          </button>
        )}

        {/* NOTIFICATIONS */}

        <div className="star-notification-wrapper">
          <button
            type="button"
            className="star-action-btn"
            aria-label={
              unreadNotificationCount > 0
                ? `Notifications, ${unreadNotificationCount} unread`
                : "Notifications"
            }
            aria-expanded={notificationsOpen}
            onClick={toggleNotifications}
          >
            <BellIcon />

            {unreadNotificationCount > 0 && (
              <span
                className="star-notification-dot"
                aria-hidden="true"
              />
            )}
          </button>

          {notificationsOpen && (
            <div
              className="star-notification-panel"
              role="dialog"
              aria-label="Notifications"
            >
              <div className="star-notification-header">
                <div>
                  <strong>Notifications</strong>
                  <span>STAR activity</span>
                </div>

                <button
                  type="button"
                  aria-label="Close notifications"
                  onClick={() =>
                    setNotificationsOpen(false)
                  }
                >
                  <CloseIcon />
                </button>
              </div>

              <div className="star-notification-empty">
                <div className="star-notification-empty-icon">
                  <BellIcon />
                </div>

                <strong>No notifications yet</strong>

                <p>
                  New activity from channels, comments
                  and STAR will appear here.
                </p>
              </div>

              <button
                type="button"
                className="star-notification-view-all"
                onClick={openNotificationsPage}
              >
                View all notifications
              </button>
            </div>
          )}
        </div>

        {/* PROFILE */}

        <div className="star-profile-wrapper">
          <button
            type="button"
            className="star-profile-btn"
            aria-label={
              isLoggedIn
                ? `Open ${displayName} account menu`
                : "Open account menu"
            }
            aria-expanded={profileOpen}
            onClick={toggleProfile}
          >
            {renderAvatar("star-profile-btn")}
          </button>

          {profileOpen && (
            <div
              className="star-profile-panel"
              role="menu"
            >
              <div className="star-profile-summary">
                <div className="star-profile-large">
                  {renderAvatar("star-profile-large")}
                </div>

                <div className="star-profile-user">
                  <strong>{displayName}</strong>
                  <span>{displayEmail}</span>
                </div>
              </div>

              <div className="star-profile-divider" />

              {!isLoggedIn && (
                <button
                  type="button"
                  className="star-profile-item"
                  onClick={openSignIn}
                >
                  <UserIcon />
                  <span>Sign In</span>
                </button>
              )}

              {isLoggedIn && (
                <>
                  <button
                    type="button"
                    className="star-profile-item"
                    onClick={openProfilePage}
                  >
                    <UserIcon />
                    <span>Your profile</span>
                  </button>

                  <button
                    type="button"
                    className="star-profile-item"
                    onClick={openSettingsPage}
                  >
                    <SettingsIcon />
                    <span>Settings</span>
                  </button>

                  <div className="star-profile-divider" />

                  <button
                    type="button"
                    className="star-profile-item star-profile-account"
                  >
                    <span>Account</span>
                    <ChevronIcon />
                  </button>

                  <button
                    type="button"
                    className="star-profile-item"
                    onClick={handleLogout}
                  >
                    <span>Log Out</span>
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

export default Header;
