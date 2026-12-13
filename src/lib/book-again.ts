import {
  CAT_ADD_ON_NAMES,
  CREATIVE_TIER_LABELS,
  DOG_ADD_ON_NAMES,
  PACKAGE_LABELS,
  type CreativeTier,
  type PackageTier,
} from "@/lib/pricing/pricing";

export interface PastAppointmentChoices {
  service: string;
  add_ons: string[] | null;
}

// Turns a past appointment's saved service + add-on labels back into the
// booking form's choices, so "Book again" starts with everything picked.
// Same parsing the edit-appointment page uses.
export function choicesFromAppointment(
  appt: PastAppointmentChoices,
  species: "dog" | "cat",
): {
  service: string;
  deshed: boolean;
  waterless: boolean;
  creativeTier: CreativeTier | "none";
  addOnNames: string[];
  packageTier: PackageTier | "none";
  standalone: boolean;
} {
  const addOns = appt.add_ons ?? [];
  const catalog = species === "dog" ? DOG_ADD_ON_NAMES : CAT_ADD_ON_NAMES;
  const creativeTier =
    (Object.entries(CREATIVE_TIER_LABELS) as [CreativeTier, string][]).find(
      ([, label]) => addOns.includes(label),
    )?.[0] ?? ("none" as const);
  const packageTier =
    (Object.entries(PACKAGE_LABELS) as [PackageTier, string][]).find(
      ([, label]) => addOns.includes(label),
    )?.[0] ?? ("none" as const);
  return {
    service: appt.service,
    deshed: addOns.includes("De-shed treatment"),
    waterless: addOns.includes("Waterless"),
    creativeTier,
    addOnNames: addOns.filter((a) => catalog.includes(a)),
    packageTier,
    standalone: appt.service === "standalone",
  };
}
