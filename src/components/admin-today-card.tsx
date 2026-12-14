import AppointmentListCard, {
  type AppointmentListItem,
} from "@/components/appointment-list-card";

function plural(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`;
}

// Top of the owner dashboard: today's dogs plus one quick summary line
// (dogs today, money expected, who hasn't paid, open spots in the next
// 7 days), so the first thing on screen each morning is the day itself.
export default function AdminTodayCard({
  dateLabel,
  appointments,
  openSpots,
}: {
  dateLabel: string;
  appointments: AppointmentListItem[];
  openSpots: number;
}) {
  const expected = appointments.reduce(
    (sum, a) => sum + (Number(a.price) || 0),
    0,
  );
  const unpaid = appointments
    .filter(
      (a) =>
        a.payment_status === "unpaid" || a.payment_status === "deposit_paid",
    )
    .map((a) => a.pets?.name ?? "Unknown pet");

  const stat =
    "rounded-xl bg-accent-tint px-3 py-2 sm:bg-transparent sm:p-0";

  return (
    <section className="mt-6 rounded-2xl border-2 border-accent bg-card p-5">
      <h2 className="font-serif text-2xl text-foreground">
        Today · {dateLabel}
      </h2>

      <div className="mt-3 grid grid-cols-2 gap-2 text-sm text-foreground/90 sm:flex sm:flex-wrap sm:items-baseline sm:gap-x-6 sm:gap-y-1 sm:text-base">
        <p className={stat}>
          <span className="font-semibold text-foreground">
            {plural(appointments.length, "dog", "dogs")}
          </span>{" "}
          today
        </p>
        <p className={stat}>
          <span className="font-semibold text-foreground">${expected}</span>{" "}
          expected
        </p>
        <p className={stat}>
          {unpaid.length > 0 ? (
            <>
              Not paid:{" "}
              <span className="font-semibold text-foreground">
                {unpaid.join(", ")}
              </span>
            </>
          ) : appointments.length > 0 ? (
            "Everyone's paid"
          ) : (
            "Nothing to collect"
          )}
        </p>
        <p className={stat}>
          <span className="font-semibold text-foreground">
            {plural(openSpots, "open spot", "open spots")}
          </span>{" "}
          in the next 7 days
        </p>
      </div>

      {appointments.length > 0 ? (
        <div className="mt-4 space-y-3">
          {appointments.map((appt) => (
            <AppointmentListCard key={appt.id} appt={appt} />
          ))}
        </div>
      ) : (
        <p className="mt-4 rounded-xl bg-accent-tint px-4 py-3 text-sm text-foreground/90">
          No dogs booked today.
        </p>
      )}
    </section>
  );
}
