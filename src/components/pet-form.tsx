"use client";

import { useMemo, useState } from "react";
import {
  DOG_BREEDS,
  CAT_BREEDS,
  findBreed,
  findCatBreed,
  isDoodleMixBreed,
  isMinimalCoatDiscountBreed,
  type CoatLength,
} from "@/lib/pricing/breeds";
import {
  calculateCatPrice,
  calculateDogPrice,
  monthsSince,
  type PricingConfig,
} from "@/lib/pricing/pricing";

type Species = "dog" | "cat";

export interface PetFormValues {
  petId?: string;
  name: string;
  species: Species;
  breed: string;
  coat: CoatLength;
  weightLb: number;
  color: string;
  healthConcerns: string;
  birthDate: string | null;
}

const MONTHS = [
  "January", "February", "March", "April", "May", "June", "July",
  "August", "September", "October", "November", "December",
];

const inputClass =
  "w-full rounded-xl border-2 border-border bg-card px-4 py-3 text-base text-foreground outline-none focus:border-accent-dark sm:text-sm";

function todayParts() {
  const d = new Date();
  return { y: d.getFullYear(), m: d.getMonth() + 1, d: d.getDate() };
}

function splitISO(iso: string | null | undefined) {
  if (!iso) return { y: "", m: "", d: "" };
  const [y, m, d] = iso.split("-");
  return { y, m: String(Number(m)), d: String(Number(d)) };
}

// Builds a YYYY-MM-DD string only for a real, non-future calendar date
// (e.g. rejects February 31) — anything else reads as "not entered yet".
function toISODate(y: string, m: string, d: string): string {
  if (!y || !m || !d) return "";
  const yy = Number(y);
  const mm = Number(m);
  const dd = Number(d);
  const date = new Date(yy, mm - 1, dd);
  if (date.getFullYear() !== yy || date.getMonth() !== mm - 1 || date.getDate() !== dd) {
    return "";
  }
  const t = todayParts();
  if (date > new Date(t.y, t.m - 1, t.d)) return "";
  return `${yy}-${String(mm).padStart(2, "0")}-${String(dd).padStart(2, "0")}`;
}

function SpeciesIcon({ species }: { species: Species }) {
  return species === "dog" ? (
    <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M10 5.2C10 3.9 9.2 3 8 3S5 4 4.5 6 4 10 5 11" />
      <path d="M14 5.2C14 3.9 14.8 3 16 3s3 1 3.5 3 .5 4-.5 5" />
      <path d="M8 14v.5" />
      <path d="M16 14v.5" />
      <path d="M11.3 17.5h1.4L12 18.5z" />
      <path d="M5 11c0 5 2.8 9 7 9s7-4 7-9c0-3-2-6-7-6s-7 3-7 6z" />
    </svg>
  ) : (
    <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 5c.7 0 1.4 0 2 .1L18 3l1 6c.6 1.1 1 2.3 1 3.5C20 17 16.4 20 12 20s-8-3-8-7.5c0-1.2.4-2.4 1-3.5l1-6 4 2.1c.6-.1 1.3-.1 2-.1z" />
      <path d="M9 13v.5" />
      <path d="M15 13v.5" />
      <path d="M11.3 16h1.4L12 17z" />
    </svg>
  );
}

