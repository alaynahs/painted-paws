"use client";

import { useEffect, useRef, useState } from "react";
import {
  getCheckoutNoteInfo,
  markAppointmentComplete,
  saveQuickGroomNote,
  type CheckoutNoteInfo,
} from "@/app/admin/actions";
import { CheckoutIcon } from "@/components/stage-icons";

const OPTIONS: {
  includeTip: boolean;
  includePhotos: boolean;
  label: string;
}[] = [
  { includeTip: true, includePhotos: true, label: "Review + tip, with photos" },
  { includeTip: true, includePhotos: false, label: "Review + tip, no photos" },
  { includeTip: false, includePhotos: true, label: "Review only, with photos" },
  { includeTip: false, includePhotos: false, label: "Review only, no photos" },
];

export default function MarkCompleteButton({
  appointmentId,
  customerEmail,
  compact = false,
  tile = false,
}: {
  appointmentId: string;
  customerEmail?: string | null;
  compact?: boolean;
  tile?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState<(typeof OPTIONS)[number] | null>(null);
  const [email, setEmail] = useState(customerEmail ?? "");
  const [sending, setSending] = useState(false);
  // Haircut note step: shown first when this pet has no grooming note yet
  // for this visit, so the note gets written while the cut is fresh.
  const [noteInfo, setNoteInfo] = useState<CheckoutNoteInfo | null>(null);
  const [noteStep, setNoteStep] = useState<"loading" | "ask" | "done">(
    "loading",
  );
  const [noteText, setNoteText] = useState("");
  const [noteSaving, setNoteSaving] = useState(false);
  const [noteMsg, setNoteMsg] = useState("");
  const [noteError, setNoteError] = useState("");
  const ref = useRef<HTMLDivElement>(null);

  function close() {
    setOpen(false);
    setChosen(null);
    setEmail(customerEmail ?? "");
  }

  async function toggle() {
    if (open) {
      close();
      return;
    }
    setOpen(true);
    if (noteStep !== "loading") return;
    try {
      const info = await getCheckoutNoteInfo(appointmentId);
      setNoteInfo(info);
      setNoteStep(info?.needsNote ? "ask" : "done");
    } catch {
      // Never block checkout on the reminder.
      setNoteStep("done");
    }
  }

  async function saveNote(text: string, msg: string) {
    if (!noteInfo) return;
    setNoteSaving(true);
    setNoteError("");
    const res = await saveQuickGroomNote(noteInfo.petId, appointmentId, text);
    setNoteSaving(false);
    if (res.error) {
      setNoteError(res.error);
      return;
    }
    setNoteMsg(msg);
    setNoteStep("done");
  }

  function skipNote() {
    setNoteMsg("Note skipped. It'll show on your dashboard.");
    setNoteStep("done");
  }

  useEffect(() => {
    if (!open) return;
    function handleOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        close();
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- close() reads customerEmail via closure, which doesn't change per-render in a way that should re-arm this listener
  }, [open]);

  async function send() {
    if (!chosen) return;
    setSending(true);
    await markAppointmentComplete(
      appointmentId,
      chosen.includeTip,
      chosen.includePhotos,
      email.trim(),
    );
  }

  const triggerClass = tile
    ? "flex w-full flex-col items-center justify-center gap-1.5 rounded-2xl border border-accent-dark bg-accent-tint px-2 py-3 text-center transition-colors hover:bg-accent-dark hover:text-white"
    : compact
      ? "rounded-full border border-border px-4 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-accent-dark hover:text-accent-dark"
      : "rounded-full bg-accent px-6 py-2.5 text-sm font-medium text-white transition-colors hover:bg-accent-dark";

  return (
    <div ref={ref} className={tile ? "relative" : "relative inline-block"}>
      <button type="button" onClick={toggle} className={triggerClass}>
        {tile ? (
          <>
            <CheckoutIcon className="h-5 w-5" />
            <span className="text-xs font-medium">Checkout</span>
          </>
        ) : compact ? (
          "Mark Complete ▾"
        ) : (
          "Mark Complete / Sent Home ▾"
        )}
      </button>

      {open && (
        <div
          className={`absolute top-full z-20 mt-1 w-[min(19rem,calc(100vw-2.5rem))] rounded-xl border border-border bg-card p-1.5 shadow-lg ${
            tile ? "right-0" : "left-0"
          }`}
        >
          {noteStep === "loading" ? (
            <p className="px-3 py-2 text-xs text-muted">One moment…</p>
          ) : noteStep === "ask" && noteInfo ? (
            <div className="p-2">
              <p className="font-serif text-lg leading-tight text-foreground">
                How was {noteInfo.petName}&apos;s cut?
              </p>
              {(noteInfo.lastNote || noteInfo.chips.length > 0) && (
                <>
                  <p className="mt-1 text-[11px] text-muted">
                    {noteInfo.lastNote
                      ? "Last haircut note"
                      : "Grooming recipe"}
                    {noteInfo.lastNoteDate &&
                      ` (${new Date(noteInfo.lastNoteDate).toLocaleDateString(
                        "en-US",
                        {
                          month: "short",
                          day: "numeric",
                        },
                      )})`}
                    :
                  </p>
                  {noteInfo.lastNote ? (
                    <p className="mt-1 line-clamp-3 rounded-lg bg-background px-2.5 py-1.5 text-xs text-foreground/90">
                      {noteInfo.lastNote}
                    </p>
                  ) : (
                    <div className="mt-1 flex flex-wrap gap-1">
                      {noteInfo.chips.map((c) => (
                        <span
                          key={c}
                          className="rounded-full bg-accent-tint px-2 py-0.5 text-[11px] text-foreground/90"
                        >
                          {c}
                        </span>
                      ))}
                    </div>
                  )}
                  <button
                    type="button"
                    disabled={noteSaving}
                    onClick={() =>
                      saveNote(noteInfo.sameText, "Saved: same as last time.")
                    }
                    className="mt-3 w-full rounded-full bg-accent px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-accent-dark disabled:opacity-50"
                  >
                    Same as last time
                  </button>
                </>
              )}
              <label
                htmlFor={`quick-note-${appointmentId}`}
                className="mt-3 block text-[11px] font-medium text-foreground"
              >
                {noteInfo.lastNote || noteInfo.chips.length > 0
                  ? "Or, what was different?"
                  : "Quick haircut note"}
              </label>
              <textarea
                id={`quick-note-${appointmentId}`}
                rows={2}
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder="e.g. #5 on the body, matted behind the ears"
                className="mt-1 w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs text-foreground outline-none focus:border-accent-dark"
              />
              {noteError && (
                <p className="mt-1 text-[11px] text-red-600">{noteError}</p>
              )}
              <button
                type="button"
                disabled={noteSaving || !noteText.trim()}
                onClick={() => saveNote(noteText, "Note saved.")}
                className="mt-1.5 w-full rounded-full border border-border px-3 py-2 text-xs font-medium text-foreground transition-colors hover:border-accent-dark disabled:cursor-not-allowed disabled:opacity-50"
              >
                {noteSaving ? "Saving…" : "Save note"}
              </button>
              <button
                type="button"
                onClick={skipNote}
                className="mt-1.5 w-full px-3 py-1 text-[11px] text-muted underline underline-offset-2"
              >
                Skip for now
              </button>
            </div>
          ) : (
            <>
              {noteMsg && !chosen && (
                <p className="px-3 pt-1.5 pb-1 text-[11px] font-medium text-accent-dark">
                  {noteMsg}
                </p>
              )}
              {!chosen ? (
                OPTIONS.map((opt) => (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => setChosen(opt)}
                    className="block w-full rounded-lg px-3 py-2 text-left text-xs text-foreground/90 transition-colors hover:bg-accent-tint"
                  >
                    {opt.label}
                  </button>
                ))
              ) : (
                <div className="p-1.5">
                  <p className="text-xs font-medium text-foreground">
                    {chosen.label}
                  </p>
                  <label
                    className="mt-2 block text-[11px] text-muted"
                    htmlFor="mark-complete-email"
                  >
                    Send to
                  </label>
                  <input
                    id="mark-complete-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="customer@email.com"
                    className="mt-1 w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs text-foreground outline-none focus:border-accent-dark"
                  />
                  <p className="mt-1 text-[10px] text-muted">
                    Just for this email — won&apos;t change their saved email.
                  </p>
                  <div className="mt-2.5 flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => setChosen(null)}
                      disabled={sending}
                      className="flex-1 rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-accent-dark disabled:opacity-50"
                    >
                      Back
                    </button>
                    <button
                      type="button"
                      onClick={send}
                      disabled={sending || !email.trim()}
                      className="flex-1 rounded-lg bg-accent px-2.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-accent-dark disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {sending ? "Sending…" : "Send"}
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
