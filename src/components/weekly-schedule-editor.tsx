"use client";

import { useState } from "react";
import {
  SCHEDULE_SLOT_CHOICES,
  WEEKDAY_NAMES,
  type WeeklySchedule,
} from "@/lib/booking-hours";
import { formatHour } from "@/lib/format";

// Monday first, the way people read a work week.
const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];

const slotLabel = (slot: number) => formatHour(Math.floor(slot), slot % 1 === 0 ? 0 : 30);

export default function WeeklyScheduleEditor({
  initial,
  action,
}: {
  initial: WeeklySchedule;
  action: (formData: FormData) => void;
}) {
  const [schedule, setSchedule] = useState<WeeklySchedule>(initial);
  // Remembers a day's times while it's switched to Closed, so switching it
  // back to Open restores them instead of starting from nothing.
  const [remembered, setRemembered] = useState<WeeklySchedule>(initial);
  const [saving, setSaving] = useState(false);

  const changed = JSON.stringify(schedule) !== JSON.stringify(initial);

  const setDay = (day: number, slots: number[]) =>
    setSchedule((s) => s.map((d, i) => (i === day ? [...slots].sort((a, b) => a - b) : d)));

  const toggleSlot = (day: number, slot: number) => {
    const cur = schedule[day];
    setDay(day, cur.includes(slot) ? cur.filter((s) => s !== slot) : [...cur, slot]);
  };

  const toggleOpen = (day: number) => {
    if (schedule[day].length > 0) {
      setRemembered((r) => r.map((d, i) => (i === day ? schedule[day] : d)));
      setDay(day, []);
    } else {
      const back = remembered[day].length > 0 ? remembered[day] : initial[day];
      setDay(day, back.length > 0 ? back : SCHEDULE_SLOT_CHOICES.filter((s) => s >= 8 && s < 17));
    }
  };

  const copyToOpenDays = (from: number) =>
    setSchedule((s) => s.map((d, i) => (i === from || d.length === 0 ? d : [...s[from]])));

  return (
    <form action={action} onSubmit={() => setSaving(true)}>
      <input type="hidden" name="weeklySchedule" value={JSON.stringify(schedule)} />
      <div className="space-y-3">
        {DAY_ORDER.map((day) => {
          const slots = schedule[day];
          const open = slots.length > 0;
          return (
            <div key={day} className="rounded-2xl border border-border bg-background p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={open}
                    aria-label={`${WEEKDAY_NAMES[day]} open`}
                    onClick={() => toggleOpen(day)}
                    className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
                      open ? "bg-accent" : "bg-border"
                    }`}
                  >
                    <span
                      className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${
                        open ? "left-6" : "left-1"
                      }`}
                    />
                  </button>
                  <div>
                    <p className="font-medium text-foreground">{WEEKDAY_NAMES[day]}</p>
                    <p className="text-xs text-muted">
                      {open
                        ? `${slots.length} time${slots.length === 1 ? "" : "s"} · ${slotLabel(slots[0])} to ${slotLabel(slots[slots.length - 1])}`
                        : "Closed every week"}
                    </p>
                  </div>
                </div>
                {open && (
                  <button
                    type="button"
                    onClick={() => copyToOpenDays(day)}
                    className="text-xs font-medium text-accent-dark underline underline-offset-2 hover:text-accent"
                  >
                    Use these times on every open day
                  </button>
                )}
              </div>

              {open && (
                <div className="mt-3 grid grid-cols-3 gap-1.5 sm:grid-cols-6">
                  {SCHEDULE_SLOT_CHOICES.map((slot) => {
                    const on = slots.includes(slot);
                    return (
                      <button
                        key={slot}
                        type="button"
                        aria-pressed={on}
                        onClick={() => toggleSlot(day, slot)}
                        className={`min-h-10 rounded-xl border-2 px-2 text-xs font-medium transition-colors ${
                          on
                            ? "border-accent bg-accent text-white"
                            : "border-border bg-card text-muted line-through decoration-muted/50 hover:border-accent-dark/60"
                        }`}
                      >
                        {slotLabel(slot)}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={!changed || saving}
          className="rounded-full bg-accent px-6 py-2.5 text-sm font-medium text-white transition-colors hover:bg-accent-dark disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? "Saving…" : "Save weekly hours"}
        </button>
        {changed && !saving && (
          <button
            type="button"
            onClick={() => {
              setSchedule(initial);
              setRemembered(initial);
            }}
            className="text-sm font-medium text-muted hover:text-foreground"
          >
            Undo changes
          </button>
        )}
      </div>
    </form>
  );
}
