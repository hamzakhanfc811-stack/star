
import { useEffect, useRef } from "react";
import "./Sidebar.css";

function Sidebar({
  isOpen,
  onClose,
  currentPage,
  onNavigate,
}) {
  const sidebarRef = useRef(null);

  const mainItems = [
    { id: "home", label: "Home", icon: "⌂" },
    { id: "subscriptions", label: "Subscriptions", icon: "▤" },
    { id: "channels", label: "Channel", icon: "▣" },
    { id: "live", label: "Live", icon: "●" },
  ];

  const profileItems = [
    { id: "your-channel", label: "Your Channel", icon: "◉" },
    { id: "history", label: "History", icon: "◷" },
    { id: "watch-later", label: "Watch Later", icon: "◴" },
    { id: "your-videos", label: "Your Videos", icon: "▧" },
    { id: "liked-videos", label: "Liked Videos", icon: "♡" },
    { id: "downloads", label: "Downloads", icon: "↓" },
  ];

  useEffect(() => {
    if (!isOpen) {
      const activeElement = document.activeElement;

      if (sidebarRef.current?.contains(activeElement)) {
        activeElement.blur();
      }
    }
  }, [isOpen]);

  const handleNavigate = (pageId) => {
    if (!pageId || !onNavigate) return;

    const activeElement = document.activeElement;

    if (sidebarRef.current?.contains(activeElement)) {
      activeElement.blur();
    }

    onNavigate(pageId);
  };

  const renderItem = (item) => {
    const isActive = currentPage === item.id;

    return (
      <button
        key={item.id}
        type="button"
        className={`star-sidebar-item ${
          isActive ? "active" : ""
        }`}
        onClick={() => handleNavigate(item.id)}
        aria-current={isActive ? "page" : undefined}
      >
        <span
          className="star-sidebar-icon"
          aria-hidden="true"
        >
          {item.icon}
        </span>

        <span className="star-sidebar-label">
          {item.label}
        </span>
      </button>
    );
  };

  return (
    <>
      <div
        className={`star-sidebar-overlay ${
          isOpen ? "is-visible" : ""
        }`}
        onClick={onClose}
        aria-hidden="true"
      />

      <aside
        ref={sidebarRef}
        className={`star-sidebar ${
          isOpen ? "is-open" : ""
        }`}
        inert={!isOpen}
      >
        <div className="star-sidebar-header">
          <div className="star-sidebar-brand">
            <div className="star-sidebar-brand-mark">
              ★
            </div>

            <span className="star-sidebar-brand-text">
              STAR
            </span>
          </div>

          <button
            type="button"
            className="star-sidebar-close"
            aria-label="Close menu"
            onClick={onClose}
          >
            ×
          </button>
        </div>

        <nav
          className="star-sidebar-nav"
          aria-label="Main navigation"
        >
          <div className="star-sidebar-section">
            {mainItems.map(renderItem)}
          </div>

          <div className="star-sidebar-divider" />

          <div className="star-sidebar-section">
            <div className="star-sidebar-section-title">
              YOU
            </div>

            {profileItems.map(renderItem)}
          </div>
        </nav>
      </aside>
    </>
  );
}

export default Sidebar;
