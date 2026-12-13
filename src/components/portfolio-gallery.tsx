"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";

export interface PortfolioPhoto {
  id: string;
  caption: string;
  tag: string;
  src: string;
}

type Filter = "all" | "cut" | "bath" | "deshed" | "puppy";

const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "cut", label: "Haircuts" },
  { id: "bath", label: "Baths" },
  { id: "deshed", label: "De-shed" },
  { id: "puppy", label: "Puppies" },
];

// Sorts a photo into a filter from the words in its caption and tag, so the
// owner keeps managing photos exactly as before in the photo manager.
function categoryOf(p: PortfolioPhoto): Exclude<Filter, "all"> | null {
  const text = `${p.caption} ${p.tag}`.toLowerCase();
  if (/de-?shed/.test(text)) return "deshed";
  if (/pupp|kitten/.test(text)) return "puppy";
  if (/full groom|haircut|\bcut\b|trim|tidy|breed.standard/.test(text)) return "cut";
  if (/bath|blow|brush|tub/.test(text)) return "bath";
  return null;
}

export default function PortfolioGallery({ photos }: { photos: PortfolioPhoto[] }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [openId, setOpenId] = useState<string | null>(null);

  const categorized = useMemo(
    () => photos.map((p) => ({ ...p, category: categoryOf(p) })),
    [photos],
  );
  // Only offer filters that have at least one photo.
  const available = FILTERS.filter(
    (f) => f.id === "all" || categorized.some((p) => p.category === f.id),
  );
  const shown = categorized.filter((p) => filter === "all" || p.category === filter);
  const index = shown.findIndex((p) => p.id === openId);
  const open = index >= 0 ? shown[index] : null;

  const step = useCallback(
    (d: number) => {
      if (index < 0 || shown.length === 0) return;
      setOpenId(shown[(index + d + shown.length) % shown.length].id);
    },
    [index, shown],
  );

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenId(null);
      if (e.key === "ArrowRight") step(1);
      if (e.key === "ArrowLeft") step(-1);
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, step]);

  if (photos.length === 0) {
    return (
      <p className="mt-10 text-center text-sm text-muted">
        New photos are on their way. Check back soon!
      </p>
    );
  }

  return (
    <>
      {available.length > 2 && (
        <div
          role="group"
          aria-label="Show photos of"
          className="mt-7 mb-6 flex flex-wrap justify-center gap-2"
        >
          {available.map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={filter === f.id}
              onClick={() => setFilter(f.id)}
              className={`min-h-10 rounded-full border-2 px-4 text-sm font-semibold transition-colors ${
                filter === f.id
                  ? "border-accent bg-accent-tint text-accent-dark"
                  : "border-border bg-card text-foreground/80 hover:border-accent-dark/60"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      )}

      <div className="mt-6 columns-2 gap-2.5 sm:gap-4 md:columns-3 lg:columns-4">
        {shown.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setOpenId(p.id)}
            aria-label={`See ${p.caption} bigger`}
            className="group mb-2.5 block w-full break-inside-avoid text-left sm:mb-4"
          >
            <span className="block overflow-hidden rounded-2xl bg-accent-tint">
              <Image
                src={p.src}
                alt={p.tag ? `${p.caption}, ${p.tag}` : p.caption}
                width={600}
                height={750}
                sizes="(min-width: 1024px) 270px, (min-width: 768px) 33vw, 50vw"
                className="block h-auto w-full transition-transform duration-300 group-hover:scale-[1.015]"
              />
            </span>
            <span className="block px-1 pt-2">
              <span className="block font-serif text-base text-foreground sm:text-[17px]">
                {p.caption}
              </span>
              {p.tag && <span className="block text-[13px] text-muted">{p.tag}</span>}
            </span>
          </button>
        ))}
      </div>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={open.caption}
          onClick={() => setOpenId(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-xl overflow-hidden rounded-3xl bg-card"
          >
            <Image
              key={open.id}
              src={open.src}
              alt={open.tag ? `${open.caption}, ${open.tag}` : open.caption}
              width={1080}
              height={1350}
              sizes="(min-width: 640px) 576px, 100vw"
              priority
              className="block h-auto max-h-[70vh] w-full bg-black object-contain"
            />
            <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
              <div>
                <p className="font-serif text-xl text-foreground">{open.caption}</p>
                {open.tag && <p className="text-[13px] text-muted">{open.tag}</p>}
              </div>
              <Link
                href="/book"
                className="rounded-full bg-accent px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-accent-dark"
              >
                Book a groom
              </Link>
            </div>
            {shown.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => step(-1)}
                  aria-label="Previous photo"
                  className="absolute top-[35%] left-3 flex h-10 w-10 items-center justify-center rounded-full bg-white/90 text-xl text-[#211d18] shadow"
                >
                  ‹
                </button>
                <button
                  type="button"
                  onClick={() => step(1)}
                  aria-label="Next photo"
                  className="absolute top-[35%] right-3 flex h-10 w-10 items-center justify-center rounded-full bg-white/90 text-xl text-[#211d18] shadow"
                >
                  ›
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => setOpenId(null)}
              aria-label="Close"
              className="absolute top-3 right-3 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-xl text-[#211d18] shadow"
            >
              ×
            </button>
          </div>
        </div>
      )}
    </>
  );
}