export default function PetForm({
  action,
  defaultValues,
  submitLabel,
  requireBirthDate = true,
  pricing,
  hiddenFields,
}: {
  action: (formData: FormData) => void;
  defaultValues?: Partial<PetFormValues>;
  submitLabel: string;
  requireBirthDate?: boolean;
  // When given, a live "Prices for <pet>" card is shown beside the form
  // (used on the customer's add-a-pet page to keep them moving to booking).
  pricing?: PricingConfig;
  hiddenFields?: Record<string, string>;
}) {
  const [species, setSpecies] = useState<Species>(
    defaultValues?.species ?? "dog",
  );
  const [name, setName] = useState(defaultValues?.name ?? "");
  const [breed, setBreed] = useState(
    (defaultValues?.breed ?? "").replace(/ Mix$/, ""),
  );
  const [isMixed, setIsMixed] = useState(
    (defaultValues?.breed ?? "").endsWith(" Mix"),
  );
  const [manualCoat, setManualCoat] = useState<CoatLength | null>(
    defaultValues?.coat ?? null,
  );
  const [weight, setWeight] = useState(
    defaultValues?.weightLb != null ? String(defaultValues.weightLb) : "",
  );
  const initialBirth = splitISO(defaultValues?.birthDate);
  const [birthYear, setBirthYear] = useState(initialBirth.y);
  const [birthMonth, setBirthMonth] = useState(initialBirth.m);
  const [birthDay, setBirthDay] = useState(initialBirth.d);
  const birthDate = toISODate(birthYear, birthMonth, birthDay);
  const birthPartsFilled = !!(birthYear && birthMonth && birthDay);
  const [moreOpen, setMoreOpen] = useState(
    !!(defaultValues?.color || defaultValues?.healthConcerns),
  );

  const isPuppy =
    species === "dog" && birthDate !== "" && monthsSince(birthDate) < 6;
  const isKitten =
    species === "cat" && birthDate !== "" && monthsSince(birthDate) < 6;
  const breedOptions = species === "dog" ? DOG_BREEDS : CAT_BREEDS;

  const matchedBreed = useMemo(
    () =>
      isMixed
        ? undefined
        : species === "dog"
          ? findBreed(breed.trim())
          : findCatBreed(breed.trim()),
    [species, breed, isMixed],
  );
  const coat: CoatLength | null = matchedBreed?.coat ?? manualCoat;
  const needsCoatPick = !!breed.trim() && !matchedBreed;
  const weightLb = Number(weight) || 0;
  const submittedBreed =
    isMixed && breed.trim() ? `${breed.trim()} Mix` : breed.trim();

  const sizeLabel =
    species !== "dog" || !weightLb
      ? ""
      : weightLb <= 20
        ? "Small (up to 20 lb)"
        : weightLb <= 50
          ? "Medium (21–50 lb)"
          : weightLb <= 75
            ? "Large (51–75 lb)"
            : "Extra large (75+ lb)";

  const prices = useMemo(() => {
    if (!pricing || !breed.trim() || !coat || !weightLb) return [];
    if (species === "dog") {
      const services = isPuppy
        ? (["puppyIntro", "bath", "haircut"] as const)
        : (["bath", "trim", "haircut"] as const);
      const labels = { puppyIntro: "Puppy Intro", bath: "Bath", trim: "Tidy Up", haircut: "Full Groom" };
      return services.map((s) => ({
        label: labels[s],
        amount: calculateDogPrice(
          {
            weightLb,
            coat,
            service: s,
            isPuppy,
            deshed: false,
            isDoodleMix: isDoodleMixBreed(submittedBreed),
            isMinimalCoatBreed: isMinimalCoatDiscountBreed(submittedBreed),
          },
          pricing,
        ).total,
      }));
    }
    return (["bath", "lightTrim"] as const).map((s) => ({
      label: s === "bath" ? "Bath" : "Bath & Tidy",
      amount: calculateCatPrice(
        { weightLb, coat, service: s, waterless: false, deshed: false, isKitten },
        pricing,
      ).total,
    }));
  }, [pricing, breed, coat, weightLb, species, isPuppy, isKitten, submittedBreed]);

  const missing = !name.trim()
    ? "Add a name to continue"
    : !breed.trim()
      ? "Add a breed to continue"
      : !coat
        ? "Pick a coat type to continue"
        : !weightLb
          ? "Add a weight to continue"
          : birthPartsFilled && !birthDate
            ? "Check the birthday"
            : requireBirthDate && !birthDate
              ? "Add a birthday to continue"
              : "";

  const t = todayParts();
  const years = Array.from({ length: 26 }, (_, i) => String(t.y - i));
  const displayName =
    name.trim() || (species === "dog" ? "Your pup" : "Your cat");

  const form = (
    <form action={action} className="space-y-6">
      {defaultValues?.petId && (
        <input type="hidden" name="petId" value={defaultValues.petId} />
      )}
      {hiddenFields &&
        Object.entries(hiddenFields).map(([k, v]) => (
          <input key={k} type="hidden" name={k} value={v} />
        ))}
      <input type="hidden" name="coat" value={coat ?? "short"} />
      <input type="hidden" name="species" value={species} />
      <input type="hidden" name="breed" value={submittedBreed} />
      <input type="hidden" name="birthDate" value={birthDate} />

      <div role="group" aria-label="Dog or cat" className="grid grid-cols-2 gap-3">
        {(["dog", "cat"] as Species[]).map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={species === s}
            onClick={() => {
              if (s !== species) {
                setSpecies(s);
                setBreed("");
                setManualCoat(null);
              }
            }}
            className={`flex min-h-16 items-center justify-center gap-3 rounded-2xl border-2 text-base font-semibold text-foreground transition-colors ${
              species === s
                ? "border-accent bg-accent-tint"
                : "border-border bg-card hover:border-accent-dark/60"
            }`}
          >
            <span className="text-accent-dark">
              <SpeciesIcon species={s} />
            </span>
            {s === "dog" ? "Dog" : "Cat"}
          </button>
        ))}
      </div>

      <div>
        <label className="text-sm font-semibold text-foreground" htmlFor="name">
          What&apos;s their name?
        </label>
        <input
          id="name"
          name="name"
          type="text"
          required
          autoComplete="off"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={species === "dog" ? "e.g. Biscuit" : "e.g. Mochi"}
          className={`mt-2 ${inputClass}`}
        />
      </div>

      <div>
        <label className="text-sm font-semibold text-foreground" htmlFor="breed">
          Breed
        </label>
        <input
          id="breed"
          type="text"
          list="breed-options"
          required
          autoComplete="off"
          value={breed}
          onChange={(e) => setBreed(e.target.value)}
          placeholder={species === "dog" ? "Start typing, like Shih Tzu" : "Start typing, like Domestic Shorthair"}
          className={`mt-2 ${inputClass} ${matchedBreed ? "!border-accent" : ""}`}
        />
        <datalist id="breed-options">
          {breedOptions.map((b) => (
            <option key={b.name} value={b.name} />
          ))}
        </datalist>
        {matchedBreed && (
          <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-accent-dark">
            <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 12l5 5 9-10" />
            </svg>
            Got it: {matchedBreed.coat === "long" ? "long or curly" : "short"} coat
          </p>
        )}
        <label className="mt-2 flex min-h-8 items-center gap-2 text-sm text-foreground/90">
          <input
            type="checkbox"
            checked={isMixed}
            onChange={(e) => setIsMixed(e.target.checked)}
            className="h-4 w-4 rounded border-border accent-accent"
          />
          This is a mixed breed
        </label>
        {needsCoatPick && (
          <div className="mt-3">
            <p className="text-xs text-foreground/80">
              {isMixed
                ? "Which coat is closest for this mix?"
                : "We don't recognize that breed. Which coat is closest?"}
            </p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {(["short", "long"] as CoatLength[]).map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-pressed={manualCoat === c}
                  onClick={() => setManualCoat(c)}
                  className={`rounded-xl border-2 px-3.5 py-2.5 text-left transition-colors ${
                    manualCoat === c
                      ? "border-accent bg-accent-tint"
                      : "border-border bg-card hover:border-accent-dark/60"
                  }`}
                >
                  <span className="block text-sm font-semibold text-foreground">
                    {c === "short" ? "Short and smooth" : "Long, fluffy or curly"}
                  </span>
                  <span className="block text-xs text-muted">
                    {species === "dog"
                      ? c === "short"
                        ? "Like a Beagle or Boxer"
                        : "Like a Shih Tzu or Doodle"
                      : c === "short"
                        ? "Like a Siamese"
                        : "Like a Persian or Maine Coon"}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <div>
        <label className="text-sm font-semibold text-foreground" htmlFor="weightLb">
          About how much do they weigh?
        </label>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <div className="flex items-center rounded-xl border-2 border-border bg-card focus-within:border-accent-dark">
            <input
              id="weightLb"
              name="weightLb"
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              required
              value={weight}
              onChange={(e) => setWeight(e.target.value)}
              className="w-24 rounded-xl bg-transparent px-4 py-3 text-base text-foreground outline-none sm:text-sm"
            />
            <span className="pr-4 text-sm text-muted">lb</span>
          </div>
          {sizeLabel && <span className="text-sm text-foreground/80">{sizeLabel}</span>}
        </div>
        <p className="mt-1.5 text-xs text-muted">A close guess is fine.</p>
      </div>

      <fieldset>
        <legend className="text-sm font-semibold text-foreground">
          Birthday{" "}
          {!requireBirthDate && (
            <span className="font-normal text-muted">(optional)</span>
          )}
        </legend>
        <div className="mt-2 grid max-w-md grid-cols-[2fr_1fr_1.3fr] gap-2">
          <select
            aria-label="Birth month"
            value={birthMonth}
            onChange={(e) => setBirthMonth(e.target.value)}
            className={inputClass}
          >
            <option value="">Month</option>
            {MONTHS.map((m, i) => (
              <option key={m} value={String(i + 1)}>
                {m}
              </option>
            ))}
          </select>
          <select
            aria-label="Birth day"
            value={birthDay}
            onChange={(e) => setBirthDay(e.target.value)}
            className={inputClass}
          >
            <option value="">Day</option>
            {Array.from({ length: 31 }, (_, i) => String(i + 1)).map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
          <select
            aria-label="Birth year"
            value={birthYear}
            onChange={(e) => setBirthYear(e.target.value)}
            className={inputClass}
          >
            <option value="">Year</option>
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>
        <p className={`mt-1.5 text-xs ${isPuppy || isKitten ? "font-medium text-accent-dark" : "text-muted"}`}>
          {birthPartsFilled && !birthDate
            ? "That date doesn't look right. Please check the month and day."
            : isPuppy
              ? "Under 6 months, so puppy pricing and the Puppy Intro to Grooming option apply."
              : isKitten
                ? "Under 6 months, so kitten pricing applies."
                : `Not sure of the exact day? A close guess is fine. Under 6 months gets ${species === "dog" ? "puppy" : "kitten"} pricing.`}
        </p>
      </fieldset>

      <div className="border-t border-border pt-4">
        <button
          type="button"
          onClick={() => setMoreOpen((v) => !v)}
          aria-expanded={moreOpen}
          className="flex min-h-11 items-center gap-2 text-left text-sm font-semibold text-accent-dark"
        >
          <svg viewBox="0 0 24 24" className={`h-4 w-4 shrink-0 transition-transform ${moreOpen ? "rotate-90" : ""}`} fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M9 6l6 6-6 6" />
          </svg>
          <span>
            Color and health notes{" "}
            <span className="font-normal text-muted">(optional, you can add these later)</span>
          </span>
        </button>
        <div className={moreOpen ? "mt-3 space-y-4" : "hidden"}>
          <div>
            <label className="text-sm font-medium text-foreground" htmlFor="color">
              Color
            </label>
            <input
              id="color"
              name="color"
              type="text"
              defaultValue={defaultValues?.color}
              placeholder="e.g. White and gold"
              className={`mt-2 ${inputClass}`}
            />
          </div>
          <div>
            <label className="text-sm font-medium text-foreground" htmlFor="healthConcerns">
              Health concerns
            </label>
            <textarea
              id="healthConcerns"
              name="healthConcerns"
              rows={3}
              defaultValue={defaultValues?.healthConcerns}
              placeholder="Anxiety, joint issues, allergies, sensitive skin…"
              className={`mt-2 ${inputClass}`}
            />
          </div>
        </div>
      </div>

      {prices.length > 0 && (
        <p className="rounded-xl bg-accent-tint px-4 py-3 text-sm text-foreground lg:hidden">
          <span className="font-medium">Prices for {displayName}:</span>{" "}
          {prices.map((p) => `${p.label} $${p.amount}`).join(" · ")}
        </p>
      )}

      <button
        type="submit"
        disabled={!!missing}
        className="flex min-h-13 w-full items-center justify-center gap-2 rounded-full bg-accent px-6 py-3.5 text-base font-medium text-white transition-colors hover:bg-accent-dark disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto sm:min-w-64"
      >
        {missing || submitLabel.replace("{name}", name.trim())}
        {!missing && pricing && (
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M5 12h14M13 6l6 6-6 6" />
          </svg>
        )}
      </button>
    </form>
  );

  if (!pricing) return form;

  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start lg:gap-8">
      {form}
      <aside className="hidden rounded-3xl border border-border bg-card p-6 lg:sticky lg:top-6 lg:block">
        <div className="flex items-center gap-3">
          <span
            className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-full font-serif text-2xl text-foreground ${
              species === "dog" ? "bg-pastel-pink" : "bg-pastel-mint"
            }`}
          >
            {name.trim() ? name.trim().charAt(0).toUpperCase() : ""}
          </span>
          <div className="min-w-0">
            <p className="truncate font-serif text-xl text-foreground">{displayName}</p>
            <p className="text-xs text-muted">
              {[
                breed.trim() ? (isMixed ? `${breed.trim()} mix` : breed.trim()) : "",
                weightLb ? `${weightLb} lb` : "",
                coat && breed.trim() ? `${coat} coat` : "",
              ]
                .filter(Boolean)
                .join(" · ") || "Fill in the details to see prices"}
            </p>
          </div>
        </div>
        <div className="mt-4 border-t border-border pt-3">
          <p className="text-[11px] font-semibold tracking-wide text-muted uppercase">
            Prices for {displayName}
          </p>
          {prices.length > 0 ? (
            <div className="mt-2 space-y-1.5 text-sm">
              {prices.map((p) => (
                <div key={p.label} className="flex justify-between">
                  <span className="text-foreground/90">{p.label}</span>
                  <span className="font-semibold text-accent-dark">${p.amount}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-2 text-sm text-muted">
              Add the breed and weight to see your prices.
            </p>
          )}
        </div>
        <p className="mt-4 text-xs text-muted">
          Every groom includes a bath, brush-out, nail trim and ear cleaning.
        </p>
      </aside>
    </div>
  );
}
