// Shared between the booking form (client) and the availability calculation
// (server) so the two can never drift out of sync.
export const BOOKING_HOURS = [8, 9, 10, 11, 12, 13, 14, 15, 16];

// Extra whole-hour slots shown only when the admin is booking/editing an
// appointment on a customer's behalf — kept separate from BOOKING_HOURS so
// customer-facing availability (and the admin's own blocked-slots picker)
// stay unaffected. 17 = 5 PM, 18 = 6 PM.
export const ADMIN_EXTRA_HOURS = [17, 18];

// Expands a list of whole hours into on-the-hour and half-past slots, e.g.
// [8, 9] -> [8, 8.5, 9, 9.5]. Slot times are represented as decimal hours
// throughout (9.5 = 9:30) so gap math (see minGapHoursFor) stays simple.
export function expandToHalfHourSlots(hours: number[]): number[] {
  return hours.flatMap((h) => [h, h + 0.5]);
}

// Every half-hour start time the owner can switch on in her weekly
// schedule (/admin/availability). 7:00 AM through 6:30 PM — inside the
// database's appointment_hour range (6 to 20).
export const SCHEDULE_SLOT_CHOICES: number[] = expandToHalfHourSlots([
  7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18,
]);

// Index = JavaScript weekday (0 = Sunday … 6 = Saturday), matching Date#getDay.
export const WEEKDAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

// A weekly schedule is 7 lists of open start times (decimal hours, 9.5 =
// 9:30), one per weekday. An empty list means closed all day, every week.
export type WeeklySchedule = number[][];

// Until the owner edits it: open every day, 8:00 AM to 4:30 PM, which is
// exactly what customers could book before the schedule was editable.
export const DEFAULT_WEEKLY_SCHEDULE: WeeklySchedule = Array.from({ length: 7 }, () =>
  expandToHalfHourSlots(BOOKING_HOURS),
);

// Turns whatever is stored into a safe schedule: 7 days, only known slot
// times, sorted, no duplicates. Anything malformed falls back to the default.
export function sanitizeWeeklySchedule(value: unknown): WeeklySchedule {
  if (!Array.isArray(value) || value.length !== 7) return DEFAULT_WEEKLY_SCHEDULE;
  return value.map((day, i) => {
    if (!Array.isArray(day)) return DEFAULT_WEEKLY_SCHEDULE[i];
    return Array.from(
      new Set(day.map(Number).filter((n) => SCHEDULE_SLOT_CHOICES.includes(n))),
    ).sort((a, b) => a - b);
  });
}

// Weekday of a YYYY-MM-DD date. Parsed at local noon so no time zone can
// tip it into the neighbouring day.
export function weekdayOfISODate(date: string): number {
  return new Date(`${date}T12:00:00`).getDay();
}

export function openSlotsForDate(schedule: WeeklySchedule, date: string): number[] {
  return schedule[weekdayOfISODate(date)] ?? [];
}

// Painted Paws' spacing rule: every appointment gets a minimum amount of
// breathing room around it so back-to-back grooms don't run into each
// other. Bigger dogs (over 50 lb) and pickup & drop-off trips both eat more of the day
// in practice, so they earn a wider berth. When checking two appointments
// against each other, use the larger of the two required gaps.
export function minGapHoursFor(
  weightLb: number | null | undefined,
  pickupDropoff: boolean,
): number {
  if (pickupDropoff) return 3;
  if (weightLb != null && weightLb > 50) return 2.5;
  return 2;
}

// The daily appointment cap now lives in pricing_config (see
// PricingConfig.maxAppointmentsPerDay) so it's admin-editable from
// /admin/pricing, instead of a hardcoded constant here.

// Pickup & drop-off requires enough notice to actually plan the trip, so it
// can't be booked for a slot starting less than this many hours from now.
export const PICKUP_MIN_LEAD_HOURS = 1;

// Customers can't book a slot that starts sooner than this from now.
export const MIN_ONLINE_BOOKING_LEAD_MINUTES = 30;

// A cancellation counts as a no-show once the appointment time has already
// passed. Admin-initiated cancellations get a grace window (in case the
// groomer is just tidying up the schedule shortly after start time).
export const NO_SHOW_GRACE_MINUTES = 15;

// After this many no-shows, online booking is disabled for the customer —
// they have to email to book instead.
export const MAX_NO_SHOWS = 3;
