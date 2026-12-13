import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { DEFAULT_PRICING_CONFIG, type PricingConfig } from "./pricing";
import { sanitizeWeeklySchedule } from "@/lib/booking-hours";

// addOns arrays are matched positionally against DOG_ADD_ON_NAMES/
// CAT_ADD_ON_NAMES, so a stored array can be shorter than today's defaults
// after a new add-on is added to the name list — pad it with the default
// price at each missing index rather than leaving it undefined.
function padAddOns(defaults: number[], stored: number[] | undefined): number[] {
  if (!stored) return defaults;
  return defaults.map((d, i) => stored[i] ?? d);
}

// Fills in any field missing from a stored config row with today's default
// — future-proofs against adding new config fields without an immediate
// re-seed, and protects against a partially-written row.
function mergeWithDefaults(
  partial: Partial<PricingConfig> | null | undefined,
): PricingConfig {
  const d = DEFAULT_PRICING_CONFIG;
  if (!partial) return d;
  return {
    dog: { ...d.dog, ...partial.dog },
    puppy: { ...d.puppy, ...partial.puppy },
    cat: {
      ...d.cat,
      ...partial.cat,
      // Nested one level deeper than the rest of `cat` — a shallow merge
      // here would silently drop any newly-added kitten field (like
      // waterless pricing) the moment the admin saves the form once with
      // only the older fields present.
      kitten: { ...d.cat.kitten, ...partial.cat?.kitten },
    },
    flatFees: { ...d.flatFees, ...partial.flatFees },
    addOns: {
      dog: padAddOns(d.addOns.dog, partial.addOns?.dog),
      cat: padAddOns(d.addOns.cat, partial.addOns?.cat),
    },
    packages: { ...d.packages, ...partial.packages },
    memberAddonDiscountPercent:
      partial.memberAddonDiscountPercent ?? d.memberAddonDiscountPercent,
    creative: {
      ...d.creative,
      ...partial.creative,
      fantasy: { ...d.creative.fantasy, ...partial.creative?.fantasy },
    },
    groomPacks: { ...d.groomPacks, ...partial.groomPacks },
    doodleMix: { ...d.doodleMix, ...partial.doodleMix },
    advanceBookingDiscount: {
      ...d.advanceBookingDiscount,
      ...partial.advanceBookingDiscount,
    },
    maxAppointmentsPerDay:
      partial.maxAppointmentsPerDay ?? d.maxAppointmentsPerDay,
    weeklySchedule:
      partial.weeklySchedule === undefined
        ? d.weeklySchedule
        : sanitizeWeeklySchedule(partial.weeklySchedule),
  };
}

// Cached per-request (React's cache(), not a cross-request cache) so many
// call sites during one page render only hit the DB once, while every new
// request/action always sees the latest saved pricing — no manual
// invalidation needed after an admin edit.
export const getPricingConfig = cache(async (): Promise<PricingConfig> => {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("pricing_config")
      .select("config")
      .eq("id", 1)
      .single();
    if (error || !data?.config) return DEFAULT_PRICING_CONFIG;
    return mergeWithDefaults(data.config as Partial<PricingConfig>);
  } catch {
    return DEFAULT_PRICING_CONFIG;
  }
});
