import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import BookingFlow from "@/components/booking-flow";
import MetaInitiateCheckoutEvent from "@/components/meta-initiate-checkout-event";
import { isBlockedFromOnlineBooking } from "@/app/book/actions";
import { getPricingConfig } from "@/lib/pricing/config";
import { choicesFromAppointment } from "@/lib/book-again";
import PetForm from "@/components/pet-form";
import {
  saveGuestPet,
  startGuestBooking,
  startGuestBookingWithGoogle,
} from "@/app/book/guest-actions";
import {
  ensureGuestPet,
  guestPetForBooking,
  readGuestChoices,
  readGuestPet,
} from "@/lib/guest-booking";
import { formatServiceLabel } from "@/lib/pricing/pricing";
import {
  BUSINESS_EMAIL,
  BUSINESS_PHONE_DISPLAY,
  BUSINESS_PHONE_TEL,
} from "@/lib/notifications/templates";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta(
  "Book a Grooming Appointment Online | Painted Paws",
  "Add your pet, see your price and pick a time in a couple of minutes. No account needed to start.",
);

export default async function BookPage({
  searchParams,
}: {
  searchParams: Promise<{
    error?: string;
    pet?: string;
    again?: string;
    resume?: string;
  }>;
}) {
  const {
    error,
    pet: preselectedPetId,
    again: againId,
    resume,
  } = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // No account yet: let them describe their pet, see prices and pick a time
  // first. They're only asked who they are at the very last step.
  if (!user) {
    const [guestPet, guestChoices, config] = await Promise.all([
      readGuestPet(),
      readGuestChoices(),
      getPricingConfig(),
    ]);
    const editingPet = !guestPet || preselectedPetId === "edit";
    const contactLine = (
      <p className="mt-2 text-sm text-muted">
        Questions? Call or text{" "}
        <a href={`tel:${BUSINESS_PHONE_TEL}`} className="text-accent-dark hover:underline">
          {BUSINESS_PHONE_DISPLAY}
        </a>{" "}
        or email{" "}
        <a href={`mailto:${BUSINESS_EMAIL}`} className="text-accent-dark hover:underline">
          {BUSINESS_EMAIL}
        </a>
        .
      </p>
    );

    return (
      <div className="mx-auto max-w-5xl px-6 py-14">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <p className="text-sm font-medium tracking-wide text-accent-dark uppercase">
            Book an appointment
          </p>
          <p className="text-sm text-muted">
            Been here before?{" "}
            <Link
              href="/login?next=%2Fbook"
              className="font-medium text-accent-dark underline underline-offset-4 hover:text-accent"
            >
              Log in
            </Link>
          </p>
        </div>
        <h1 className="mt-3 font-serif text-3xl text-foreground sm:text-4xl">
          {editingPet ? "Tell us about your pet" : "Reserve a Spot"}
        </h1>
        {editingPet ? (
          <p className="mt-2 text-sm text-foreground/80 sm:text-base">
            No account needed to look. Add your pet to see your prices and
            our open times.
          </p>
        ) : (
          contactLine
        )}

        {error && (
          <p className="mt-6 rounded-xl border border-border bg-accent-tint px-4 py-3 text-sm text-foreground">
            {error}
          </p>
        )}

        <div className="mt-8">
          {editingPet || !guestPet ? (
            <PetForm
              action={saveGuestPet}
              submitLabel="See times for {name}"
              pricing={config}
              defaultValues={
                guestPet
                  ? {
                      name: guestPet.name,
                      species: guestPet.species,
                      breed: guestPet.breed,
                      coat: guestPet.coat,
                      weightLb: guestPet.weightLb,
                      color: guestPet.color,
                      healthConcerns: guestPet.healthConcerns,
                      birthDate: guestPet.birthDate,
                    }
                  : undefined
              }
            />
          ) : (
            <BookingFlow
              pets={[guestPetForBooking(guestPet)]}
              config={config}
              guest={{
                detailsAction: startGuestBooking,
                googleAction: startGuestBookingWithGoogle,
                editPetHref: "/book?pet=edit",
              }}
              // Sent back with a problem at the last step (e.g. a mistyped
              // email): reopen it with their picks still in place.
              initial={error && guestChoices ? guestChoices : undefined}
              initialStep={error && guestChoices ? 4 : undefined}
            />
          )}
        </div>

        {editingPet && contactLine}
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

  // Coming back from the guest flow (just made an account, or logged in to
  // an existing one): save the pet they described if it isn't on the
  // account yet, and reopen their picks on the waiver-and-payment step.
  let resumePetId: string | undefined;
  let resumeChoices: Awaited<ReturnType<typeof readGuestChoices>> = null;
  let petList = pets;
  if (resume === "1") {
    const [guestPet, guestChoices] = await Promise.all([
      readGuestPet(),
      readGuestChoices(),
    ]);
    if (guestPet) {
      resumePetId = (await ensureGuestPet(supabase, user.id, guestPet)) ?? undefined;
      if (resumePetId && !(pets ?? []).some((p) => p.id === resumePetId)) {
        const { data: refreshed } = await supabase
          .from("pets")
          .select("*")
          .eq("owner_id", user.id)
          .eq("is_active", true)
          .eq("do_not_book", false)
          .order("created_at", { ascending: true });
        petList = refreshed;
      }
    }
    // Their picks only make sense for the pet they were made for.
    const resumePet = (petList ?? []).find((p) =>
      resumePetId
        ? p.id === resumePetId
        : petList?.length === 1,
    );
    if (guestChoices && resumePet) {
      resumePetId = resumePet.id;
      resumeChoices = guestChoices;
    }
  }

  // "Book again": start from one of this customer's own past visits, with
  // the same pet, service and extras picked. Day and time stay open.
  let againPetId: string | undefined;
  let againInitial: ReturnType<typeof choicesFromAppointment> | undefined;
  let againLabel = "";
  if (againId && petList) {
    const { data: past } = await supabase
      .from("appointments")
      .select("id, pet_id, service, add_ons")
      .eq("id", againId)
      .eq("customer_id", user.id)
      .maybeSingle();
    const againPet = past ? petList.find((p) => p.id === past.pet_id) : undefined;
    if (past && againPet) {
      againPetId = againPet.id;
      againInitial = choicesFromAppointment(past, againPet.species);
      againLabel = `${againPet.name}'s last visit: ${formatServiceLabel(past.service)}${past.add_ons?.length ? ", extras included" : ""}`;
    }
  }

  if (!petList || petList.length === 0) {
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

      {resumeChoices && (
        <p className="mt-6 rounded-xl border border-accent/40 bg-accent-tint px-4 py-3 text-sm text-foreground">
          You&apos;re all set up. Everything you picked is saved below.
          Just sign the waiver and pay to lock in your time.
        </p>
      )}

      {againInitial && !resumeChoices && (
        <p className="mt-6 rounded-xl border border-accent/40 bg-accent-tint px-4 py-3 text-sm text-foreground">
          We picked the same as {againLabel}. Just choose a day and time,
          or change anything you like.
        </p>
      )}

      <div className="mt-8">
        <BookingFlow
          pets={petList}
          config={config}
          customerId={user.id}
          initialPetId={resumePetId ?? againPetId ?? preselectedPetId}
          initial={resumeChoices ?? againInitial}
          initialStep={resumeChoices ? 4 : undefined}
        />
      </div>
    </div>
  );
}
