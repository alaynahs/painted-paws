"use client";

import { useState, useSyncExternalStore } from "react";

// The native share sheet only exists in some browsers (mostly phones).
// Server render says "no" so the first client paint matches, then the
// browser's real answer takes over without a hydration mismatch.
const noopSubscribe = () => () => {};
const canShareSnapshot = () => typeof navigator.share === "function";
const canShareServerSnapshot = () => false;

// The account page's "Refer a friend" card: shows the customer's personal
// share link with a Copy button, plus the phone's native share sheet where
// the browser supports it.
export default function ReferAFriendCard({
  link,
  discountPercent,
  friendsJoined = 0,
  friendsBooked = 0,
  intro,
}: {
  link: string;
  discountPercent: number;
  friendsJoined?: number;
  friendsBooked?: number;
  // Optional custom first line (e.g. on the tip/review page).
  intro?: string;
}) {
  const [copied, setCopied] = useState(false);
  const canShare = useSyncExternalStore(
    noopSubscribe,
    canShareSnapshot,
    canShareServerSnapshot,
  );

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
    } catch {
      // Older browsers / non-secure contexts: fall back to selecting the text.
      const input = document.getElementById("referral-link") as HTMLInputElement | null;
      input?.select();
      document.execCommand("copy");
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function share() {
    try {
      await navigator.share({
        title: "Painted Paws",
        text: `Book your pet's groom at Painted Paws with my link and get ${discountPercent}% off your first visit!`,
        url: link,
      });
    } catch {
      // User closed the share sheet — nothing to do.
    }
  }

  return (
    <section
      id="refer"
      className="mt-8 scroll-mt-6 rounded-2xl border border-border bg-card p-6"
    >
      <h2 className="font-serif text-lg text-foreground">Refer a Friend</h2>
      <p className="mt-2 text-sm text-muted">
        {intro ??
          `Share your link. Your friend gets ${discountPercent}% off their first booking, and you get ${discountPercent}% off your next one once they've booked and paid.`}
      </p>

      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <input
          id="referral-link"
          readOnly
          value={link}
          onFocus={(e) => e.currentTarget.select()}
          aria-label="Your referral link"
          className="w-full min-w-0 flex-1 rounded-xl border border-border bg-background px-4 py-2.5 text-sm text-foreground outline-none focus:border-accent-dark"
        />
        <div className="flex gap-2">
          <button
            type="button"
            onClick={copy}
            className="flex-1 rounded-full bg-accent px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-accent-dark sm:flex-none"
          >
            {copied ? "Copied!" : "Copy link"}
          </button>
          {canShare && (
            <button
              type="button"
              onClick={share}
              className="flex-1 rounded-full border border-border px-5 py-2.5 text-sm font-medium text-foreground transition-colors hover:border-accent-dark sm:flex-none"
            >
              Share
            </button>
          )}
        </div>
      </div>

      {friendsJoined > 0 && (
        <p className="mt-3 text-xs text-muted">
          {friendsJoined} {friendsJoined === 1 ? "friend has" : "friends have"} joined
          with your link
          {friendsBooked > 0 ? `, ${friendsBooked} booked so far` : ""}.
        </p>
      )}
    </section>
  );
}
