import { useEffect, useState } from "react";

import Header from "./components/Header/Header.jsx";
import Sidebar from "./components/Sidebar/Sidebar.jsx";
import AuthModal from "./components/Auth/AuthModal.jsx";

import MobileLayout from "./mobile/layouts/MobileLayout.jsx";
import MobileHome from "./mobile/pages/MobileHome.jsx";
import MobileSearch from "./mobile/pages/MobileSearch.jsx";
import MobileShorts from "./mobile/pages/MobileShorts.jsx";

import Home from "./pages/Home/Home.jsx";
import Shorts from "./pages/Shorts/Shorts.jsx";
import Watch from "./pages/Watch/Watch.jsx";
import Search from "./pages/Search/Search.jsx";
import Notifications from "./pages/Notifications/Notifications.jsx";
import Profile from "./pages/Profile/Profile.jsx";
import Channel from "./pages/Channel/Channel.jsx";
import Settings from "./pages/Settings/Settings.jsx";
import Upload from "./pages/Upload/Upload.jsx";
import { requireAuthentication } from "../lib/auth.js";
import { fetchCategories } from "../lib/starData.js";
import {
  persistWatchedVideo,
  recordWatchedVideo,
} from "../lib/profileActivity.js";
import { supabase } from "../supabase.js";
import {
  isMobilePhone,
  subscribeToDeviceChanges,
} from "../lib/deviceDetection.js";

