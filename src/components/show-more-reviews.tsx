"use client";

import { useState } from "react";

interface Review {
  quote: string;
  attribution: string;
}

// All reviews as cards. On phones only the first three show until
// "Read more reviews" is tapped; on bigger screens they all show.
export default function ShowMoreReviews({
  reviews,
  phoneCount = 3,
}: {
  reviews: Review[];
  phoneCount?: number;
}) {
  const [open, setOpen] = useState(false);
  const hasMore = reviews.length > phoneCount;

  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
        {reviews.map((r, i) => (
          <figure
            key={r.attribution}
            className={`m-0 rounded-2xl border border-border bg-card p-5 ${
              i >= phoneCount && !open ? "hidden sm:block" : ""
            }`}
          >
            <p className="text-sm tracking-[2px] text-[#c9962b]" aria-label="5 out of 5 stars">
              ★★★★★
            </p>
            <blockquote className="mt-2 font-serif text-[17px] leading-snug text-foreground italic">
              &ldquo;{r.quote}&rdquo;
            </blockquote>
            <figcaption className="mt-2.5 text-[13px] font-semibold text-muted">
              {r.attribution}
            </figcaption>
          </figure>
        ))}
      </div>
      {hasMore && (
        <div className="mt-4 text-center sm:hidden">
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            className="min-h-11 rounded-full border-2 border-border bg-card px-6 text-sm font-semibold text-foreground"
          >
            {open ? "Show fewer reviews" : "Read more reviews"}
          </button>
        </div>
      )}
    </>
  );
}
