"use client";

import { useEffect, useState } from "react";

export interface HeroQuote {
  quote: string;
  attribution: string;
}

const ROTATE_MS = 6000;

// Short review under the hero buttons that gently cross-fades between a few
// quotes. Every quote sits in the same grid cell, so the box is always as tall
// as the longest one and the page never jumps when it changes.
export default function HeroQuoteRotator({ quotes }: { quotes: HeroQuote[] }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (quotes.length < 2 || paused) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setInterval(() => {
      setIndex((i) => (i + 1) % quotes.length);
    }, ROTATE_MS);
    return () => clearInterval(timer);
  }, [quotes.length, paused]);

  return (
    <div
      className="max-w-lg rounded-2xl border border-border bg-card px-5 py-4"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <p className="text-sm tracking-[2px] text-[#c9962b]" aria-label="5 out of 5 stars">
        ★★★★★
      </p>
      <div className="mt-1.5 grid">
        {quotes.map((q, i) => (
          <figure
            key={q.attribution}
            aria-hidden={i !== index}
            className={`col-start-1 row-start-1 m-0 transition-opacity duration-700 motion-reduce:transition-none ${
              i === index ? "opacity-100" : "pointer-events-none opacity-0"
            }`}
          >
            <blockquote className="font-serif text-base leading-snug text-foreground italic sm:text-[17px]">
              &ldquo;{q.quote}&rdquo;
            </blockquote>
            <figcaption className="mt-1.5 text-[13px] font-semibold text-muted">
              {q.attribution}
            </figcaption>
          </figure>
        ))}
      </div>
    </div>
  );
}
