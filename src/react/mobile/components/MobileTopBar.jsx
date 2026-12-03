import { useEffect, useState } from "react";
import { fetchProfileForCurrentUser } from "../../../lib/starData.js";
import { supabase } from "../../../supabase.js";
import MobileSearchBar from "./MobileSearchBar.jsx";
import "./MobileTopBar.css";

function BellIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
      <path d="M10 21h4" />
    </svg>
  );
}

function UserIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="8" r="3.5" />
      <path d="M5 20c.8-3.5 3.1-5.5 7-5.5s6.2 2 7 5.5" />
    </svg>
  );
}

export default function MobileTopBar({ currentPage, onNavigate, onMenuClick }) {
  const [query, setQuery] = useState("");
  const [profile, setProfile] = useState(null);
  const [avatarFailed, setAvatarFailed] = useState(false);

  useEffect(() => {
    let isMounted = true;

    const loadProfile = async () => {
      try {
        const nextProfile = await fetchProfileForCurrentUser();
        if (isMounted) {
          setProfile(nextProfile);
          setAvatarFailed(false);
        }
      } catch (error) {
        console.warn("STAR mobile header profile failed:", error);
      }
    };

    loadProfile();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session?.user) {
        setProfile(null);
        setAvatarFailed(false);
        return;
      }

      window.setTimeout(loadProfile, 0);
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const handleSearchSubmit = (nextQuery) => {
    const trimmed = String(nextQuery ?? "").trim();

    setQuery(trimmed);

    if (!trimmed) {
      window.dispatchEvent(
        new CustomEvent("star:search", {
          detail: { query: "" },
        })
      );
      return;
    }

    window.dispatchEvent(
      new CustomEvent("star:search", {
        detail: { query: trimmed },
      })
    );
  };

  const handleSearchFocus = () => {
    window.dispatchEvent(
      new CustomEvent("star:search", {
        detail: { query },
      })
    );
  };

  const handleNotifications = () => {
    window.dispatchEvent(new CustomEvent("star:open-notifications"));
  };

  const handleProfile = () => {
    window.dispatchEvent(new CustomEvent("star:open-profile"));
  };

  return (
    <header className="mobile-topbar">
      <div className="mobile-topbar-row">
        <MobileSearchBar
          value={query}
          onChange={setQuery}
          onSubmit={handleSearchSubmit}
          onFocus={handleSearchFocus}
          onClear={() => setQuery("")}
          showVoice={false}
          showSearchButton={true}
          showLeadingIcon={false}
        />

        <button
          type="button"
          className="mobile-topbar-action"
          aria-label="Notifications"
          onClick={handleNotifications}
        >
          <BellIcon />
        </button>

        <button
          type="button"
          className="mobile-topbar-action mobile-topbar-avatar"
          aria-label="Profile"
          onClick={handleProfile}
        >
          {profile?.avatar && !avatarFailed ? (
            <img
              src={profile.avatar}
              alt={profile.name || "Profile"}
              className="mobile-topbar-avatar-image"
              onError={() => setAvatarFailed(true)}
            />
          ) : (
            <span className="mobile-topbar-avatar-fallback">
              {profile?.name ? profile.name.charAt(0).toUpperCase() : <UserIcon />}
            </span>
          )}
        </button>
      </div>
    </header>
  );
}
