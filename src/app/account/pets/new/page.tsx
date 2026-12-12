import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createPet } from "@/app/account/pets/actions";
import PetForm from "@/components/pet-form";
import { getPricingConfig } from "@/lib/pricing/config";
import {
  BUSINESS_PHONE_DISPLAY,
  BUSINESS_PHONE_TEL,
} from "@/lib/notifications/templates";

export default async function NewPetPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; next?: string }>;
}) {
  const { error, next } = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ count: petCount }, config] = await Promise.all([
    supabase
      .from("pets")
      .select("id", { count: "exact", head: true })
      .eq("owner_id", user.id),
    getPricingConfig(),
  ]);
  // A brand-new customer (no pets yet) sees where they are in sign-up →
  // pet → booking, so it's clear booking is the very next step.
  const isFirstPet = !petCount;
  const safeNext =
    next && next.startsWith("/") && !next.startsWith("//") ? next : undefined;

  return (
    <div className="mx-auto max-w-5xl px-6 py-14">
      {isFirstPet && !safeNext && (
        <ol
          aria-label="Your progress"
          className="flex flex-wrap items-center gap-2 text-sm font-medium"
        >
          <li className="flex items-center gap-2 text-accent-dark">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-accent text-white">
              <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M5 12l5 5 9-10" />
              </svg>
            </span>
            Account
          </li>
          <li aria-hidden="true" className="h-0.5 w-7 bg-accent" />
          <li className="flex items-center gap-2 text-foreground" aria-current="step">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-accent text-xs text-white">
              2
            </span>
            Your pet
          </li>
          <li aria-hidden="true" className="h-0.5 w-7 bg-border" />
          <li className="flex items-center gap-2 text-muted">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-border/70 text-xs">
              3
            </span>
            Book
          </li>
        </ol>
      )}

      <h1 className="mt-6 font-serif text-3xl text-foreground sm:text-4xl">
        Tell us about your pet
      </h1>
      <p className="mt-3 text-sm text-foreground/80 sm:text-base">
        {safeNext
          ? "You only do this once. We'll keep it on file for every visit."
          : "About a minute, and you only do it once. Then you're straight on to picking a time."}
      </p>

      {error && (
        <p className="mt-6 rounded-xl border border-border bg-accent-tint px-4 py-3 text-sm text-foreground">
          {error}
        </p>
      )}

      <div className="mt-8">
        <PetForm
          action={createPet}
          submitLabel={safeNext ? "Save {name}" : "Save {name} and pick a time"}
          pricing={config}
          hiddenFields={safeNext ? { next: safeNext } : undefined}
        />
      </div>

      <p className="mt-6 text-sm text-muted">
        Questions? Call or text{" "}
        <a href={`tel:${BUSINESS_PHONE_TEL}`} className="text-accent-dark hover:underline">
          {BUSINESS_PHONE_DISPLAY}
        </a>
        .
      </p>
    </div>
  );
}
