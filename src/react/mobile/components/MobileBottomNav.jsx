import { useEffect, useState } from "react";
import { fetchProfileForCurrentUser } from "../../../lib/starData.js";
import "./MobileBottomNav.css";

function HomeIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-4v-7H9v7H5a1 1 0 0 1-1-1z" />
    </svg>
  );
}

function ShortsIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M8.5 5.5c2.8-1.7 5.4-1.4 7.2.2 1.4 1.2 2.3 2.8 2.3 4.8 0 1.5-.4 2.7-1.4 3.8-1.1 1.2-2.6 1.7-4.5 1.6l-3.3.1.4 2.7c.2 1.3-.7 2.3-2 2.3-.7 0-1.3-.3-1.8-.9L4.8 18c-.7-.8-.8-1.9-.2-2.7l3.9-4.8-1-2.1c-.5-1.1-.2-2.5.8-3.2.5-.4 1.1-.6 1.8-.6h.2z" />
      <path d="m9.5 8.5 5 3.5-5 3.5v-7z" />
    </svg>
  );
}

function CreateIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 8v8M8 12h8" />
    </svg>
  );
}

function SubIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 8.5A2.5 2.5 0 0 1 7.5 6h9A2.5 2.5 0 0 1 19 8.5v7A2.5 2.5 0 0 1 16.5 18h-9A2.5 2.5 0 0 1 5 15.5z" />
      <path d="M8 9.5h8M8 12h5M8 14.5h7" />
    </svg>
  );
}

function ProfileIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="8" r="3.5" />
      <path d="M5 20c.8-3.5 3.1-5.5 7-5.5s6.2 2 7 5.5" />
    </svg>
  );
}

const items = [
  { key: "home", label: "Home", icon: HomeIcon },
  { key: "shorts", label: "Shorts", icon: ShortsIcon },
  { key: "upload", label: "Create", icon: CreateIcon },
  { key: "subscriptions", label: "Subscriptions", icon: SubIcon },
  { key: "profile", label: "Profile", icon: ProfileIcon },
];

export default function MobileBottomNav({ activePage = "home", onNavigate }) {
  const [profile, setProfile] = useState(null);

  useEffect(() => {
    let isMounted = true;

    const loadProfile = async () => {
      try {
        const nextProfile = await fetchProfileForCurrentUser();
        if (isMounted) {
          setProfile(nextProfile);
        }
      } catch (error) {
        console.warn("STAR mobile navigation profile failed:", error);
      }
    };

    loadProfile();

    return () => {
      isMounted = false;
    };
  }, []);

  const handleClick = (page) => {
    if (typeof onNavigate === "function") {
      onNavigate(page);
    }
  };

  return (
    <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
      {items.map(({ key, label, icon: Icon }) => {
        const isActive = activePage === key;
        const isProfileItem = key === "profile";

        return (
          <button
            key={key}
            type="button"
            className={`mobile-bottom-item ${isActive ? "is-active" : ""} ${key === "upload" ? "mobile-bottom-item-create" : ""}`}
            onClick={() => handleClick(key)}
            aria-label={label}
          >
            <span className="mobile-bottom-icon">
              {isProfileItem && profile?.avatar ? (
                <>
                  <img src={profile.avatar} alt={profile.name || "Profile"} className="mobile-bottom-profile-avatar" onError={(event) => {
                    event.currentTarget.style.display = "none";
                    event.currentTarget.nextSibling.style.display = "inline-flex";
                  }} />
                  <span className="mobile-bottom-profile-fallback" style={{ display: "none" }}>
                    {profile?.name ? profile.name.charAt(0).toUpperCase() : "P"}
                  </span>
                </>
              ) : null}

              {isProfileItem && !profile?.avatar ? (
                <span className="mobile-bottom-profile-fallback" style={{ display: "inline-flex" }}>
                  {profile?.name ? profile.name.charAt(0).toUpperCase() : "P"}
                </span>
              ) : null}

              {!isProfileItem ? <Icon /> : null}
            </span>
            <span>{label}</span>
          </button>
        );
      })}
    </nav>
  );
}