function App() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [systemTheme, setSystemTheme] = useState("light");
  const [mobilePhoneEligible, setMobilePhoneEligible] =
    useState(isMobilePhone);

  // =========================================================
  // AUTH STATE
  // =========================================================

  const [authOpen, setAuthOpen] = useState(false);

  // =========================================================
  // PAGE / VIDEO STATE
  // =========================================================

  const [currentPage, setCurrentPage] = useState(() => {
    const shortId =
      typeof window === "undefined"
        ? null
        : new URLSearchParams(window.location.search).get("short");

    return shortId && mobilePhoneEligible ? "shorts" : "home";
  });
  const [selectedVideo, setSelectedVideo] = useState(null);
  const [selectedChannel, setSelectedChannel] = useState(null);
  const [categories, setCategories] = useState([]);
  const [activeCategoryId, setActiveCategoryId] = useState(null);

  const clearShortLink = () => {
    const url = new URL(window.location.href);

    if (url.searchParams.has("short")) {
      url.searchParams.delete("short");
      window.history.replaceState(window.history.state, "", url);
    }
  };

  useEffect(
    () => subscribeToDeviceChanges(setMobilePhoneEligible),
    []
  );

  useEffect(() => {
    if (!mobilePhoneEligible && currentPage === "shorts") {
      setCurrentPage("home");
    }
  }, [mobilePhoneEligible, currentPage]);

  // =========================================================
  // SEARCH STATE
  // =========================================================

  /*
   * Search query is stored here instead of Search.jsx.
   *
   * This prevents the first search event from being lost
   * before the Search component is mounted.
   */
  const [searchQuery, setSearchQuery] = useState("");

  /* =========================================================
     SYSTEM THEME
  ========================================================= */

  useEffect(() => {
    const mediaQuery = window.matchMedia(
      "(prefers-color-scheme: dark)"
    );

    const updateTheme = () => {
      setSystemTheme(
        mediaQuery.matches ? "dark" : "light"
      );
    };

    updateTheme();

    mediaQuery.addEventListener(
      "change",
      updateTheme
    );

    return () => {
      mediaQuery.removeEventListener(
        "change",
        updateTheme
      );
    };
  }, []);

  /* =========================================================
     APPLY THEME
  ========================================================= */

  useEffect(() => {
    document.documentElement.setAttribute(
      "data-theme",
      systemTheme
    );
  }, [systemTheme]);

  /* =========================================================
     CATEGORIES
  ========================================================= */

  useEffect(() => {
    let isMounted = true;

    const loadCategories = async () => {
      try {
        const nextCategories = await fetchCategories();

        if (!isMounted) {
          return;
        }

        setCategories(nextCategories);

        const allCategory = nextCategories.find(
          (category) =>
            String(category.name || "").toLowerCase() === "all"
        );

        setActiveCategoryId(allCategory?.id ?? null);
      } catch (error) {
        console.warn(
          "STAR sidebar categories failed:",
          error
        );

        if (isMounted) {
          setCategories([]);
          setActiveCategoryId(null);
        }
      }
    };

    loadCategories();

    return () => {
      isMounted = false;
    };
  }, []);

  /* =========================================================
     STAR AUTH EVENT
  ========================================================= */

  useEffect(() => {
    const handleOpenAuth = () => {
      setAuthOpen(true);
      setSidebarOpen(false);
    };

    window.addEventListener(
      "star:open-auth",
      handleOpenAuth
    );

    return () => {
      window.removeEventListener(
        "star:open-auth",
        handleOpenAuth
      );
    };
  }, []);

  useEffect(() => {
    const handleAuthLogout = () => {
      if (
        ["notifications", "profile", "settings", "upload"].includes(
          currentPage
        )
      ) {
        setCurrentPage("home");
        setSelectedVideo(null);
        setSelectedChannel(null);
      }
    };

    window.addEventListener("star:auth-logout", handleAuthLogout);
    return () => {
      window.removeEventListener("star:auth-logout", handleAuthLogout);
    };
  }, [currentPage]);

  /* =========================================================
     STAR CREATE / UPLOAD EVENT
  ========================================================= */

  useEffect(() => {
    const handleOpenCreate = async () => {
      if (!await requireAuthentication()) {
        return;
      }

      clearShortLink();
      setCurrentPage("upload");
      setSelectedVideo(null);
      setSidebarOpen(false);

      window.scrollTo({
        top: 0,
        behavior: "instant",
      });
    };

    window.addEventListener(
      "star:open-create",
      handleOpenCreate
    );

    return () => {
      window.removeEventListener(
        "star:open-create",
        handleOpenCreate
      );
    };
  }, []);

  /* =========================================================
     STAR VIDEO OPEN EVENT
  ========================================================= */

  useEffect(() => {
    const handleOpenVideo = (event) => {
      const video = event.detail?.video;

      if (!video) {
        console.warn(
          "STAR:open-video received without video data."
        );
        return;
      }

      console.log(
        "STAR opening Watch page:",
        video
      );

      setSelectedVideo(video);
      setCurrentPage("watch");
      setSidebarOpen(false);

      window.scrollTo({
        top: 0,
        behavior: "instant",
      });
    };

    window.addEventListener(
      "star:open-video",
      handleOpenVideo
    );

    return () => {
      window.removeEventListener(
        "star:open-video",
        handleOpenVideo
      );
    };
  }, []);

  useEffect(() => {
    const handleVideoWatched = async (event) => {
      const video = event.detail?.video;
      if (!video?.id) {
        return;
      }

      try {
        const {
          data: { user },
          error,
        } = await supabase.auth.getUser();

        if (error) {
          throw error;
        }

        if (user) {
          const history = recordWatchedVideo(video, user.id);
          window.dispatchEvent(
            new CustomEvent("star:profile-history-updated", {
              detail: { userId: user.id, history },
            })
          );

          try {
            await persistWatchedVideo(video, user.id);
          } catch (error) {
            console.error("STAR could not persist watch activity:", error);
          }
        }
      } catch (error) {
        console.error("STAR could not record watch activity:", error);
      }
    };

    window.addEventListener("star:video-watched", handleVideoWatched);
    return () => {
      window.removeEventListener("star:video-watched", handleVideoWatched);
    };
  }, []);

  /* =========================================================
     STAR SEARCH EVENT
  ========================================================= */

  useEffect(() => {
    const handleSearch = (event) => {
      const query = String(
        event.detail?.query ?? ""
      ).trim();
      clearShortLink();

      console.log(
        "STAR SEARCH EVENT RECEIVED",
        query
      );

      /*
       * IMPORTANT:
       * Save the search query in App.jsx BEFORE
       * switching to the Search page.
       */
      setSearchQuery(query);

      setCurrentPage("search");
      setSelectedVideo(null);
      setSidebarOpen(false);

      console.log(
        "STAR search query:",
        query
      );

      window.scrollTo({
        top: 0,
        behavior: "instant",
      });
    };

    window.addEventListener(
      "star:search",
      handleSearch
    );

    return () => {
      window.removeEventListener(
        "star:search",
        handleSearch
      );
    };
  }, []);

  /* =========================================================
     STAR NOTIFICATIONS EVENT
  ========================================================= */

  useEffect(() => {
    const handleOpenNotifications = async () => {
      if (!await requireAuthentication()) {
        return;
      }

      setCurrentPage("notifications");
      setSelectedVideo(null);
      setSidebarOpen(false);

      console.log(
        "STAR opening Notifications page"
      );

      window.scrollTo({
        top: 0,
        behavior: "instant",
      });
    };

    window.addEventListener(
      "star:open-notifications",
      handleOpenNotifications
    );

    return () => {
      window.removeEventListener(
        "star:open-notifications",
        handleOpenNotifications
      );
    };
  }, []);

  /* =========================================================
     STAR PROFILE EVENT
  ========================================================= */

  useEffect(() => {
    const handleOpenProfile = async () => {
      if (!await requireAuthentication()) {
        return;
      }

      setCurrentPage("profile");
      setSelectedVideo(null);
      setSidebarOpen(false);

      console.log(
        "STAR opening Profile page"
      );

      window.scrollTo({
        top: 0,
        behavior: "instant",
      });
    };

    window.addEventListener(
      "star:open-profile",
      handleOpenProfile
    );

    return () => {
      window.removeEventListener(
        "star:open-profile",
        handleOpenProfile
      );
    };
  }, []);

  /* =========================================================
     STAR CHANNEL EVENT
  ========================================================= */

  useEffect(() => {
    const handleOpenChannel = async (event) => {
      const channel = event.detail?.channel || null;

      if (!channel?.id && !await requireAuthentication()) {
        return;
      }

      setSelectedChannel(channel);
      setCurrentPage("channel");
      setSelectedVideo(null);
      setSidebarOpen(false);

      console.log(
        "STAR opening Channel page"
      );

      window.scrollTo({
        top: 0,
        behavior: "instant",
      });
    };

    window.addEventListener(
      "star:open-channel",
      handleOpenChannel
    );

    return () => {
      window.removeEventListener(
        "star:open-channel",
        handleOpenChannel
      );
    };
  }, []);

  /* =========================================================
     STAR SETTINGS EVENT
  ========================================================= */

  useEffect(() => {
    const handleOpenSettings = async () => {
      if (!await requireAuthentication()) {
        return;
      }

      setCurrentPage("settings");
      setSelectedVideo(null);
      setSidebarOpen(false);

      console.log(
        "STAR opening Settings page"
      );

      window.scrollTo({
        top: 0,
        behavior: "instant",
      });
    };

    window.addEventListener(
      "star:open-settings",
      handleOpenSettings
    );

    return () => {
      window.removeEventListener(
        "star:open-settings",
        handleOpenSettings
      );
    };
  }, []);

  /* =========================================================
     BACK TO HOME
  ========================================================= */

  const handleBackToHome = () => {
    clearShortLink();
    setSelectedVideo(null);
    setCurrentPage("home");

    window.scrollTo({
      top: 0,
      behavior: "instant",
    });
  };

  /* =========================================================
     NAVIGATION
  ========================================================= */

  const navigateToPage = (page) => {
    if (page !== "shorts") {
      clearShortLink();
    }
    setSelectedVideo(null);
    setSelectedChannel(null);
    setCurrentPage(
      page === "shorts" && !mobilePhoneEligible
        ? "home"
        : page
    );
    setSidebarOpen(false);

    window.scrollTo({
      top: 0,
      behavior: "instant",
    });
  };

  const handleCategorySelection = (categoryId) => {
    clearShortLink();
    setActiveCategoryId(categoryId);
    setCurrentPage("home");
    setSelectedVideo(null);
    setSelectedChannel(null);
    setSidebarOpen(false);

    window.scrollTo({
      top: 0,
      behavior: "instant",
    });
  };

  const toggleSidebar = () => {
    setSidebarOpen((current) => !current);
  };

  const closeSidebar = () => {
    setSidebarOpen(false);
  };

  /* =========================================================
     ESCAPE KEY
  ========================================================= */

  useEffect(() => {
    const handleEscape = (event) => {
      if (event.key === "Escape") {
        setSidebarOpen(false);
        setAuthOpen(false);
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

  /* =========================================================
     LOCK PAGE SCROLL
  ========================================================= */

  useEffect(() => {
    document.body.style.overflow =
      sidebarOpen || authOpen
        ? "hidden"
        : "";

    return () => {
      document.body.style.overflow = "";
    };
  }, [sidebarOpen, authOpen]);

  /* =========================================================
     APP
  ========================================================= */

  if (mobilePhoneEligible) {
    const renderMobilePage = () => {
      if (currentPage === "watch" && selectedVideo) {
        return <Watch video={selectedVideo} onBack={handleBackToHome} />;
      }

      if (currentPage === "search") {
        return <MobileSearch searchQuery={searchQuery} onBack={handleBackToHome} />;
      }

      if (currentPage === "notifications") {
        return <Notifications />;
      }

      if (currentPage === "profile") {
        return <Profile />;
      }

      if (currentPage === "channel" || currentPage === "channels") {
        return <Channel channel={selectedChannel} />;
      }

      if (currentPage === "settings") {
        return <Settings />;
      }

      if (currentPage === "upload") {
        return <Upload onBack={handleBackToHome} />;
      }

      if (currentPage === "shorts") {
        return <MobileShorts onBack={handleBackToHome} />;
      }

      return (
        <MobileHome
          categories={categories}
          activeCategoryId={activeCategoryId}
          onCategoryChange={setActiveCategoryId}
        />
      );
    };

    return (
      <div className="star-mobile-app">
        <AuthModal
          isOpen={authOpen}
          onClose={() => setAuthOpen(false)}
        />

        <Sidebar
          isOpen={sidebarOpen}
          onClose={closeSidebar}
          currentPage={currentPage}
          categories={categories}
          activeCategoryId={activeCategoryId}
          isMobilePhone={mobilePhoneEligible}
          onNavigate={navigateToPage}
          onSelectCategory={handleCategorySelection}
        />

        <MobileLayout
          currentPage={currentPage}
          onNavigate={navigateToPage}
          onMenuClick={toggleSidebar}
        >
          {renderMobilePage()}
        </MobileLayout>
      </div>
    );
  }

  return (
    <div className="star-app">

      <Header
        onMenuClick={toggleSidebar}
        isHomePage={currentPage === "home"}
      />

      <AuthModal
        isOpen={authOpen}
        onClose={() => setAuthOpen(false)}
      />

      <Sidebar
        isOpen={sidebarOpen}
        onClose={closeSidebar}
        currentPage={currentPage}
        categories={categories}
        activeCategoryId={activeCategoryId}
        isMobilePhone={mobilePhoneEligible}
        onNavigate={navigateToPage}
        onSelectCategory={handleCategorySelection}
      />

      <main
        className={`star-main-content ${
          currentPage === "home"
            ? "star-main-home"
            : ""
        }`}
      >

        {currentPage === "watch" &&
        selectedVideo ? (
          <Watch
            video={selectedVideo}
            onBack={handleBackToHome}
          />
        ) : currentPage === "search" ? (
          <Search
            searchQuery={searchQuery}
          />
        ) : currentPage === "notifications" ? (
          <Notifications />
        ) : currentPage === "profile" ? (
          <Profile />
        ) : currentPage === "channel" ? (
          <Channel channel={selectedChannel} />
        ) : currentPage === "channels" ? (
          <Channel channel={selectedChannel} />
        ) : currentPage === "shorts" && mobilePhoneEligible ? (
          <Shorts onBack={handleBackToHome} />
        ) : currentPage === "live" ? (
          <section className="star-page-empty">
            <div className="star-page-empty-inner">
              <h2>Live is unavailable right now</h2>
              <p>
                STAR is not currently publishing live streams in this build.
              </p>
            </div>
          </section>
        ) : currentPage === "settings" ? (
          <Settings />
        ) : currentPage === "upload" ? (
          <Upload
            onBack={handleBackToHome}
          />
        ) : (
          <Home
            categories={categories}
            activeCategoryId={activeCategoryId}
            onCategoryChange={setActiveCategoryId}
          />
        )}

      </main>

    </div>
  );
}

export default App;