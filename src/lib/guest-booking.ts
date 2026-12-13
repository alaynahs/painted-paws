import { cookies } from "next/headers";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  CREATIVE_TIER_LABELS,
  PACKAGE_LABELS,
  monthsSince,
  type CreativeTier,
  type PackageTier,
} from "@/lib/pricing/pricing";
import type { CoatLength } from "@/lib/pricing/breeds";

// Booking for visitors who don't have an account yet. They describe their
// pet and pick a service, day and time first; the account is only made at
// the last step. Until then, everything they've picked lives in two short
// cookies: the pet they described, and the booking choices they made.

export const GUEST_PET_COOKIE = "pp_guest_pet";
export const GUEST_CHOICES_COOKIE = "pp_guest_choices";
// Stand-in id for the not-yet-saved pet while a guest is booking. A real,
// well-formed UUID so lookups keyed on it simply find nothing.
export const GUEST_PET_ID = "00000000-0000-0000-0000-000000000000";
export const GUEST_RESUME_PATH = "/book?resume=1";

const PET_COOKIE_DAYS = 7;
const CHOICES_COOKIE_HOURS = 2;

export interface GuestPet {
  name: string;
  species: "dog" | "cat";
  breed: string;
  coat: CoatLength;
  weightLb: number;
  birthDate: string;
  color: string;
  healthConcerns: string;
}

export interface GuestChoices {
  service: string;
  deshed: boolean;
  waterless: boolean;
  creativeTier: CreativeTier | "none";
  addOnNames: string[];
  packageTier: PackageTier | "none";
  standalone: boolean;
  date: string;
  hour: number;
  minute: number;
  customerNote: string;
  pickupDropoff: boolean;
  pickupAddress: string;
}

const COAT_VALUES = ["short", "long"];
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const text = (v: unknown, max: number) =>
  typeof v === "string" ? v.trim().slice(0, max) : "";

// Everything in these cookies was typed by the visitor, so it's checked
// again every time it's read rather than trusted as stored.
export function parseGuestPet(raw: unknown): GuestPet | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const name = text(r.name, 60);
  const breed = text(r.breed, 80);
  const species = r.species === "cat" ? "cat" : r.species === "dog" ? "dog" : null;
  const coat = typeof r.coat === "string" && COAT_VALUES.includes(r.coat) ? r.coat : null;
  const weightLb = Number(r.weightLb);
  const birthDate = text(r.birthDate, 10);
  if (!name || !breed || !species || !coat) return null;
  if (!Number.isFinite(weightLb) || weightLb <= 0 || weightLb > 400) return null;
  if (!ISO_DATE.test(birthDate) || Number.isNaN(Date.parse(birthDate))) return null;
  if (new Date(`${birthDate}T00:00:00Z`).getTime() > Date.now()) return null;
  return {
    name,
    species,
    breed,
    coat: coat as CoatLength,
    weightLb,
    birthDate,
    color: text(r.color, 80),
    healthConcerns: text(r.healthConcerns, 1000),
  };
}

export function parseGuestChoices(raw: unknown): GuestChoices | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const service = text(r.service, 40);
  const date = text(r.date, 10);
  const hour = Number(r.hour);
  const minute = Number(r.minute);
  if (!service || !ISO_DATE.test(date)) return null;
  if (!Number.isInteger(hour) || hour < 0 || hour > 23) return null;
  if (minute !== 0 && minute !== 30) return null;
  const creativeTier =
    typeof r.creativeTier === "string" && r.creativeTier in CREATIVE_TIER_LABELS
      ? (r.creativeTier as CreativeTier)
      : ("none" as const);
  const packageTier =
    typeof r.packageTier === "string" && r.packageTier in PACKAGE_LABELS
      ? (r.packageTier as PackageTier)
      : ("none" as const);
  return {
    service,
    deshed: r.deshed === true,
    waterless: r.waterless === true,
    creativeTier,
    addOnNames: Array.isArray(r.addOnNames)
      ? r.addOnNames.filter((a): a is string => typeof a === "string").slice(0, 40)
      : [],
    packageTier,
    standalone: r.standalone === true,
    date,
    hour,
    minute,
    customerNote: text(r.customerNote, 1000),
    pickupDropoff: r.pickupDropoff === true,
    pickupAddress: text(r.pickupAddress, 300),
  };
}

function parseJson(value: string | undefined): unknown {
  if (!value) return null;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

export async function readGuestPet(): Promise<GuestPet | null> {
  return parseGuestPet(parseJson((await cookies()).get(GUEST_PET_COOKIE)?.value));
}

export async function readGuestChoices(): Promise<GuestChoices | null> {
  return parseGuestChoices(
    parseJson((await cookies()).get(GUEST_CHOICES_COOKIE)?.value),
  );
}

const cookieBase = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
};

// Server Actions / Route Handlers only (cookies can't be set while rendering).
export async function writeGuestPet(pet: GuestPet) {
  (await cookies()).set(GUEST_PET_COOKIE, JSON.stringify(pet), {
    ...cookieBase,
    maxAge: PET_COOKIE_DAYS * 24 * 60 * 60,
  });
}

export async function writeGuestChoices(choices: GuestChoices) {
  (await cookies()).set(GUEST_CHOICES_COOKIE, JSON.stringify(choices), {
    ...cookieBase,
    maxAge: CHOICES_COOKIE_HOURS * 60 * 60,
  });
}

export async function clearGuestPet() {
  (await cookies()).delete(GUEST_PET_COOKIE);
}

// The pet as the booking form expects it, before it exists in the database.
export function guestPetForBooking(pet: GuestPet) {
  const young = monthsSince(pet.birthDate) < 6;
  return {
    id: GUEST_PET_ID,
    name: pet.name,
    species: pet.species,
    breed: pet.breed,
    coat: pet.coat,
    weight_lb: pet.weightLb,
    birth_date: pet.birthDate,
    is_puppy: pet.species === "dog" && young,
    is_kitten: pet.species === "cat" && young,
    rabies_vaccine_path: null,
  };
}

// Saves the guest's pet to their (new or existing) account and returns its
// id. Safe to call more than once: a pet of theirs with the same name and
// species is reused instead of being added a second time.
export async function ensureGuestPet(
  supabase: SupabaseClient,
  ownerId: string,
  pet: GuestPet,
): Promise<string | null> {
  const { data: existing } = await supabase
    .from("pets")
    .select("id, name, species")
    .eq("owner_id", ownerId)
    .eq("is_active", true);
  const match = (existing ?? []).find(
    (p) =>
      p.species === pet.species &&
      typeof p.name === "string" &&
      p.name.trim().toLowerCase() === pet.name.toLowerCase(),
  );
  if (match) return match.id as string;

  // Same server-derived puppy/kitten rule as the add-a-pet form.
  const young = monthsSince(pet.birthDate) < 6;
  await supabase.from("profiles").upsert({ id: ownerId });
  const { data: created } = await supabase
    .from("pets")
    .insert({
      owner_id: ownerId,
      name: pet.name,
      species: pet.species,
      breed: pet.breed,
      coat: pet.coat,
      weight_lb: pet.weightLb,
      color: pet.color || null,
      health_concerns: pet.healthConcerns || null,
      birth_date: pet.birthDate,
      is_puppy: pet.species === "dog" && young,
      is_kitten: pet.species === "cat" && young,
    })
    .select("id")
    .single();
  return (created?.id as string | undefined) ?? null;
}
