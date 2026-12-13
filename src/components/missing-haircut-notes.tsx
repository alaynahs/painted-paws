"use client";

import { useState } from "react";
import Link from "next/link";
import { saveQuickGroomNote } from "@/app/admin/actions";

export interface MissingNoteItem {
  appointmentId: string;
  petId: string;
  petName: string;
  breed: string;
  dayLabel: string;
  sameText: string;
  hasHistory: boolean;
}

// Dashboard reminder: finished grooms from the past week with no haircut
// note yet. Only renders when something is missing, and hides itself once
// everything is caught up.
export default function MissingHaircutNotes({ items }: { items: MissingNoteItem[] }) {
  const [doneIds, setDoneIds] = useState<string[]>([]);
  const [writing, setWriting] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState("");

  const left = items.filter((i) => !doneIds.includes(i.appointmentId));
  if (items.length === 0) return null;

  async function save(item: MissingNoteItem, note: string) {
    setSaving(item.appointmentId);
    setError("");
    const res = await saveQuickGroomNote(item.petId, item.appointmentId, note);
    setSaving(null);
    if (res.error) {
      setError(res.error);
      return;
    }
    setDoneIds((d) => [...d, item.appointmentId]);
    setWriting(null);
    setText("");
  }

  if (left.length === 0) {
    return (
      <section className="mt-6 rounded-2xl border border-border bg-card p-5">
        <p className="text-sm font-medium text-accent-dark">
          ✓ All caught up on haircut notes.
        </p>
      </section>
    );
  }

  return (
    <section className="mt-6 rounded-2xl border border-pastel-yellow bg-pastel-yellow/25 p-5">
      <h2 className="font-serif text-xl text-foreground">
        {left.length} haircut {left.length === 1 ? "note" : "notes"} to add
      </h2>
      <p className="mt-0.5 text-sm text-muted">
        Finished grooms from the past week with no haircut note.
      </p>
      <ul className="mt-2">
        {left.map((item) => (
          <li key={item.appointmentId} className="border-t border-pastel-yellow py-3 first:mt-1">
            <p className="text-sm">
              <Link href={`/admin/appointments/${item.appointmentId}`} className="font-semibold text-foreground hover:text-accent-dark">
                {item.petName}
              </Link>{" "}
              <span className="text-muted">
                {item.breed ? `${item.breed} · ` : ""}
                {item.dayLabel}
              </span>
            </p>
            {writing === item.appointmentId ? (
              <div className="mt-2">
                <label htmlFor={`missing-note-${item.appointmentId}`} className="sr-only">
                  Haircut note for {item.petName}
                </label>
                <textarea
                  id={`missing-note-${item.appointmentId}`}
                  rows={2}
                  autoFocus
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="e.g. #5 on the body, teddy bear face"
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-accent-dark"
                />
                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={!text.trim() || saving === item.appointmentId}
                    onClick={() => save(item, text)}
                    className="rounded-full bg-accent px-4 py-1.5 text-sm font-medium text-white transition-colors hover:bg-accent-dark disabled:opacity-50"
                  >
                    {saving === item.appointmentId ? "Saving…" : "Save note"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setWriting(null);
                      setText("");
                    }}
                    className="rounded-full border border-border bg-card px-4 py-1.5 text-sm font-medium text-foreground"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-2 flex flex-wrap gap-2">
                {item.hasHistory && (
                  <button
                    type="button"
                    disabled={saving === item.appointmentId}
                    onClick={() => save(item, item.sameText)}
                    className="rounded-full border border-border bg-card px-4 py-1.5 text-sm font-medium text-foreground transition-colors hover:border-accent-dark disabled:opacity-50"
                  >
                    {saving === item.appointmentId ? "Saving…" : "Same as last time"}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setWriting(item.appointmentId);
                    setText("");
                  }}
                  className="rounded-full border border-border bg-card px-4 py-1.5 text-sm font-medium text-foreground transition-colors hover:border-accent-dark"
                >
                  Write a note
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
    </section>
  );
}
