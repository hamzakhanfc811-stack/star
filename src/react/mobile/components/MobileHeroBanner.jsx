import { useMemo, useState } from "react";
import "./MobileHeroBanner.css";

const fallbackSlides = [
  {
    id: "slide-1",
    title: "STAR Originals",
    subtitle: "Fresh stories from the next wave of creators.",
    image: "https://images.unsplash.com/photo-1524504388940-b1c1722653e1?auto=format&fit=crop&w=900&q=80",
    alt: "People on stage",
  },
  {
    id: "slide-2",
    title: "Creator Night",
    subtitle: "Watch what the studio is preparing this week.",
    image: "https://images.unsplash.com/photo-1516280440614-37939bbacd81?auto=format&fit=crop&w=900&q=80",
    alt: "Recording studio",
  },
  {
    id: "slide-3",
    title: "Live in focus",
    subtitle: "Sharper edits. Bigger stories. Better moments.",
    image: "https://images.unsplash.com/photo-1492691527719-9d1e07e534b4?auto=format&fit=crop&w=900&q=80",
    alt: "Camera and lighting",
  },
];

export default function MobileHeroBanner({ slides = [] }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [touchStartX, setTouchStartX] = useState(null);

  const normalizedSlides = useMemo(
    () => (slides.length ? slides : fallbackSlides),
    [slides]
  );

  const goToSlide = (index) => {
    if (!normalizedSlides.length) return;
    setActiveIndex((index + normalizedSlides.length) % normalizedSlides.length);
  };

  const handleTouchStart = (event) => {
    setTouchStartX(event.touches[0].clientX);
  };

  const handleTouchEnd = (event) => {
    if (touchStartX === null) return;

    const diff = event.changedTouches[0].clientX - touchStartX;
    if (Math.abs(diff) > 40) {
      goToSlide(diff < 0 ? activeIndex + 1 : activeIndex - 1);
    }

    setTouchStartX(null);
  };

  return (
    <section className="mobile-hero-banner" aria-label="Promoted content">
      <div
        className="mobile-hero-track"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        style={{ transform: `translateX(-${activeIndex * 100}%)` }}
      >
        {normalizedSlides.map((slide) => (
          <article key={slide.id || slide.title} className="mobile-hero-slide">
            <img src={slide.image || slide.thumbnail} alt={slide.alt || slide.title || "Featured banner"} />
            <div className="mobile-hero-overlay" />
            <div className="mobile-hero-copy">
              <span className="mobile-hero-label">Featured</span>
              <h2>{slide.title || "STAR feature"}</h2>
              <p>{slide.subtitle || "A new story worth watching."}</p>
              {slide.cta ? <button type="button">{slide.cta}</button> : null}
            </div>
          </article>
        ))}
      </div>

      <div className="mobile-hero-dots" aria-label="Carousel pagination">
        {normalizedSlides.map((slide, index) => (
          <button
            key={slide.id || `${slide.title}-${index}`}
            type="button"
            className={`mobile-hero-dot ${index === activeIndex ? "is-active" : ""}`}
            aria-label={`Go to slide ${index + 1}`}
            onClick={() => goToSlide(index)}
          />
        ))}
      </div>
    </section>
  );
}
