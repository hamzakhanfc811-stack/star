import { useState } from "react";
import "./Settings.css";

const settingsSections = [
  {
    title: "Account",
    items: [
      {
        id: "profile",
        title: "Your profile",
        description: "Manage your STAR profile information",
        icon: "👤",
      },
      {
        id: "channel",
        title: "Your channel",
        description: "Manage your STAR channel",
        icon: "▶",
      },
    ],
  },
  {
    title: "Appearance",
    items: [
      {
        id: "theme",
        title: "Appearance",
        description: "Choose light or dark mode",
        icon: "◐",
      },
    ],
  },
  {
    title: "Playback",
    items: [
      {
        id: "autoplay",
        title: "Autoplay",
        description: "Automatically play the next video",
        icon: "▷",
      },
      {
        id: "quality",
        title: "Video quality",
        description: "Choose your preferred video quality",
        icon: "HD",
      },
    ],
  },
  {
    title: "Notifications",
    items: [
      {
        id: "likes",
        title: "Likes and reactions",
        description: "Get notified when someone likes your videos",
        icon: "♡",
      },
      {
        id: "comments",
        title: "Comments",
        description: "Get notified about comments and replies",
        icon: "◌",
      },
      {
        id: "subscribers",
        title: "Subscribers",
        description: "Get notified about new subscribers",
        icon: "♙",
      },
      {
        id: "gifts",
        title: "Gifts",
        description: "Get notified when you receive gifts",
        icon: "★",
      },
    ],
  },
  {
    title: "Privacy",
    items: [
      {
        id: "history",
        title: "Watch history",
        description: "Manage your video watch history",
        icon: "◷",
      },
      {
        id: "liked",
        title: "Liked videos",
        description: "Manage your liked videos",
        icon: "♥",
      },
      {
        id: "subscriptions",
        title: "Subscriptions",
        description: "Manage your subscribed channels",
        icon: "▣",
      },
    ],
  },
  {
    title: "Language",
    items: [
      {
        id: "language",
        title: "Language",
        description: "English",
        icon: "文",
      },
    ],
  },
];

