import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import BookingFlow from "@/components/booking-flow";
import MetaInitiateCheckoutEvent from "@/components/meta-initiate-checkout-event";
import { isBlockedFromOnlineBooking } from "@/app/book/actions";
import { getPricingConfig } from "@/lib/pricing/config";
import { choicesFromAppointment } from "@/lib/book-again";
import { formatServiceLabel } from "@/lib/pricing/pricing";
import {
  BUSINESS_EMAIL,
  BUSINESS_PHONE_DISPLAY,
  BUSINESS_PHONE_TEL,
} from "@/lib/notifications/templates";

export default async function BookPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; pet?: string; again?: string }>;
}) {
  const { error, pet: preselectedPetId, again: againId } = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return (
      <div className="mx-auto max-w-md px-6 py-20 text-center">
        <p className="text-sm font-medium tracking-wide text-accent-dark uppercase">
          Book an appointment
        </p>
        <h1 className="mt-3 font-serif text-3xl text-foreground">
          Let&apos;s get you set up
        </h1>
        <p className="mt-4 text-muted">
          Log in or create a free account to book. It&apos;s where we keep
          your pet&apos;s info on file so you never have to re-enter it.
        </p>
        <div className="mt-8 flex justify-center gap-4">
          <Link
            href="/login"
            className="rounded-full bg-accent px-6 py-2.5 text-sm font-medium text-white transition-colors hover:bg-accent-dark"
          >
            Log In
          </Link>
          <Link
            href="/signup"
            className="rounded-full bg-accent px-6 py-2.5 text-sm font-medium text-white hover:bg-accent-dark"
          >
            Create Account
          </Link>
        </div>
      </div>
    );
  }

  if (await isBlockedFromOnlineBooking(supabase, user.id)) {
    return (
      <div className="mx-auto max-w-md px-6 py-20 text-center">
        <p className="text-sm font-medium tracking-wide text-accent-dark uppercase">
          Book an appointment
        </p>
        <h1 className="mt-3 font-serif text-3xl text-foreground">
          Please email to book
        </h1>
        <p className="mt-4 text-muted">
          Online booking isn&apos;t available for this account right now.
          Please email us to book your next appointment.
        </p>
        <a
          href="mailto:booking@paintedpawsaustin.com"
          className="mt-8 inline-block rounded-full bg-accent px-6 py-2.5 text-sm font-medium text-white hover:bg-accent-dark"
        >
          Email booking@paintedpawsaustin.com
        </a>
      </div>
    );
  }

  const { data: pets } = await supabase
    .from("pets")
    .select("*")
    .eq("owner_id", user.id)
    .eq("is_active", true)
    .eq("do_not_book", false)
    .order("created_at", { ascending: true });

  const config = await getPricingConfig();

  // "Book again": start from one of this customer's own past visits, with
  // the same pet, service and extras picked. Day and time stay open.
  let againPetId: string | undefined;
  let againInitial: ReturnType<typeof choicesFromAppointment> | undefined;
  let againLabel = "";
  if (againId && pets) {
    const { data: past } = await supabase
      .from("appointments")
      .select("id, pet_id, service, add_ons")
      .eq("id", againId)
      .eq("customer_id", user.id)
      .maybeSingle();
    const againPet = past ? pets.find((p) => p.id === past.pet_id) : undefined;
    if (past && againPet) {
      againPetId = againPet.id;
      againInitial = choicesFromAppointment(past, againPet.species);
      againLabel = `${againPet.name}'s last visit: ${formatServiceLabel(past.service)}${past.add_ons?.length ? ", extras included" : ""}`;
    }
  }

  if (!pets || pets.length === 0) {
    return (
      <div className="mx-auto max-w-md px-6 py-20 text-center">
        <p className="text-sm font-medium tracking-wide text-accent-dark uppercase">
          Book an appointment
        </p>
        <h1 className="mt-3 font-serif text-3xl text-foreground">
          Add your pet first
        </h1>
        <p className="mt-4 text-muted">
          You&apos;ll need a saved pet profile before booking. It&apos;s a
          one-time step.
        </p>
        <Link
          href="/account/pets/new"
          className="mt-8 inline-block rounded-full bg-accent px-6 py-2.5 text-sm font-medium text-white hover:bg-accent-dark"
        >
          Add a Pet
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-6 py-16">
      <MetaInitiateCheckoutEvent />
      <p className="text-sm font-medium tracking-wide text-accent-dark uppercase">
        Book an appointment
      </p>
      <h1 className="mt-3 font-serif text-3xl text-foreground">
        Reserve a Spot
      </h1>
      <p className="mt-2 text-sm text-muted">
        Questions or concerns? Call/text{" "}
        <a href={`tel:${BUSINESS_PHONE_TEL}`} className="text-accent-dark hover:underline">
          {BUSINESS_PHONE_DISPLAY}
        </a>{" "}
        or email{" "}
        <a href={`mailto:${BUSINESS_EMAIL}`} className="text-accent-dark hover:underline">
          {BUSINESS_EMAIL}
        </a>
        .
      </p>

      {error && (
        <p className="mt-6 rounded-xl border border-border bg-accent-tint px-4 py-3 text-sm text-foreground">
          {error}
        </p>
      )}

      {againInitial && (
        <p className="mt-6 rounded-xl border border-accent/40 bg-accent-tint px-4 py-3 text-sm text-foreground">
          We picked the same as {againLabel}. Just choose a day and time,
          or change anything you like.
        </p>
      )}

      <div className="mt-8">
        <BookingFlow
          pets={pets}
          config={config}
          customerId={user.id}
          initialPetId={againPetId ?? preselectedPetId}
          initial={againInitial}
        />
      </div>
    </div>
  );
}
