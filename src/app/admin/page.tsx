import Link from "next/link";
import { requireAdmin } from "@/lib/supabase/admin";
import AppointmentListCard from "@/components/appointment-list-card";
import AdminTodayCard from "@/components/admin-today-card";
import { getPricingConfig } from "@/lib/pricing/config";
import { weekdayOfISODate } from "@/lib/booking-hours";
import { todayInCentral } from "@/lib/format";
import MissingHaircutNotes, {
  type MissingNoteItem,
} from "@/components/missing-haircut-notes";
import {
  recipeChips,
  sameAsLastTimeNote,
  visitDayStartUTC,
} from "@/lib/checkout-notes";

function parseISO(s: string) {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function toISO(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function addDays(dateStr: string, n: number) {
  const d = parseISO(dateStr);
  d.setDate(d.getDate() + n);
  return toISO(d);
}

// The business's own "today" (Central time), not the server's, which runs
// in UTC and would flip to tomorrow around 6-7pm.
function todayISO() {
  return todayInCentral();
}

// Always show a full calendar week, Monday through Sunday, rather than a
// rolling 7 days from whatever day it happens to be.
function mondayOf(dateStr: string) {
  const d = parseISO(dateStr);
  const daysSinceMonday = (d.getDay() + 6) % 7; // Sun=0 -> 6, Mon=1 -> 0, ...
  return addDays(dateStr, -daysSinceMonday);
}

function formatDayHeader(dateStr: string) {
  return parseISO(dateStr).toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}

type AdminSupabase = Awaited<ReturnType<typeof requireAdmin>>["supabase"];

interface NotePet {
  id: string;
  name: string;
  breed?: string | null;
  groom_recipe?: unknown;
}

// Completed visits from the last 7 days whose pet got no grooming note on or
// after the visit day. Any failure just hides the reminder.
async function getMissingHaircutNotes(
  supabase: AdminSupabase,
): Promise<MissingNoteItem[]> {
  const today = todayISO();
  const since = addDays(today, -6);
  const { data: visits, error } = await supabase
    .from("appointments")
    .select("id, appointment_date, pet_id, pets(*)")
    .eq("status", "completed")
    .gte("appointment_date", since)
    .lte("appointment_date", today)
    .order("appointment_date", { ascending: false });
  if (error || !visits?.length) return [];

  const petIds = [...new Set(visits.map((v) => v.pet_id).filter(Boolean))];
  if (petIds.length === 0) return [];
  const { data: notes } = await supabase
    .from("groom_notes")
    .select("pet_id, note, created_at")
    .in("pet_id", petIds)
    .eq("note_type", "grooming")
    .order("created_at", { ascending: false });

  const latestByPet = new Map<string, { note: string; created_at: string }>();
  for (const n of notes ?? []) {
    if (!latestByPet.has(n.pet_id)) latestByPet.set(n.pet_id, n);
  }

  const items: MissingNoteItem[] = [];
  for (const v of visits) {
    const raw = v.pets as unknown as NotePet | NotePet[] | null;
    const pet = Array.isArray(raw) ? raw[0] : raw;
    if (!pet) continue;
    const last = latestByPet.get(pet.id);
    if (last && last.created_at >= visitDayStartUTC(v.appointment_date)) continue;
    const chips = recipeChips(pet.groom_recipe);
    items.push({
      appointmentId: v.id,
      petId: pet.id,
      petName: pet.name,
      breed: pet.breed ?? "",
      dayLabel: parseISO(v.appointment_date).toLocaleDateString("en-US", {
        weekday: "short",
        month: "short",
        day: "numeric",
      }),
      sameText: sameAsLastTimeNote(last?.note ?? null, chips),
      hasHistory: !!last || chips.length > 0,
    });
  }
  return items;
}

export default async function AdminDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ start?: string }>;
}) {
  const { supabase } = await requireAdmin();
  const { start: startParam } = await searchParams;
  const start = mondayOf(startParam || todayISO());
  const end = addDays(start, 6);
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));

  const { data: appointments } = await supabase
    .from("appointments")
    .select(
      "*, pets(id, name, species), profiles:customer_id(full_name, phone, email)",
    )
    .neq("status", "cancelled")
    .gte("appointment_date", start)
    .lte("appointment_date", end)
    .order("appointment_hour", { ascending: true })
    .order("appointment_minute", { ascending: true });

  // Today's dogs and the next 7 days, for the "Today" card at the top.
  const today = todayISO();
  const next7End = addDays(today, 6);
  const [{ data: todaysAppointments }, { data: upcoming }, { data: blocks }, config] =
    await Promise.all([
      supabase
        .from("appointments")
        .select(
          "*, pets(id, name, species), profiles:customer_id(full_name, phone, email)",
        )
        .neq("status", "cancelled")
        .eq("appointment_date", today)
        .order("appointment_hour", { ascending: true })
        .order("appointment_minute", { ascending: true }),
      supabase
        .from("appointments")
        .select("appointment_date")
        .neq("status", "cancelled")
        .gte("appointment_date", today)
        .lte("appointment_date", next7End),
      supabase
        .from("blocked_slots")
        .select("blocked_date")
        .is("blocked_hour", null)
        .gte("blocked_date", today)
        .lte("blocked_date", next7End),
      getPricingConfig(),
    ]);

  // Open spots = room left under the daily limit on each open day (not a
  // closed weekday, not a fully blocked day), today through 6 days out.
  const blockedDays = new Set((blocks ?? []).map((b) => b.blocked_date as string));
  const countByDay = new Map<string, number>();
  for (const a of upcoming ?? []) {
    const d = a.appointment_date as string;
    countByDay.set(d, (countByDay.get(d) ?? 0) + 1);
  }
  let openSpots = 0;
  for (let i = 0; i < 7; i++) {
    const d = addDays(today, i);
    if (blockedDays.has(d)) continue;
    if ((config.weeklySchedule[weekdayOfISODate(d)] ?? []).length === 0) continue;
    openSpots += Math.max(0, config.maxAppointmentsPerDay - (countByDay.get(d) ?? 0));
  }

  const byDay: Record<string, NonNullable<typeof appointments>> = {};
  for (const day of days) byDay[day] = [];
  for (const appt of appointments ?? []) {
    if (byDay[appt.appointment_date]) {
      byDay[appt.appointment_date].push(appt);
    }
  }

  const missingNotes = await getMissingHaircutNotes(supabase);

  const prevStart = addDays(start, -7);
  const nextStart = addDays(start, 7);

  return (
    <div className="mx-auto max-w-4xl px-6 py-16">
      <p className="text-sm font-medium tracking-wide text-accent-dark uppercase">
        Admin
      </p>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-serif text-3xl text-foreground">Schedule</h1>
        <div className="flex flex-wrap gap-3">
          <Link
            href="/admin/grid"
            className="rounded-full border border-border px-5 py-2 text-sm font-medium text-foreground transition-colors hover:border-accent-dark hover:text-accent-dark"
          >
            Grid view
          </Link>
          <Link
            href="/admin/calendar"
            className="rounded-full border border-border px-5 py-2 text-sm font-medium text-foreground transition-colors hover:border-accent-dark hover:text-accent-dark"
          >
            Month view
          </Link>
          <Link
            href="/admin/month-list"
            className="rounded-full border border-border px-5 py-2 text-sm font-medium text-foreground transition-colors hover:border-accent-dark hover:text-accent-dark"
          >
            View all
          </Link>
          <Link
            href="/admin/availability"
            className="rounded-full border border-border px-5 py-2 text-sm font-medium text-foreground transition-colors hover:border-accent-dark hover:text-accent-dark"
          >
            Availability
          </Link>
        </div>
      </div>

      <AdminTodayCard
        dateLabel={formatDayHeader(today)}
        appointments={todaysAppointments ?? []}
        openSpots={openSpots}
      />

      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Link
          href="/admin/pricing"
          className="rounded-xl border border-border bg-card p-4 text-center text-sm font-medium whitespace-nowrap text-foreground transition-colors hover:border-accent-dark hover:text-accent-dark"
        >
          Pricing
        </Link>
        <Link
          href="/admin/quick-quote"
          className="rounded-xl border border-border bg-card p-4 text-center text-sm font-medium whitespace-nowrap text-foreground transition-colors hover:border-accent-dark hover:text-accent-dark"
        >
          Quick Quote
        </Link>
        <Link
          href="/admin/photos"
          className="rounded-xl border border-border bg-card p-4 text-center text-sm font-medium whitespace-nowrap text-foreground transition-colors hover:border-accent-dark hover:text-accent-dark"
        >
          Manage Photos
        </Link>
        <Link
          href="/admin/coupons"
          className="rounded-xl border border-border bg-card p-4 text-center text-sm font-medium whitespace-nowrap text-foreground transition-colors hover:border-accent-dark hover:text-accent-dark"
        >
          Coupons
        </Link>
        <Link
          href="/admin/follow-ups"
          className="rounded-xl border border-border bg-card p-4 text-center text-sm font-medium whitespace-nowrap text-foreground transition-colors hover:border-accent-dark hover:text-accent-dark"
        >
          Follow-Up Log
        </Link>
        <Link
          href="/admin/revenue"
          className="rounded-xl border border-border bg-card p-4 text-center text-sm font-medium whitespace-nowrap text-foreground transition-colors hover:border-accent-dark hover:text-accent-dark"
        >
          Revenue
        </Link>
        <Link
          href="/admin/giveaway"
          className="rounded-xl border border-border bg-card p-4 text-center text-sm font-medium whitespace-nowrap text-foreground transition-colors hover:border-accent-dark hover:text-accent-dark"
        >
          Giveaway
        </Link>
      </div>

      <MissingHaircutNotes items={missingNotes} />

      <div className="mt-6 flex items-center justify-between gap-4">
        <Link
          href={`/admin?start=${prevStart}`}
          className="shrink-0 rounded-full border border-border px-5 py-2.5 text-sm whitespace-nowrap font-medium text-foreground transition-colors hover:border-accent-dark hover:text-accent-dark"
        >
          ← Previous week
        </Link>
        <p className="text-center text-sm text-muted">
          {formatDayHeader(start)} – {formatDayHeader(end)}
        </p>
        <Link
          href={`/admin?start=${nextStart}`}
          className="shrink-0 rounded-full border border-border px-5 py-2.5 text-sm whitespace-nowrap font-medium text-foreground transition-colors hover:border-accent-dark hover:text-accent-dark"
        >
          Next week →
        </Link>
      </div>

      <div className="mt-8 space-y-6">
        {days.map((day) => (
          <section
            key={day}
            className={`rounded-2xl border p-5 ${
              day === today ? "border-accent bg-accent-tint" : "border-border bg-card"
            }`}
          >
            <h2 className="font-serif text-lg text-foreground">
              {formatDayHeader(day)}
              {day === today ? " (today)" : ""}
            </h2>
            {day === today ? (
              <p className="mt-3 text-sm text-muted">
                {byDay[day].length === 0
                  ? "No dogs. Shown at the top."
                  : `${byDay[day].length} ${byDay[day].length === 1 ? "dog" : "dogs"}. Shown at the top.`}
              </p>
            ) : byDay[day].length > 0 ? (
              <div className="mt-3 space-y-3">
                {byDay[day].map((appt) => (
                  <AppointmentListCard key={appt.id} appt={appt} />
                ))}
              </div>
            ) : (
              <p className="mt-3 text-sm text-muted">
                No appointments scheduled.
              </p>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
