"use client";

import { useEffect, useRef, useState } from "react";
import PawIcon from "./paw-icon";

export interface GalleryItem {
  src?: string;
  caption: string;
}

const DEFAULT_ITEMS: GalleryItem[] = [
  { src: "/portfolio/poodle-breed-standard.jpg", caption: "Standard Poodle · Bath & Full Groom" },
  { src: "/portfolio/bath-time.jpg", caption: "Aussiedoodle · In the Tub" },
  { src: "/portfolio/bichon-frise.jpg", caption: "Bichon Frise · Bath & Full Groom" },
  { src: "/portfolio/maltese.jpg", caption: "Maltese Mix · Bath & Full Groom" },
  { src: "/portfolio/husky-face.jpg", caption: "Husky · De-Shed Treatment" },
  { src: "/portfolio/corgi.jpg", caption: "Corgi · Bath & Blowout" },
  { src: "/portfolio/toy-poodle.jpg", caption: "Mini Goldendoodle · Bath & Full Groom" },
  { src: "/portfolio/australian-shepherd.jpg", caption: "Australian Shepherd · Bath & Blowout" },
  { src: "/portfolio/sheltie-mix.jpg", caption: "Mini Australian Shepherd · Bath & Brush" },
];

export default function HeroFadeGallery({
  items = DEFAULT_ITEMS,
}: {
  items?: GalleryItem[];
}) {
  const [index, setIndex] = useState(0);
  const touchStartX = useRef<number | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    intervalRef.current = setInterval(() => {
      setIndex((i) => (i + 1) % items.length);
    }, 3500);
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [items.length]);

  // Used by the arrows, dots, and swipe alike — restarts the auto-advance
  // clock on manual navigation so it doesn't immediately auto-flip again a
  // moment after the user just picked a photo.
  function step(delta: number) {
    setIndex((i) => (i + delta + items.length) % items.length);
    if (intervalRef.current) clearInterval(intervalRef.current);
    intervalRef.current = setInterval(() => {
      setIndex((i) => (i + 1) % items.length);
    }, 3500);
  }

  function handleTouchStart(e: React.TouchEvent) {
    touchStartX.current = e.touches[0].clientX;
  }

  function handleTouchEnd(e: React.TouchEvent) {
    if (touchStartX.current === null) return;
    const deltaX = e.changedTouches[0].clientX - touchStartX.current;
    const SWIPE_THRESHOLD = 40;
    if (deltaX > SWIPE_THRESHOLD) {
      step(-1);
    } else if (deltaX < -SWIPE_THRESHOLD) {
      step(1);
    }
    touchStartX.current = null;
  }

  return (
    <div
      className="relative aspect-square w-full touch-pan-y overflow-hidden rounded-3xl border border-border bg-card"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      {items.map((item, i) => (
        <div
          key={i}
          aria-hidden={i !== index}
          className={`absolute inset-0 flex flex-col items-center justify-center gap-3 bg-accent-tint transition-opacity duration-1000 ease-in-out ${
            i === index ? "opacity-100" : "opacity-0"
          }`}
        >
          {item.src ? (
            // eslint-disable-next-line @next/next/no-img-element -- dynamic portfolio photos, not known at build time
            <img
              src={item.src}
              alt={item.caption}
              className="absolute inset-0 h-full w-full object-cover"
            />
          ) : (
            <>
              <PawIcon className="h-10 w-10 text-accent-dark/40" />
              <span className="px-6 text-center text-sm text-muted">
                {item.caption}
              </span>
            </>
          )}
        </div>
      ))}

      {items.length > 1 && (
        <>
          <button
            type="button"
            onClick={() => step(-1)}
            aria-label="Previous photo"
            className="absolute top-1/2 left-3 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/30 text-white backdrop-blur-sm transition-colors hover:bg-black/50"
          >
            <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5">
              <path
                d="M15 5l-7 7 7 7"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
          <button
            type="button"
            onClick={() => step(1)}
            aria-label="Next photo"
            className="absolute top-1/2 right-3 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/30 text-white backdrop-blur-sm transition-colors hover:bg-black/50"
          >
            <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5">
              <path
                d="M9 5l7 7-7 7"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </>
      )}

      {items[index]?.src && items[index].caption && (
        <div className="pointer-events-none absolute bottom-4 left-4 max-w-[55%] rounded-xl bg-card/95 px-3 py-2 text-[13px] leading-snug text-foreground shadow-sm">
          {items[index].caption}
        </div>
      )}

      <div className="absolute right-4 bottom-5 flex gap-1.5">
        {items.map((_, i) => (
          <span
            key={i}
            className={`h-1.5 w-1.5 rounded-full transition-colors ${
              i === index ? "bg-accent" : "bg-white/60"
            }`}
          />
        ))}
      </div>
    </div>
  );
}