function Settings() {
  const [darkMode, setDarkMode] = useState(
    document.documentElement.getAttribute("data-theme") === "dark"
  );

  const [autoplay, setAutoplay] = useState(true);
  const [quality, setQuality] = useState("Auto");
  const [language, setLanguage] = useState("English");

  const [openPanel, setOpenPanel] = useState(null);

  const toggleTheme = () => {
    const nextTheme = !darkMode;

    setDarkMode(nextTheme);

    document.documentElement.setAttribute(
      "data-theme",
      nextTheme ? "dark" : "light"
    );

    localStorage.setItem(
      "star-theme",
      nextTheme ? "dark" : "light"
    );
  };

  const openItem = (id) => {
    setOpenPanel((current) =>
      current === id ? null : id
    );
  };

  const handleProfile = () => {
    window.dispatchEvent(
      new CustomEvent("star:open-profile")
    );
  };

  const handleChannel = () => {
    window.dispatchEvent(
      new CustomEvent("star:open-channel")
    );
  };

  const renderPanel = (id) => {
    if (openPanel !== id) {
      return null;
    }

    if (id === "theme") {
      return (
        <div className="star-settings-panel">
          <button
            type="button"
            className={`star-settings-option ${
              !darkMode ? "active" : ""
            }`}
            onClick={() => {
              setDarkMode(false);

              document.documentElement.setAttribute(
                "data-theme",
                "light"
              );

              localStorage.setItem(
                "star-theme",
                "light"
              );
            }}
          >
            <span>Light</span>
            <span>{!darkMode ? "✓" : ""}</span>
          </button>

          <button
            type="button"
            className={`star-settings-option ${
              darkMode ? "active" : ""
            }`}
            onClick={() => {
              setDarkMode(true);

              document.documentElement.setAttribute(
                "data-theme",
                "dark"
              );

              localStorage.setItem(
                "star-theme",
                "dark"
              );
            }}
          >
            <span>Dark</span>
            <span>{darkMode ? "✓" : ""}</span>
          </button>
        </div>
      );
    }

    if (id === "autoplay") {
      return (
        <div className="star-settings-panel">
          <button
            type="button"
            className={`star-settings-option ${
              autoplay ? "active" : ""
            }`}
            onClick={() => setAutoplay(true)}
          >
            <span>On</span>
            <span>{autoplay ? "✓" : ""}</span>
          </button>

          <button
            type="button"
            className={`star-settings-option ${
              !autoplay ? "active" : ""
            }`}
            onClick={() => setAutoplay(false)}
          >
            <span>Off</span>
            <span>{!autoplay ? "✓" : ""}</span>
          </button>
        </div>
      );
    }

    if (id === "quality") {
      return (
        <div className="star-settings-panel">
          {["Auto", "1080p", "720p", "480p"].map(
            (item) => (
              <button
                key={item}
                type="button"
                className={`star-settings-option ${
                  quality === item ? "active" : ""
                }`}
                onClick={() => setQuality(item)}
              >
                <span>{item}</span>
                <span>
                  {quality === item ? "✓" : ""}
                </span>
              </button>
            )
          )}
        </div>
      );
    }

    if (id === "language") {
      return (
        <div className="star-settings-panel">
          {["English", "اردو", "हिन्दी"].map(
            (item) => (
              <button
                key={item}
                type="button"
                className={`star-settings-option ${
                  language === item ? "active" : ""
                }`}
                onClick={() => setLanguage(item)}
              >
                <span>{item}</span>
                <span>
                  {language === item ? "✓" : ""}
                </span>
              </button>
            )
          )}
        </div>
      );
    }

    if (
      [
        "likes",
        "comments",
        "subscribers",
        "gifts",
      ].includes(id)
    ) {
      return (
        <div className="star-settings-panel">
          <button
            type="button"
            className="star-settings-option active"
          >
            <span>Notifications enabled</span>
            <span>✓</span>
          </button>
        </div>
      );
    }

    if (
      [
        "history",
        "liked",
        "subscriptions",
      ].includes(id)
    ) {
      return (
        <div className="star-settings-panel">
          <button
            type="button"
            className="star-settings-option"
            onClick={() => {
              alert(
                "This feature will be connected later."
              );
            }}
          >
            <span>Manage</span>
            <span>›</span>
          </button>
        </div>
      );
    }

    return null;
  };

  return (
    <main className="star-settings-page">
      <div className="star-settings-container">
        <header className="star-settings-header">
          <div>
            <div className="star-settings-kicker">
              STAR
            </div>

            <h1>Settings</h1>

            <p>
              Manage your STAR experience, account and
              preferences.
            </p>
          </div>
        </header>

        <section className="star-settings-account-card">
          <div className="star-settings-account-avatar">
            S
          </div>

          <div className="star-settings-account-info">
            <strong>STAR User</strong>
            <span>@staruser</span>
          </div>

          <button
            type="button"
            className="star-settings-profile-button"
            onClick={handleProfile}
          >
            View profile
          </button>
        </section>

        <section className="star-settings-list">
          {settingsSections.map((section) => (
            <div
              className="star-settings-section"
              key={section.title}
            >
              <h2>{section.title}</h2>

              <div className="star-settings-card">
                {section.items.map((item) => (
                  <div
                    className="star-settings-item-wrapper"
                    key={item.id}
                  >
                    <button
                      type="button"
                      className="star-settings-item"
                      onClick={() => {
                        if (item.id === "profile") {
                          handleProfile();
                          return;
                        }

                        if (item.id === "channel") {
                          handleChannel();
                          return;
                        }

                        if (item.id === "theme") {
                          openItem("theme");
                          return;
                        }

                        openItem(item.id);
                      }}
                    >
                      <span className="star-settings-icon">
                        {item.icon}
                      </span>

                      <span className="star-settings-content">
                        <strong>{item.title}</strong>

                        <small>
                          {item.id === "theme"
                            ? darkMode
                              ? "Dark"
                              : "Light"
                            : item.id === "autoplay"
                              ? autoplay
                                ? "On"
                                : "Off"
                              : item.id === "quality"
                                ? quality
                                : item.id === "language"
                                  ? language
                                  : item.description}
                        </small>
                      </span>

                      <span className="star-settings-arrow">
                        {openPanel === item.id
                          ? "⌃"
                          : "›"}
                      </span>
                    </button>

                    {renderPanel(item.id)}
                  </div>
                ))}
              </div>
            </div>
          ))}

          <section className="star-settings-section">
            <h2>About STAR</h2>

            <div className="star-settings-card">
              <button
                type="button"
                className="star-settings-item"
              >
                <span className="star-settings-icon">
                  ★
                </span>

                <span className="star-settings-content">
                  <strong>STAR</strong>
                  <small>Version 1.0.0</small>
                </span>

                <span className="star-settings-arrow">
                  ›
                </span>
              </button>

              <button
                type="button"
                className="star-settings-item"
                onClick={() =>
                  alert(
                    "Terms of Service will be added later."
                  )
                }
              >
                <span className="star-settings-icon">
                  ▤
                </span>

                <span className="star-settings-content">
                  <strong>
                    Terms of Service
                  </strong>

                  <small>
                    STAR terms and conditions
                  </small>
                </span>

                <span className="star-settings-arrow">
                  ›
                </span>
              </button>

              <button
                type="button"
                className="star-settings-item"
                onClick={() =>
                  alert(
                    "Privacy Policy will be added later."
                  )
                }
              >
                <span className="star-settings-icon">
                  ◉
                </span>

                <span className="star-settings-content">
                  <strong>
                    Privacy Policy
                  </strong>

                  <small>
                    How STAR handles your data
                  </small>
                </span>

                <span className="star-settings-arrow">
                  ›
                </span>
              </button>
            </div>
          </section>

          <section className="star-settings-danger">
            <button
              type="button"
              onClick={() =>
                alert(
                  "Logout will be connected later."
                )
              }
            >
              Log out
            </button>
          </section>
        </section>
      </div>
    </main>
  );
}

export default Settings;

