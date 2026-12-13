"use client";

import { useState } from "react";

export default function ReviewList({
  reviews,
  initial,
}: {
  reviews: { quote: string; attribution: string }[];
  initial: number;
}) {
  const [all, setAll] = useState(false);
  const shown = all ? reviews : reviews.slice(0, initial);

  return (
    <>
      <div className="mt-4 columns-1 gap-4 sm:columns-2 lg:columns-3">
        {shown.map((r) => (
          <figure
            key={r.attribution}
            className="mb-4 break-inside-avoid rounded-2xl border border-border bg-card p-5"
          >
            <blockquote className="font-serif text-[17px] leading-snug text-foreground italic">
              &ldquo;{r.quote}&rdquo;
            </blockquote>
            <figcaption className="mt-2.5 text-xs font-semibold tracking-wide text-muted uppercase">
              {r.attribution}
            </figcaption>
          </figure>
        ))}
      </div>
      {reviews.length > initial && (
        <div className="text-center">
          <button
            type="button"
            onClick={() => setAll((v) => !v)}
            className="min-h-11 rounded-full border-2 border-border bg-card px-6 text-sm font-semibold text-foreground transition-colors hover:border-accent-dark/60"
          >
            {all ? "Show fewer reviews" : "Read more reviews"}
          </button>
        </div>
      )}
    </>
  );
}
