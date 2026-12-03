import "../styles/mobile.css";
import "./MobileLayout.css";
import MobileTopBar from "../components/MobileTopBar.jsx";
import MobileBottomNav from "../components/MobileBottomNav.jsx";

export default function MobileLayout({
  children,
  currentPage,
  onNavigate,
  onMenuClick,
}) {
  const showChrome = !["search", "shorts"].includes(currentPage);

  return (
    <div className={`mobile-shell ${currentPage === "search" ? "mobile-shell-search" : ""}`}>
      {showChrome ? (
        <MobileTopBar
          currentPage={currentPage}
          onNavigate={onNavigate}
          onMenuClick={onMenuClick}
        />
      ) : null}

      <main className="mobile-page-shell">
        {children}
      </main>

      {showChrome ? (
        <MobileBottomNav
          activePage={currentPage}
          onNavigate={onNavigate}
        />
      ) : null}
    </div>
  );
}
