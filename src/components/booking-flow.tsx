"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  advanceBookingDiscountAmount,
  calculateCatPrice,
  calculateCreativePrice,
  calculateDogPrice,
  applyMemberAddonDiscount,
  catAddOns,
  CAT_ADD_ONS_INCLUDED_WITH_SERVICE,
  CAT_SERVICE_DESCRIPTIONS,
  CAT_SERVICE_LABELS,
  dogAddOns,
  DOG_ADD_ONS_INCLUDED_WITH_SERVICE,
  DOG_SERVICE_DESCRIPTIONS,
  memberPackagePrices,
  PACKAGE_DESCRIPTIONS,
  PACKAGE_LABELS,
  applyDiscount,
  calculateSalesTax,
  SALES_TAX_PERCENT,
  monthsSince,
  type CatServiceLevel,
  type CreativeTier,
  type DogBookingService,
  type PackageTier,
  type PricingConfig,
} from "@/lib/pricing/pricing";
import {
  getBookedHours,
  getUnavailableDates,
  createAppointment,
  updateAppointment,
  checkPickupAddress,
  getPetMembershipStatus,
  getAvailableGroomCredits,
} from "@/app/book/actions";
import { getActivePromotion, type ActivePromotion } from "@/lib/promotions/actions";
import { promotionAppliesToDate } from "@/lib/promotions/helpers";
import { getCustomerCoupons, redeemCouponCode } from "@/lib/coupons/actions";
import { asksWhoReferred } from "@/lib/referrals/constants";
import { submitWhoReferred } from "@/lib/referrals/actions";
import { logBookingStep } from "@/lib/analytics/booking-funnel";
import { getOrCreateVisitorId } from "@/lib/analytics/visitor-id";
import {
  ADMIN_EXTRA_HOURS,
  BOOKING_HOURS as HOURS,
  MIN_ONLINE_BOOKING_LEAD_MINUTES,
  PICKUP_MIN_LEAD_HOURS,
  expandToHalfHourSlots,
  openSlotsForDate,
} from "@/lib/booking-hours";
import { centralWallClockToInstant, formatHour } from "@/lib/format";
import {
  isDoodleMixBreed,
  isMinimalCoatDiscountBreed,
  type CoatLength,
} from "@/lib/pricing/breeds";
import DatePickerCalendar from "@/components/date-picker-calendar";
import PawIcon from "@/components/paw-icon";
import WaiverSection, {
  isWaiverValid,
  WAIVER_DEFAULTS,
  type WaiverState,
} from "@/components/waiver-section";

interface Pet {
  id: string;
  name: string;
  species: "dog" | "cat";
  breed: string;
  coat: CoatLength;
  weight_lb: number;
  is_puppy?: boolean;
  is_kitten?: boolean;
  birth_date?: string | null;
  rabies_vaccine_path?: string | null;
}

export interface BookingInitialValues {
  service: string;
  deshed: boolean;
  waterless?: boolean;
  creativeTier: CreativeTier | "none";
  addOnNames?: string[];
  packageTier?: PackageTier | "none";
  // Optional so "Book again" can pre-pick the service but leave the day
  // and time for the customer to choose.
  date?: string;
  hour?: number;
  minute?: number;
  paymentMethod?: "online" | "in_person";
  customerNote?: string;
  standalone?: boolean;
  pickupDropoff?: boolean;
  pickupAddress?: string;
  promoDiscountPercent?: number | null;
  advanceBookingDiscount?: number;
  adminDiscountType?: "none" | "percent" | "amount" | "exact";
  adminDiscountValue?: string;
}


function todayISO() {
  const d = new Date();
  return d.toISOString().slice(0, 10);
}

function isPastOrTooSoon(
  date: string,
  hour: number,
  pickupDropoff: boolean,
  minute: number = 0,
): boolean {
  // Appointment hours are always Central wall-clock time (the business's
  // own timezone) — building this without pinning a timezone would parse
  // it using the *visitor's own* local clock, wrongly disabling valid
  // buttons for anyone browsing from outside Central time.
  const apptTime = centralWallClockToInstant(date, hour, minute);
  const now = new Date();
  if (apptTime.getTime() <= now.getTime()) return true;
  if (apptTime.getTime() - now.getTime() < MIN_ONLINE_BOOKING_LEAD_MINUTES * 60 * 1000) {
    return true;
  }
  if (pickupDropoff) {
    const minLeadMs = PICKUP_MIN_LEAD_HOURS * 60 * 60 * 1000;
    if (apptTime.getTime() - now.getTime() < minLeadMs) return true;
  }
  return false;
}

function daysSinceBirth(birthDate: string) {
  const then = new Date(`${birthDate}T00:00:00`);
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return Math.round((now.getTime() - then.getTime()) / (1000 * 60 * 60 * 24));
}

// Combines however many stacked coupons into one readable label — e.g.
// "25% off" if they're all percent-based, "15% + $10 off" if mixed.
function couponsSummaryLabel(
  coupons: { discountPercent: number | null; discountAmount: number | null }[],
) {
  const percent = coupons.reduce((sum, c) => sum + (c.discountPercent ?? 0), 0);
  const amount = coupons.reduce((sum, c) => sum + (c.discountAmount ?? 0), 0);
  const parts: string[] = [];
  if (percent > 0) parts.push(`${percent}%`);
  if (amount > 0) parts.push(`$${amount}`);
  return parts.length > 0 ? `${parts.join(" + ")} off` : "";
}

function PillGroup<T extends string>({
  options,
  value,
  onChange,
  disabled = false,
}: {
  options: { value: T; label: string; disabled?: boolean }[];
  value: T | null;
  onChange: (v: T) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          disabled={disabled || opt.disabled}
          onClick={() => onChange(opt.value)}
          className={`rounded-full border px-4 py-2 text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
            value === opt.value
              ? "border-accent bg-accent text-white"
              : "border-border bg-card text-foreground/80 hover:border-accent-dark"
          }`}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

export default function BookingFlow({
  pets,
  mode = "create",
  appointmentId,
  initial,
  action,
  hiddenFields,
  allowOnlinePayment = true,
  isAdmin = false,
  config,
  customerId,
  initialPetId,
  initialStep,
  guest,
}: {
  pets: Pet[];
  mode?: "create" | "edit";
  appointmentId?: string;
  initial?: BookingInitialValues;
  action?: (formData: FormData) => void;
  hiddenFields?: Record<string, string>;
  allowOnlinePayment?: boolean;
  isAdmin?: boolean;
  config: PricingConfig;
  customerId?: string;
  // Pre-picks this pet (e.g. one just added on the add-a-pet page).
  initialPetId?: string;
  // Opens on this step (1 to 4) instead of the first one, e.g. straight on
  // the waiver-and-payment step for a guest who has just made their account.
  initialStep?: number;
  // A visitor with no account yet. They go through the same first three
  // steps with the pet they described; the last step asks who they are
  // (through these two actions) instead of for the waiver and payment.
  guest?: {
    detailsAction: (formData: FormData) => void;
    googleAction: (formData: FormData) => void;
    editPetHref: string;
  };
}) {
  const [petId, setPetId] = useState(
    pets.find((p) => p.id === initialPetId)?.id ?? pets[0]?.id ?? "",
  );
  const pet = pets.find((p) => p.id === petId) ?? pets[0];
  const tooYoungToBook =
    pet?.species === "dog" &&
    !!pet.birth_date &&
    daysSinceBirth(pet.birth_date) < 56;
  const [showTooYoungModal, setShowTooYoungModal] = useState(tooYoungToBook);
  const puppyVaccineExempt =
    pet?.species === "dog" && !!pet.birth_date && monthsSince(pet.birth_date) < 4;
  const missingVaccine =
    !!pet && !pet.rabies_vaccine_path && !puppyVaccineExempt;

  const initialIsDogService = pet?.species === "dog";
  const [dogService, setDogService] = useState<DogBookingService>(
    (initialIsDogService &&
      !initial?.standalone &&
      (initial?.service as DogBookingService)) ||
      "haircut",
  );
  const [catService, setCatService] = useState<CatServiceLevel>(
    (!initialIsDogService && (initial?.service as CatServiceLevel)) || "bath",
  );
  const [deshed, setDeshed] = useState(initial?.deshed ?? false);
  const [waterless, setWaterless] = useState(initial?.waterless ?? false);
  const [creativeTier, setCreativeTier] = useState<CreativeTier | "none">(
    initial?.creativeTier ?? "none",
  );
  const [selectedAddOns, setSelectedAddOns] = useState<string[]>(
    initial?.addOnNames ?? [],
  );
  // Customers book in four short steps; admin and edit screens keep the
  // single long form (stepped === false shows every section at once).
  // New bookings (customer and owner) go step by step; editing stays one page.
  const stepped = mode === "create";
  const formRef = useRef<HTMLFormElement>(null);
  const [step, setStep] = useState(
    initialStep && initialStep >= 1 && initialStep <= 4 ? initialStep : 1,
  );
  // "Show all add-ons" — the first few cheapest are always visible.
  const [addOnsOpen, setAddOnsOpen] = useState(false);
  const [packageTier, setPackageTier] = useState<PackageTier | "none">(
    initial?.packageTier ?? "none",
  );
  const [standalone, setStandalone] = useState(initial?.standalone ?? false);

  function toggleStandalone() {
    setStandalone((v) => {
      const next = !v;
      if (next) {
        setDeshed(false);
        setCreativeTier("none");
        setPackageTier("none");
        setAddOnsOpen(true);
      }
      return next;
    });
  }

  const [date, setDate] = useState(initial?.date ?? todayISO());
  const [hour, setHour] = useState<number | null>(initial?.hour ?? null);
  const [minute, setMinute] = useState(initial?.minute ?? 0);
  const [bookedHours, setBookedHours] = useState<number[]>([]);
  const [dayBlocked, setDayBlocked] = useState(false);
  const [dayFull, setDayFull] = useState(false);
  const [loadingHours, setLoadingHours] = useState(false);
  const isFirstLoad = useRef(true);

  // Customers must pay online at booking now — no in-person choice. Admin
  // keeps the existing toggle for phone bookings.
  const [paymentMethod, setPaymentMethod] = useState<"online" | "in_person">(
    isAdmin ? (initial?.paymentMethod ?? "in_person") : "online",
  );
  const [customerNote, setCustomerNote] = useState(initial?.customerNote ?? "");
  const [pickupDropoff, setPickupDropoff] = useState(
    initial?.pickupDropoff ?? false,
  );
  const [pickupAddress, setPickupAddress] = useState(
    initial?.pickupAddress ?? "",
  );
  const [pickupEligibility, setPickupEligibility] = useState<
    "idle" | "checking" | "eligible" | "ineligible" | "unknown"
  >("idle");
  const [haircutDescription, setHaircutDescription] = useState("");
  const [hasMembership, setHasMembership] = useState(false);
  // Edits preserve whatever promo the appointment already locked in
  // (matching updateAppointment server-side, at that promo's own rate);
  // only a brand-new booking checks for a live, currently-running promotion.
  const [activePromotion, setActivePromotion] = useState<ActivePromotion | null>(
    null,
  );
  // Re-evaluated every render against the currently selected date, since a
  // promotion's "book within N days" rule depends on which date is picked.
  const promoDiscountPercent =
    mode === "edit"
      ? (initial?.promoDiscountPercent ?? null)
      : activePromotion &&
          promotionAppliesToDate(activePromotion.maxAppointmentLeadDays, date)
        ? activePromotion.discountPercent
        : null;
  const promoActive = promoDiscountPercent != null;
  // Same rule the server applies (advanceBookingDiscountAmount) —
  // re-evaluated against the selected date on a new booking; edits carry
  // over whatever was already locked in, same as the promo above.
  const advanceDiscountAmount =
    mode === "edit"
      ? (initial?.advanceBookingDiscount ?? 0)
      : advanceBookingDiscountAmount(config, date);
  // Personal coupons (admin-assigned, or redeemed via a code) are opt-in,
  // never automatic — the customer chooses to apply them, same as
  // redeeming a groom pack credit below. All of a customer's available
  // coupons stack together on top of the sitewide promo, if any, matching
  // createAppointment's server-side calculation (which independently
  // re-fetches every available coupon rather than trusting this list, so
  // this state is only ever for display). Edits never pick up a coupon
  // (it's locked in at original booking time only).
  const [customerCoupons, setCustomerCoupons] = useState<
    { discountPercent: number | null; discountAmount: number | null }[]
  >([]);
  const [applyCoupon, setApplyCoupon] = useState(false);
  const [couponCodeInput, setCouponCodeInput] = useState("");
  const [couponCodeError, setCouponCodeError] = useState<string | null>(null);
  const [couponCodeSubmitting, setCouponCodeSubmitting] = useState(false);
  const [couponCodeApplied, setCouponCodeApplied] = useState(false);
  // After a welcome code (WELCOME10), ask who sent them so that friend gets
  // 10% off too. Purely optional: skipping changes nothing about the price.
  const [referralAsk, setReferralAsk] = useState<"hidden" | "asking" | "thanks">(
    "hidden",
  );
  const [referralAnswer, setReferralAnswer] = useState("");
  const [referralSubmitting, setReferralSubmitting] = useState(false);
  async function handleSubmitWhoReferred() {
    if (!referralAnswer.trim()) return;
    setReferralSubmitting(true);
    await submitWhoReferred(referralAnswer);
    setReferralSubmitting(false);
    // Same thank-you whatever happened, so the box never reveals whether
    // someone is (or isn't) a customer; the owner gets the details by email.
    setReferralAsk("thanks");
  }
  const couponActive = mode === "create" && customerCoupons.length > 0 && applyCoupon;
  const couponPercent = couponActive
    ? customerCoupons.reduce((sum, c) => sum + (c.discountPercent ?? 0), 0)
    : 0;
  const couponAmount = couponActive
    ? customerCoupons.reduce((sum, c) => sum + (c.discountAmount ?? 0), 0)
    : 0;

  // Typing a code spawns a personal-coupon row for this customer server-side
  // (see redeemCouponCode) and, on success, stacks onto the display list the
  // exact same way an admin-assigned coupon already does — same state, same
  // price math below.
  async function handleApplyCouponCode() {
    if (!couponCodeInput.trim()) return;
    setCouponCodeSubmitting(true);
    setCouponCodeError(null);
    const result = await redeemCouponCode(couponCodeInput);
    setCouponCodeSubmitting(false);
    if (!result.success) {
      setCouponCodeError(result.error ?? "Could not apply that code.");
      return;
    }
    setCustomerCoupons((prev) => [
      ...prev,
      { discountPercent: result.discountPercent ?? null, discountAmount: result.discountAmount ?? null },
    ]);
    setApplyCoupon(true);
    setCouponCodeApplied(true);
    if (asksWhoReferred(couponCodeInput)) setReferralAsk("asking");
    setCouponCodeInput("");
  }
  // Admin bookings don't draw from the sitewide promo or a customer's saved
  // coupon — instead the admin can just type in whatever one-off discount
  // they want for this booking, e.g. to match a phone-quoted price.
  const [adminDiscountType, setAdminDiscountType] = useState<
    "none" | "percent" | "amount" | "exact"
  >(initial?.adminDiscountType ?? "none");
  const [adminDiscountValue, setAdminDiscountValue] = useState(
    initial?.adminDiscountValue ?? "",
  );
  const adminDiscountPercent =
    isAdmin && adminDiscountType === "percent" ? Number(adminDiscountValue) || 0 : 0;
  const adminDiscountAmount =
    isAdmin && adminDiscountType === "amount" ? Number(adminDiscountValue) || 0 : 0;
  const flatDiscountAmount = couponAmount + adminDiscountAmount + advanceDiscountAmount;
  const effectiveDiscountPercent =
    (promoDiscountPercent ?? 0) + couponPercent + adminDiscountPercent || null;
  const [availableCredits, setAvailableCredits] = useState(0);
  const [redeemCredit, setRedeemCredit] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [waiver, setWaiver] = useState<WaiverState>(WAIVER_DEFAULTS);
  const updateWaiver = (patch: Partial<WaiverState>) =>
    setWaiver((w) => ({ ...w, ...patch }));
  // Admin phone bookings don't require the waiver up front — she can fill
  // it in live if the customer's on the phone for it, but it's not a
  // blocker; an unsigned one just gets a sign-later link in the booking
  // email instead.
  const waiverValid = mode === "edit" || isAdmin || isWaiverValid(waiver);

  useEffect(() => {
    if (isAdmin || mode === "edit") return;
    let cancelled = false;
    getActivePromotion().then((promo) => {
      if (!cancelled) setActivePromotion(promo);
    });
    return () => {
      cancelled = true;
    };
  }, [isAdmin, mode]);

  useEffect(() => {
    if (isAdmin || mode === "edit" || !customerId) return;
    let cancelled = false;
    getCustomerCoupons(customerId).then((coupons) => {
      if (!cancelled) setCustomerCoupons(coupons);
    });
    return () => {
      cancelled = true;
    };
  }, [isAdmin, mode, customerId]);

  // Only the two checkpoints that aren't already knowable from the
  // appointments table itself — landing on the form, and picking a time —
  // to see where in the flow people actually drop off, without building a
  // full page-view analytics system for a two-step form.
  useEffect(() => {
    if (isAdmin || mode !== "create") return;
    // A guest has no account to count the visit against, so it's counted
    // by their browser's visitor id instead (same as the home page).
    logBookingStep("landed", guest ? getOrCreateVisitorId() : undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- fire once per mount only, not on every isAdmin/mode change
  }, []);

  const trackedPickedTime = useRef(false);
  useEffect(() => {
    if (isAdmin || mode !== "create" || hour === null || trackedPickedTime.current) {
      return;
    }
    trackedPickedTime.current = true;
    logBookingStep("picked_time", guest ? getOrCreateVisitorId() : undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- guest never changes after mount
  }, [isAdmin, mode, hour]);

  useEffect(() => {
    if (customerCoupons.length === 0 && applyCoupon) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- un-toggles redemption if every coupon became unavailable out from under an active selection
      setApplyCoupon(false);
    }
  }, [customerCoupons, applyCoupon]);

  useEffect(() => {
    if (tooYoungToBook) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- re-opens the blocking modal whenever the selected pet is too young
      setShowTooYoungModal(true);
    }
  }, [pet?.id, tooYoungToBook]);

  useEffect(() => {
    if (dogService === "puppyIntro" && !pet?.is_puppy) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- clears an appointment-illegal selection when the picked pet isn't a puppy
      setDogService("haircut");
    }
  }, [pet, dogService]);

  useEffect(() => {
    if (!pet?.id) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- resets the membership discount when no pet is selected
      setHasMembership(false);
      return;
    }
    let cancelled = false;
    getPetMembershipStatus(pet.id).then((result) => {
      if (!cancelled) setHasMembership(result);
    });
    return () => {
      cancelled = true;
    };
  }, [pet?.id]);

  useEffect(() => {
    if (!pet?.id || pet.species !== "dog" || standalone) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- resets available credits when there's no eligible pet/service selected
      setAvailableCredits(0);
      return;
    }
    if (dogService !== "bath" && dogService !== "trim" && dogService !== "haircut") {
      setAvailableCredits(0);
      return;
    }
    let cancelled = false;
    getAvailableGroomCredits(pet.id, dogService).then((count) => {
      if (!cancelled) setAvailableCredits(count);
    });
    return () => {
      cancelled = true;
    };
  }, [pet?.id, pet?.species, dogService, standalone]);

  useEffect(() => {
    if (!isAdmin && hour !== null && isPastOrTooSoon(date, hour, pickupDropoff, minute)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- clears a now-invalid hour when toggling pickup on requires more lead time than the current selection has
      setHour(null);
      setMinute(0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pickupDropoff]);

  useEffect(() => {
    if (availableCredits === 0 && redeemCredit) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- un-toggles redemption if the selection changed out from under an active credit choice
      setRedeemCredit(false);
    }
  }, [availableCredits, redeemCredit]);

  useEffect(() => {
    let cancelled = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- kicks off an async availability fetch when `date` changes
    setLoadingHours(true);
    // The required gap around every other appointment widens for a heavier
    // pet or a pickup & drop-off booking (see minGapHoursFor), so a change
    // to either needs a fresh availability fetch, not just a date change.
    getBookedHours(date, appointmentId, pet?.weight_lb ?? null, pickupDropoff).then(
      (availability) => {
        if (cancelled) return;
        setBookedHours(availability.bookedHours);
        setDayBlocked(availability.dayBlocked);
        setDayFull(availability.dayFull);
        // Don't clear the pre-filled hour on the initial mount when editing —
        // only reset it once the user actually changes the date afterward.
        if (!isFirstLoad.current) {
          setHour(null);
          setMinute(0);
        }
        isFirstLoad.current = false;
        setLoadingHours(false);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [date, appointmentId, pet?.weight_lb, pickupDropoff]);

  useEffect(() => {
    if (!pickupDropoff || !pickupAddress.trim()) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- resets the address-check status when pickup is toggled off or the field is cleared
      setPickupEligibility("idle");
      return;
    }
    let cancelled = false;
    setPickupEligibility("checking");
    const timeout = setTimeout(() => {
      checkPickupAddress(pickupAddress).then((result) => {
        if (cancelled) return;
        setPickupEligibility(result.status);
      });
    }, 800);
    return () => {
      cancelled = true;
      clearTimeout(timeout);
    };
  }, [pickupDropoff, pickupAddress]);

  const service = pet?.species === "dog" ? dogService : catService;
  // Sorted cheapest-to-priciest so the list stays in a sensible order even
  // after the admin re-prices something (unlike the admin editor itself,
  // which keeps a fixed order so fields don't jump around while typing).
  const includedWithService =
    pet?.species === "dog"
      ? DOG_ADD_ONS_INCLUDED_WITH_SERVICE
      : CAT_ADD_ONS_INCLUDED_WITH_SERVICE;
  const addOnCatalog = [...(pet?.species === "dog" ? dogAddOns(config) : catAddOns(config))]
    .filter((a) => standalone || !includedWithService.includes(a.name))
    .sort((a, b) => a.price - b.price);

  // Only actually apply the waterless checkbox where it's shown (kitten
  // bath/lightTrim) — otherwise a stale `true` left over from switching
  // pets/services could silently swap an adult cat onto the (currently
  // unexposed) adult waterless rate table instead of the regular one.
  const waterlessEligible =
    pet?.species === "cat" &&
    !!pet?.is_kitten &&
    (catService === "bath" || catService === "lightTrim");
  const effectiveWaterless = waterlessEligible && waterless;

  const priceResult = useMemo(() => {
    if (!pet) return null;
    if (pet.species === "dog") {
      return calculateDogPrice(
        {
          weightLb: pet.weight_lb,
          coat: pet.coat,
          service: dogService,
          isPuppy: pet.is_puppy ?? false,
          deshed,
          isDoodleMix: isDoodleMixBreed(pet.breed),
          isMinimalCoatBreed: isMinimalCoatDiscountBreed(pet.breed),
        },
        config,
      );
    }
    return calculateCatPrice(
      {
        weightLb: pet.weight_lb,
        coat: pet.coat,
        service: catService,
        waterless: effectiveWaterless,
        deshed,
        isKitten: pet.is_kitten ?? false,
      },
      config,
    );
  }, [pet, dogService, catService, deshed, effectiveWaterless, config]);

  const creativeAddOnPrice =
    !standalone &&
    creativeTier !== "none" &&
    pet?.species === "dog" &&
    dogService === "haircut"
      ? calculateCreativePrice(creativeTier, pet.weight_lb, config)
      : 0;

  const addOnPrice = (price: number) =>
    hasMembership ? applyMemberAddonDiscount(price, config) : price;
  // What an item will actually cost, after member pricing (if any) and the
  // launch promo (if active) — used to show the real price on every
  // selectable option up front, not just in the running total after picking it.
  const promoAdjust = (price: number) =>
    effectiveDiscountPercent != null ? applyDiscount(price, effectiveDiscountPercent) : price;
  const finalAddOnPrice = (price: number) => promoAdjust(addOnPrice(price));
  const memberPackages = memberPackagePrices(config);
  const packageBasePrice = (t: PackageTier) =>
    hasMembership ? memberPackages[t] : config.packages[t];
  const finalPackagePrice = (t: PackageTier) => promoAdjust(packageBasePrice(t));

  const addOnsTotal = addOnCatalog
    .filter((a) => selectedAddOns.includes(a.name))
    .reduce((sum, a) => sum + addOnPrice(a.price), 0);

  const packagePrice =
    !standalone && packageTier !== "none"
      ? hasMembership
        ? memberPackages[packageTier]
        : config.packages[packageTier]
      : 0;

  const baseServicePrice = redeemCredit
    ? deshed
      ? config.flatFees.deshed
      : 0
    : (priceResult?.total ?? 0);

  const pickupDropoffFee = pickupDropoff ? config.flatFees.pickupDropoff : 0;

  const groomSubtotal = standalone
    ? addOnsTotal
    : baseServicePrice + creativeAddOnPrice + addOnsTotal + packagePrice;

  const totalBeforeCouponAmount = promoAdjust(groomSubtotal) + pickupDropoffFee;
  // "Set exact price" is a hard override, not a discount off the computed
  // total — the admin is directly asserting what to charge.
  const total =
    adminDiscountType === "exact"
      ? Math.max(0, Number(adminDiscountValue) || 0)
      : Math.max(
          0,
          Math.round((totalBeforeCouponAmount - flatDiscountAmount) * 100) / 100,
        );
  const originalTotal = groomSubtotal + pickupDropoffFee;
  const salesTax = calculateSalesTax(total);
  const grandTotal = total + salesTax;
  // The combined percent discount is one additive rate applied once (see
  // createAppointment), so a percent coupon's own share of it is just its
  // percentage of the pre-discount subtotal — independent of whether a
  // promo is also stacked on top. A flat-dollar coupon's savings is just
  // that flat amount.
  const couponSavings = couponActive
    ? couponPercent > 0
      ? Math.round(groomSubtotal * (couponPercent / 100) * 100) / 100
      : couponAmount
    : 0;
  const adminDiscountSavings =
    adminDiscountType === "percent"
      ? Math.round(groomSubtotal * (adminDiscountPercent / 100) * 100) / 100
      : adminDiscountAmount;

  function toggleAddOn(name: string) {
    setSelectedAddOns((prev) =>
      prev.includes(name) ? prev.filter((n) => n !== name) : [...prev, name],
    );
  }

  if (!pet) return null;

  // Per-service price for this pet, shown right on each service card so
  // parents see what they'll pay before they reach the total. Same pricing
  // functions as the real total (deshed is shown as its own extra).
  const dogServiceOptions: DogBookingService[] = [
    "bath",
    "trim",
    "haircut",
    ...(pet.is_puppy ? (["puppyIntro"] as const) : []),
  ];
  const catServiceOptions: CatServiceLevel[] = [
    "bath",
    "lightTrim",
    "fleaBath",
    "fleaBathTidy",
  ];
  const servicePriceFor = (s: DogBookingService | CatServiceLevel): number => {
    if (pet.species === "dog") {
      return calculateDogPrice(
        {
          weightLb: pet.weight_lb,
          coat: pet.coat,
          service: s as DogBookingService,
          isPuppy: pet.is_puppy ?? false,
          deshed: false,
          isDoodleMix: isDoodleMixBreed(pet.breed),
          isMinimalCoatBreed: isMinimalCoatDiscountBreed(pet.breed),
        },
        config,
      ).total;
    }
    const cs = s as CatServiceLevel;
    return calculateCatPrice(
      {
        weightLb: pet.weight_lb,
        coat: pet.coat,
        service: cs,
        waterless:
          waterless && !!pet.is_kitten && (cs === "bath" || cs === "lightTrim"),
        deshed: false,
        isKitten: pet.is_kitten ?? false,
      },
      config,
    ).total;
  };
  const SHORT_DOG_SERVICE_LABELS: Record<DogBookingService, string> = {
    bath: "Bath",
    trim: "Tidy Up",
    haircut: "Full Groom",
    puppyIntro: "Puppy Intro",
  };
  const DOG_SERVICE_TAGLINES: Record<DogBookingService, string> = {
    bath: "Fresh and clean",
    trim: "Bath + trim",
    haircut: "Bath + haircut",
    puppyIntro: "First groom",
  };

  // Cheapest add-on available on a "just a quick visit" booking.
  const standaloneCatalog = pet.species === "dog" ? dogAddOns(config) : catAddOns(config);
  const standaloneFrom = Math.min(...standaloneCatalog.map((a) => a.price));
  const VISIBLE_ADD_ONS = 6;
  const visibleAddOns =
    addOnsOpen || standalone
      ? addOnCatalog
      : addOnCatalog.filter(
          (a, i) => i < VISIBLE_ADD_ONS || selectedAddOns.includes(a.name),
        );

  // First date that earns the advance-booking discount, found with the
  // same function the server charges with, so the calendar tag and the
  // real price can never disagree.
  const advanceDiscountFrom = (() => {
    if (!config.advanceBookingDiscount.active || mode !== "create") return undefined;
    const d = new Date();
    for (let i = 0; i < 120; i++) {
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      if (advanceBookingDiscountAmount(config, iso) > 0) return iso;
      d.setDate(d.getDate() + 1);
    }
    return undefined;
  })();

  const money = (n: number) =>
    `$${Number.isInteger(n) ? n : (Math.round(n * 100) / 100).toFixed(2)}`;

  // Running "Your visit" summary — the lines add up to originalTotal; any
  // promo/coupon/advance savings show as one Discounts line.
  const summaryLines: { label: string; amount: number }[] = [];
  if (!standalone) {
    const serviceLabel =
      pet.species === "dog"
        ? SHORT_DOG_SERVICE_LABELS[dogService]
        : CAT_SERVICE_LABELS[catService];
    const deshedFee = deshed ? config.flatFees.deshed : 0;
    summaryLines.push(
      redeemCredit
        ? { label: `${serviceLabel} (groom pack credit)`, amount: 0 }
        : { label: serviceLabel, amount: (priceResult?.total ?? 0) - deshedFee },
    );
    if (deshed) summaryLines.push({ label: "De-shed treatment", amount: deshedFee });
    if (creativeAddOnPrice > 0) {
      summaryLines.push({ label: "Creative color", amount: creativeAddOnPrice });
    }
    if (packageTier !== "none") {
      summaryLines.push({ label: `${PACKAGE_LABELS[packageTier]} package`, amount: packagePrice });
    }
  }
  addOnCatalog
    .filter((a) => selectedAddOns.includes(a.name))
    .forEach((a) => summaryLines.push({ label: a.name, amount: addOnPrice(a.price) }));
  if (pickupDropoff) {
    summaryLines.push({ label: "Pickup & drop-off", amount: pickupDropoffFee });
  }
  const discountTotal = Math.round((originalTotal - total) * 100) / 100;

  const step1Ok = !tooYoungToBook;
  const step2Ok = !(standalone && selectedAddOns.length === 0);
  const step3Ok =
    hour !== null &&
    !(pickupDropoff && !pickupAddress.trim()) &&
    !(
      pickupDropoff &&
      (pickupEligibility === "ineligible" || pickupEligibility === "unknown")
    );
  const furthestStep = !step1Ok ? 1 : !step2Ok ? 2 : !step3Ok ? 3 : 4;
  const show = (n: number) => !stepped || step === n;
  function goToStep(n: number) {
    setStep(n);
    // Scroll to the top of the form, not the page, so embedded flows (the
    // owner's multi-pet booking) keep the pet picker above in view.
    const top = (formRef.current?.getBoundingClientRect().top ?? 0) + window.scrollY - 24;
    window.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
  }
  const STEP_LABELS = [
    "Pet & service",
    "Extras",
    "Day & time",
    guest ? "Your details" : "Review & pay",
  ];
  const nextLabel =
    step === 1
      ? tooYoungToBook
        ? "Too young to book yet"
        : "Next: extras"
      : step === 2
        ? step2Ok
          ? "Next: pick a day"
          : "Pick at least one add-on"
        : hour === null
          ? "Pick a time to continue"
          : pickupDropoff && !pickupAddress.trim()
            ? "Add your pickup address to continue"
            : !step3Ok
              ? "Check your pickup address"
              : guest
                ? "Next: your details"
                : "Next: review";
  const nextDisabled =
    (step === 1 && !step1Ok) || (step === 2 && !step2Ok) || (step === 3 && !step3Ok);

  const selectableCard = (selected: boolean, row = false) =>
    `flex ${row ? "flex-row items-center gap-3" : "flex-col justify-start"} rounded-2xl border-2 p-4 text-left transition-colors ${
      selected
        ? "border-accent bg-accent-tint"
        : "border-border bg-card hover:border-accent-dark/60"
    }`;

  // Customers see only the times open in the owner's weekly schedule for
  // this weekday. The owner sees her usual full range plus anything open
  // that day, so she can still book outside the customer hours.
  const daySlots = openSlotsForDate(config.weeklySchedule, date);
  const allSlots = isAdmin
    ? Array.from(
        new Set([...expandToHalfHourSlots([...HOURS, ...ADMIN_EXTRA_HOURS]), ...daySlots]),
      ).sort((a, b) => a - b)
    : daySlots;
  const slotGroups = [
    { label: "Morning", slots: allSlots.filter((s) => s < 12) },
    { label: isAdmin ? "Afternoon & evening" : "Afternoon", slots: allSlots.filter((s) => s >= 12) },
  ];
  const renderSlot = (slot: number) => {
    const slotHour = Math.floor(slot);
    const slotMinute = slot % 1 === 0 ? 0 : 30;
    const isSelected = hour === slotHour && minute === slotMinute;
    const isTaken = bookedHours.includes(slot);
    const isDisabled =
      !isAdmin &&
      (isTaken || isPastOrTooSoon(date, slotHour, pickupDropoff, slotMinute));
    return (
      <button
        key={slot}
        type="button"
        disabled={isDisabled}
        onClick={() => {
          setHour(slotHour);
          setMinute(slotMinute);
        }}
        className={`flex min-h-12 items-center justify-center gap-1.5 rounded-2xl border-2 px-3 py-2.5 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:border-transparent disabled:bg-border/40 disabled:text-muted/60 disabled:line-through ${
          isSelected
            ? "border-accent bg-accent text-white"
            : isAdmin && isTaken
              ? "border-accent-dark/40 bg-accent-tint text-foreground/80 hover:border-accent-dark"
              : "border-border bg-card text-foreground/80 hover:border-accent-dark/60"
        }`}
      >
        {isSelected && <PawIcon className="h-3.5 w-3.5" />}
        {formatHour(slotHour, slotMinute)}
        {isAdmin && isTaken && !isSelected && (
          <span className="text-[10px] text-accent-dark">(blocked)</span>
        )}
      </button>
    );
  };

  const checkBox = (on: boolean) => (
    <span
      aria-hidden="true"
      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 border-accent ${
        on ? "bg-accent" : "bg-card"
      }`}
    >
      {on && (
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="white" strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 12l5 5 9-10" />
        </svg>
      )}
    </span>
  );

  const sectionTitle = "font-serif text-xl text-foreground";

  return (
    <form
      ref={formRef}
      action={
        guest?.detailsAction ??
        action ??
        (mode === "edit" ? updateAppointment : createAppointment)
      }
      onSubmit={() => setSubmitting(true)}
      className={
        stepped
          ? "lg:grid lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start lg:gap-8"
          : "space-y-8"
      }
    >
      {hiddenFields &&
        Object.entries(hiddenFields).map(([key, value]) => (
          <input key={key} type="hidden" name={key} value={value} />
        ))}
      {mode === "edit" && appointmentId && (
        <input type="hidden" name="appointmentId" value={appointmentId} />
      )}
      <input type="hidden" name="petId" value={pet.id} />
      <input
        type="hidden"
        name="service"
        value={standalone ? "standalone" : service}
      />
      <input type="hidden" name="deshed" value={String(deshed)} />
      <input type="hidden" name="waterless" value={String(effectiveWaterless)} />
      <input type="hidden" name="creativeTier" value={creativeTier} />
      <input type="hidden" name="addOnNames" value={JSON.stringify(selectedAddOns)} />
      <input type="hidden" name="packageTier" value={packageTier} />
      <input type="hidden" name="standalone" value={String(standalone)} />
      <input type="hidden" name="date" value={date} />
      <input type="hidden" name="hour" value={hour ?? ""} />
      <input type="hidden" name="minute" value={minute} />
      <input type="hidden" name="paymentMethod" value={paymentMethod} />
      <input type="hidden" name="customerNote" value={customerNote} />
      <input type="hidden" name="pickupDropoff" value={String(pickupDropoff)} />
      <input type="hidden" name="pickupAddress" value={pickupAddress} />
      <input type="hidden" name="redeemCredit" value={String(redeemCredit)} />
      <input type="hidden" name="applyCoupon" value={String(applyCoupon)} />
      <input type="hidden" name="adminDiscountType" value={adminDiscountType} />
      <input type="hidden" name="adminDiscountValue" value={adminDiscountValue} />

      <div className="min-w-0 space-y-8">
      {stepped && (
        <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {STEP_LABELS.map((label, i) => {
            const n = i + 1;
            const isCurrent = step === n;
            const isDone = step > n;
            const reachable = n <= furthestStep;
            return (
              <li key={label}>
                <button
                  type="button"
                  disabled={!reachable}
                  onClick={() => goToStep(n)}
                  aria-current={isCurrent ? "step" : undefined}
                  className={`flex min-h-12 w-full items-center gap-2.5 rounded-2xl border-2 px-3 py-2 text-left text-sm font-medium transition-colors disabled:cursor-not-allowed ${
                    isCurrent
                      ? "border-accent bg-accent-tint text-foreground"
                      : reachable
                        ? "border-border bg-card text-foreground hover:border-accent-dark/60"
                        : "border-border bg-card text-muted"
                  }`}
                >
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                      isCurrent || isDone ? "bg-accent text-white" : "bg-border/60 text-muted"
                    }`}
                  >
                    {isDone ? (
                      <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M5 12l5 5 9-10" />
                      </svg>
                    ) : (
                      n
                    )}
                  </span>
                  {label}
                </button>
              </li>
            );
          })}
        </ol>
      )}

      {/* ───────── Step 1: pet & service ───────── */}
      <div className={show(1) ? "space-y-8" : "hidden"}>
      {mode === "create" && pets.length > 1 && (
        <div>
          <h2 className={sectionTitle}>Who&apos;s coming in?</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {pets.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPetId(p.id)}
                className={selectableCard(p.id === pet.id, true)}
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-pastel-pink font-serif text-lg text-foreground">
                  {p.name.charAt(0).toUpperCase()}
                </span>
                <span className="min-w-0">
                  <span className="block font-medium text-foreground">{p.name}</span>
                  <span className="block truncate text-xs text-muted">
                    {p.breed} · {p.weight_lb} lb · {p.coat} coat
                  </span>
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {guest && (
        <div className="flex items-center gap-3 rounded-2xl border-2 border-border bg-card p-4">
          <span
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full font-serif text-lg text-foreground ${
              pet.species === "dog" ? "bg-pastel-pink" : "bg-pastel-mint"
            }`}
          >
            {pet.name.charAt(0).toUpperCase()}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-medium text-foreground">{pet.name}</span>
            <span className="block truncate text-xs text-muted">
              {pet.breed} · {pet.weight_lb} lb · {pet.coat} coat
            </span>
          </span>
          <a
            href={guest.editPetHref}
            className="shrink-0 text-sm font-medium text-accent-dark underline underline-offset-4 hover:text-accent"
          >
            Change
          </a>
        </div>
      )}

      <p className="rounded-xl border border-border bg-accent-tint px-4 py-2.5 text-xs text-foreground/90">
        Bringing more than one pet? Please contact us directly so we can
        coordinate your visit.
      </p>

      {missingVaccine && (
        <div className="rounded-2xl border border-accent-dark/40 bg-accent-tint px-4 py-3 text-sm">
          <p className="font-medium text-foreground">
            Rabies vaccine required
          </p>
          <p className="mt-1 text-foreground/90">
            We don&apos;t have a current rabies vaccination record on file
            for {pet.name}. We must see proof of vaccination before their
            appointment. Please upload it from {pet.name}&apos;s pet profile
            {guest ? " after you book." : " as soon as possible."}
          </p>
        </div>
      )}

      <div>
        <h2 className={sectionTitle}>What does {pet.name} need?</h2>
        <p className="mt-1 text-xs text-muted">
          Prices are for {pet.name}&apos;s size and coat. All services include
          a shampoo specific to your pet&apos;s needs.
        </p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {(pet.species === "dog" ? dogServiceOptions : catServiceOptions).map((s) => {
            const isSelected =
              !standalone && (pet.species === "dog" ? dogService === s : catService === s);
            const price = servicePriceFor(s);
            const shown = promoAdjust(price);
            return (
              <button
                key={s}
                type="button"
                onClick={() => {
                  setStandalone(false);
                  if (pet.species === "dog") setDogService(s as DogBookingService);
                  else setCatService(s as CatServiceLevel);
                }}
                className={selectableCard(isSelected)}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <p className="font-serif text-lg text-foreground">
                    {pet.species === "dog"
                      ? SHORT_DOG_SERVICE_LABELS[s as DogBookingService]
                      : CAT_SERVICE_LABELS[s as CatServiceLevel]}
                  </p>
                  <span className="shrink-0 text-base font-semibold text-accent-dark">
                    {shown !== price && (
                      <span className="mr-1 text-xs font-normal text-muted line-through">
                        {money(price)}
                      </span>
                    )}
                    {money(shown)}
                  </span>
                </div>
                {pet.species === "dog" && (
                  <p className="mt-0.5 text-[11px] font-semibold tracking-wide text-muted uppercase">
                    {DOG_SERVICE_TAGLINES[s as DogBookingService]}
                  </p>
                )}
                <p className="mt-1.5 text-xs text-foreground/80">
                  {pet.species === "dog"
                    ? DOG_SERVICE_DESCRIPTIONS[s as DogBookingService]
                    : CAT_SERVICE_DESCRIPTIONS[s as CatServiceLevel]}
                </p>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => {
            if (!standalone) toggleStandalone();
          }}
          className={`mt-3 flex w-full items-center justify-between gap-3 rounded-2xl border-2 border-dashed p-4 text-left transition-colors ${
            standalone
              ? "border-accent bg-accent-tint"
              : "border-border hover:border-accent-dark/60"
          }`}
        >
          <span>
            <span className="block font-medium text-foreground">Just a quick visit</span>
            <span className="mt-0.5 block text-xs text-muted">
              Only a nail trim, ear cleaning, or similar. No bath or haircut.
              You&apos;ll pick what you need in the next step.
            </span>
          </span>
          <span className="shrink-0 text-sm font-semibold text-accent-dark">
            from {money(standaloneFrom)}
          </span>
        </button>

        {!standalone &&
          pet.species === "cat" &&
          pet.is_kitten &&
          (catService === "bath" || catService === "lightTrim") && (
            <label className="mt-3 flex items-center gap-2 text-sm text-foreground/90">
              <input
                type="checkbox"
                checked={waterless}
                onChange={(e) => setWaterless(e.target.checked)}
                className="h-4 w-4 rounded border-border accent-accent"
              />
              Waterless bath
            </label>
          )}
        {availableCredits > 0 && (
          <label className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-accent-dark/40 bg-accent-tint px-3.5 py-2.5 text-sm text-foreground/90">
            <span className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={redeemCredit}
                onChange={(e) => setRedeemCredit(e.target.checked)}
                className="h-4 w-4 rounded border-border accent-accent"
              />
              Redeem a prepaid groom pack credit
            </span>
            <span className="shrink-0 text-xs font-medium text-accent-dark">
              {availableCredits} available
            </span>
          </label>
        )}
      </div>
      </div>

      {/* ───────── Step 2: extras ───────── */}
      <div className={show(2) ? "space-y-8" : "hidden"}>
      {!standalone && (
      <div>
        <h2 className={sectionTitle}>
          Add a little extra pampering?{" "}
          <span className="font-sans text-sm font-normal text-muted">(optional)</span>
        </h2>
        <p className="mt-1 text-xs text-muted">
          Packages bundle our favorite extras for less.
        </p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => setPackageTier("none")}
            className={selectableCard(packageTier === "none")}
          >
            <p className="font-serif text-base text-foreground">
              No Package
            </p>
            <p className="mt-1 text-xs text-muted">
              Skip the bundle. Just the service and any add-ons below.
            </p>
          </button>
          {(["freshStart", "pampered", "vip"] as PackageTier[]).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setPackageTier(t)}
              className={selectableCard(packageTier === t)}
            >
              <div className="flex items-baseline justify-between gap-2">
                <p className="font-serif text-base text-foreground">
                  {PACKAGE_LABELS[t]}
                </p>
                <span className="shrink-0 text-sm font-medium text-accent-dark">
                  {finalPackagePrice(t) !== config.packages[t] ? (
                    <>
                      <span className="text-muted line-through">
                        ${config.packages[t]}
                      </span>{" "}
                      ${finalPackagePrice(t)}
                    </>
                  ) : (
                    `$${config.packages[t]}`
                  )}
                </span>
              </div>
              <p className="mt-1 text-xs text-muted">
                {PACKAGE_DESCRIPTIONS[t]}
              </p>
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setDeshed((v) => !v)}
          aria-pressed={deshed}
          className={`mt-3 w-full ${selectableCard(deshed, true)}`}
        >
          {checkBox(deshed)}
          <span className="flex-1">
            <span className="block font-medium text-foreground">De-Shed Treatment</span>
            <span className="mt-0.5 block text-xs text-muted">
              15 extra minutes of brushing, plus a de-shedding shampoo and
              conditioner treatment.
            </span>
          </span>
          <span className="shrink-0 text-sm font-medium text-accent-dark">
            {promoAdjust(config.flatFees.deshed) !== config.flatFees.deshed ? (
              <>
                <span className="text-muted line-through">
                  ${config.flatFees.deshed}
                </span>{" "}
                ${promoAdjust(config.flatFees.deshed)}
              </>
            ) : (
              `$${config.flatFees.deshed}`
            )}
          </span>
        </button>
      </div>
      )}

      <div>
        <h2 className={sectionTitle}>
          {standalone ? "What should we do?" : "Single add-ons"}{" "}
          {!standalone && (
            <span className="font-sans text-sm font-normal text-muted">(optional)</span>
          )}
        </h2>
        <p className="mt-1 text-xs text-muted">
          {standalone
            ? "Pick at least one."
            : pet.species === "dog"
              ? "Nail trim, ear cleaning, anal glands, paw pads and sanitary trim are already included with every service."
              : "Nail trim, ear cleaning, paw pads and sanitary trim are already included with every service."}
        </p>
        {hasMembership && (
          <p className="mt-1.5 text-xs font-medium text-accent-dark">
            Member pricing applied.
          </p>
        )}
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {visibleAddOns.map((addOn) => (
            <label
              key={addOn.name}
              className={`flex min-h-12 cursor-pointer items-center justify-between gap-2 rounded-xl border-2 px-3.5 py-2.5 text-sm text-foreground/90 transition-colors ${
                selectedAddOns.includes(addOn.name)
                  ? "border-accent bg-accent-tint"
                  : "border-border bg-card hover:border-accent-dark/60"
              }`}
            >
              <span className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={selectedAddOns.includes(addOn.name)}
                  onChange={() => toggleAddOn(addOn.name)}
                  className="h-4 w-4 rounded border-border accent-accent"
                />
                {addOn.name}
              </span>
              <span className="shrink-0 text-xs">
                {finalAddOnPrice(addOn.price) !== addOn.price ? (
                  <>
                    <span className="text-muted line-through">
                      ${addOn.price}
                    </span>{" "}
                    <span className="font-medium text-accent-dark">
                      ${finalAddOnPrice(addOn.price)}
                    </span>
                  </>
                ) : (
                  <span className="font-medium text-accent-dark">${addOn.price}</span>
                )}
              </span>
            </label>
          ))}
        </div>
        {visibleAddOns.length < addOnCatalog.length && (
          <button
            type="button"
            onClick={() => setAddOnsOpen(true)}
            className="mt-3 min-h-11 rounded-full border-2 border-border bg-card px-5 text-sm font-medium text-accent-dark transition-colors hover:border-accent-dark/60"
          >
            Show all {addOnCatalog.length} add-ons
          </button>
        )}
      </div>
      </div>

      {/* ───────── Step 3: day & time ───────── */}
      <div className={show(3) ? "space-y-8" : "hidden"}>
      <div>
        <h2 className={sectionTitle}>Pick a day</h2>
        <div className="mt-3">
          <DatePickerCalendar
            value={date}
            onChange={setDate}
            minDate={todayISO()}
            loadUnavailableDates={(start, end) =>
              getUnavailableDates(start, end, isAdmin)
            }
            highlightFrom={advanceDiscountFrom}
            highlightLabel={
              advanceDiscountFrom ? `−$${config.advanceBookingDiscount.amount}` : undefined
            }
          />
        </div>
        {config.advanceBookingDiscount.active && (
          <p className="mt-2 text-xs text-muted">
            {advanceDiscountAmount > 0
              ? `$${advanceDiscountAmount} off applied for booking ${config.advanceBookingDiscount.minLeadWeeks}+ weeks ahead.`
              : mode === "create"
                ? `Book at least ${config.advanceBookingDiscount.minLeadWeeks} weeks ahead to save $${config.advanceBookingDiscount.amount}. Those days are marked.`
                : null}
          </p>
        )}
      </div>

      <div>
        <h2 className={sectionTitle}>
          Pick a time{" "}
          {loadingHours && (
            <span className="font-sans text-sm font-normal text-muted">(checking availability…)</span>
          )}
        </h2>
        {((!isAdmin && daySlots.length === 0) || (!loadingHours && dayBlocked)) && (
          <p className="mt-2 rounded-lg bg-accent-tint px-3 py-2 text-xs text-foreground">
            We&apos;re closed on this date. Please pick another day.
          </p>
        )}
        {!loadingHours && !dayBlocked && dayFull && (
          <p className="mt-2 rounded-lg bg-accent-tint px-3 py-2 text-xs text-foreground">
            {isAdmin
              ? "This day is already at the customer booking limit — that cap doesn't apply to you, so you can still book here."
              : "This day is fully booked. Please pick another day."}
          </p>
        )}
        {slotGroups.filter((g) => g.slots.length > 0).map((group) => (
          <div key={group.label} className="mt-3">
            <p className="mb-2 text-xs font-semibold text-muted">{group.label}</p>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {group.slots.map(renderSlot)}
            </div>
          </div>
        ))}
        {isAdmin && (
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-accent-dark/40 bg-card px-3.5 py-2.5">
            <label
              className="text-sm font-medium text-foreground/90"
              htmlFor="customTime"
            >
              Or type an exact time
            </label>
            <input
              id="customTime"
              type="time"
              step={60}
              value={
                hour !== null
                  ? `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`
                  : ""
              }
              onChange={(e) => {
                const [h, m] = e.target.value.split(":").map(Number);
                if (Number.isNaN(h) || Number.isNaN(m)) return;
                setHour(h);
                setMinute(m);
              }}
              className="rounded-xl border border-border bg-background px-3 py-1.5 text-sm text-foreground outline-none focus:border-accent-dark"
            />
            {hour !== null && minute !== 0 && (
              <span className="text-xs text-muted">
                {formatHour(hour, minute)}
              </span>
            )}
          </div>
        )}
        <p className="mt-2 text-xs text-muted">
          {isAdmin
            ? "Customers can only book the times open in your weekly schedule (Availability page); every other time here, and any custom time above, is for your bookings only. Slots marked (booked) already have another appointment — you can still pick one to intentionally double-book (e.g. two dogs from the same household at once)."
            : "Crossed-out times are already booked. Appointments are one pet at a time."}
          {pickupDropoff &&
            ` Pickup & drop-off requires booking at least ${PICKUP_MIN_LEAD_HOURS} hour${PICKUP_MIN_LEAD_HOURS === 1 ? "" : "s"} ahead.`}
        </p>
      </div>

      <div>
        <button
          type="button"
          onClick={() => setPickupDropoff((v) => !v)}
          aria-pressed={pickupDropoff}
          className={`w-full ${selectableCard(pickupDropoff, true)}`}
        >
          {checkBox(pickupDropoff)}
          <span className="flex-1">
            <span className="block font-medium text-foreground">
              We come to you: pickup &amp; drop-off{" "}
              <span className="font-normal text-muted">(optional)</span>
            </span>
            <span className="mt-0.5 block text-xs text-muted">
              15 minute radius only. Flat fee, covers up to 2 animals per
              trip. We&apos;ll text you when we&apos;re on the way.
            </span>
          </span>
          <span className="shrink-0 text-sm font-medium text-accent-dark">
            ${config.flatFees.pickupDropoff}
          </span>
        </button>
        {pickupDropoff && (
          <>
            <textarea
              value={pickupAddress}
              onChange={(e) => setPickupAddress(e.target.value)}
              rows={2}
              placeholder="Address for pickup & drop-off"
              className="mt-2 w-full rounded-xl border border-border bg-card px-4 py-2.5 text-sm text-foreground outline-none focus:border-accent-dark"
            />
            {pickupEligibility === "checking" && (
              <p className="mt-1.5 px-1 text-xs text-muted">
                Checking your address…
              </p>
            )}
            {pickupEligibility === "ineligible" && (
              <p className="mt-2 rounded-lg border border-accent-dark/40 bg-accent-tint px-3 py-2 text-xs text-foreground">
                Sorry, that address looks to be outside our 15-minute pickup
                &amp; drop-off radius. Feel free to email us at{" "}
                <a
                  href="mailto:booking@paintedpawsaustin.com"
                  className="underline"
                >
                  booking@paintedpawsaustin.com
                </a>{" "}
                if you have any questions.
              </p>
            )}
            {pickupEligibility === "unknown" && (
              <p className="mt-2 rounded-lg border border-accent-dark/40 bg-accent-tint px-3 py-2 text-xs text-foreground">
                We couldn&apos;t verify that address is within our 15-minute
                pickup &amp; drop-off radius. Please double-check it&apos;s
                complete, or email us at{" "}
                <a
                  href="mailto:booking@paintedpawsaustin.com"
                  className="underline"
                >
                  booking@paintedpawsaustin.com
                </a>{" "}
                to confirm before booking pickup &amp; drop-off.
              </p>
            )}
          </>
        )}
      </div>
      </div>

      {/* ───────── Step 4 for a guest: who's booking ───────── */}
      {guest && (
        <div className={show(4) ? "space-y-6" : "hidden"}>
          <div>
            <h2 className={sectionTitle}>Last step: who&apos;s booking?</h2>
            <p className="mt-1 text-sm text-muted">
              This is the only time we ask. We save it with {pet.name}&apos;s
              details so next time is quick.
            </p>
          </div>

          <button
            type="submit"
            formAction={guest.googleAction}
            formNoValidate
            disabled={step !== 4 || hour === null || submitting}
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-full border-2 border-border bg-card px-6 text-sm font-medium text-foreground transition-colors hover:border-accent-dark/60 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
              <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.47a5.53 5.53 0 0 1-2.4 3.63v3h3.87c2.27-2.09 3.55-5.17 3.55-8.66Z" />
              <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.94-2.92l-3.87-3c-1.08.72-2.45 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.96H1.27v3.11A12 12 0 0 0 12 24Z" />
              <path fill="#FBBC05" d="M5.27 14.27a7.2 7.2 0 0 1 0-4.54v-3.1H1.27a12 12 0 0 0 0 10.75l4-3.11Z" />
              <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.94 1.19 15.24 0 12 0A12 12 0 0 0 1.27 6.63l4 3.1C6.22 6.86 8.87 4.75 12 4.75Z" />
            </svg>
            Continue with Google
          </button>

          <div className="flex items-center gap-3 text-xs text-muted">
            <span className="h-px flex-1 bg-border" />
            or
            <span className="h-px flex-1 bg-border" />
          </div>

          <div>
            <label className="text-sm font-medium text-foreground" htmlFor="guest-name">
              Your name
            </label>
            <input
              id="guest-name"
              name="fullName"
              type="text"
              autoComplete="name"
              required={step === 4}
              placeholder="First and last name"
              className="mt-2 w-full rounded-xl border-2 border-border bg-card px-4 py-3 text-base text-foreground outline-none focus:border-accent-dark sm:text-sm"
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="text-sm font-medium text-foreground" htmlFor="guest-phone">
                Phone
              </label>
              <input
                id="guest-phone"
                name="phone"
                type="tel"
                autoComplete="tel"
                required={step === 4}
                placeholder="(512) 555-0123"
                className="mt-2 w-full rounded-xl border-2 border-border bg-card px-4 py-3 text-base text-foreground outline-none focus:border-accent-dark sm:text-sm"
              />
            </div>
            <div>
              <label className="text-sm font-medium text-foreground" htmlFor="guest-email">
                Email
              </label>
              <input
                id="guest-email"
                name="email"
                type="email"
                autoComplete="email"
                required={step === 4}
                placeholder="you@example.com"
                className="mt-2 w-full rounded-xl border-2 border-border bg-card px-4 py-3 text-base text-foreground outline-none focus:border-accent-dark sm:text-sm"
              />
            </div>
          </div>
          <label className="flex items-start gap-3 text-sm text-foreground">
            <input
              type="checkbox"
              name="smsConsent"
              required={step === 4}
              className="mt-0.5 h-5 w-5 shrink-0 accent-accent"
            />
            <span>
              I agree to receive appointment texts (confirmations and
              reminders).
            </span>
          </label>
          <p className="text-xs text-muted">
            No password to make up today. You&apos;ll stay signed in on this
            device, and you can create a password any time from the login
            page.
          </p>

          <div className="rounded-2xl border border-border bg-card px-4 py-3 text-sm">
            <p className="font-medium text-foreground">Next: waiver and payment</p>
            <p className="mt-0.5 text-muted">
              Your day and time aren&apos;t held until you&apos;ve paid.
            </p>
          </div>

          <button
            type="submit"
            disabled={step !== 4 || hour === null || submitting}
            className="w-full rounded-full bg-accent px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-accent-dark disabled:cursor-not-allowed disabled:opacity-50"
          >
            {hour === null ? "Pick a time to continue" : "Continue to waiver and payment"}
          </button>
        </div>
      )}

      {/* ───────── Step 4: review & pay ───────── */}
      {!guest && (
      <div className={show(4) ? "space-y-8" : "hidden"}>
      {stepped && (
        <h2 className={sectionTitle}>Almost done</h2>
      )}

      {isAdmin && (
        <div>
          <label className="text-sm font-medium text-foreground">Payment</label>
          {allowOnlinePayment ? (
            <>
              <div className="mt-2">
                <PillGroup
                  options={[
                    { value: "in_person" as const, label: "Pay in person (Square)" },
                    { value: "online" as const, label: "Pay online now" },
                  ]}
                  value={paymentMethod}
                  onChange={setPaymentMethod}
                />
              </div>
              {paymentMethod === "online" && (
                <p className="mt-2 text-xs text-muted">
                  You can pay right now or any time after your appointment,
                  before pickup.
                </p>
              )}
            </>
          ) : (
            <p className="mt-2 rounded-xl border border-border bg-card px-4 py-2.5 text-sm text-foreground/90">
              Pay in person (Square)
            </p>
          )}
        </div>
      )}

      <div>
        <label className="text-sm font-medium text-foreground">
          Haircut inspiration{" "}
          <span className="font-normal text-muted">(optional)</span>
        </label>
        <p className="mt-1 text-xs text-muted">
          Have a style in mind? Upload a photo or PDF and/or describe what
          you&apos;re picturing.
        </p>
        <input
          type="file"
          name="inspoPhoto"
          accept="image/*,application/pdf"
          className="mt-2 w-full text-sm text-foreground/80"
        />
        <textarea
          name="haircutDescription"
          rows={2}
          value={haircutDescription}
          onChange={(e) => setHaircutDescription(e.target.value)}
          placeholder="e.g. Teddy bear face, short on the body, keep the ears long…"
          className="mt-2 w-full rounded-xl border border-border bg-card px-4 py-2.5 text-sm text-foreground outline-none focus:border-accent-dark"
        />
      </div>

      <div>
        <label
          className="text-sm font-medium text-foreground"
          htmlFor="customer-note"
        >
          Notes for your groomer{" "}
          <span className="font-normal text-muted">(optional)</span>
        </label>
        <textarea
          id="customer-note"
          rows={3}
          value={customerNote}
          onChange={(e) => setCustomerNote(e.target.value)}
          placeholder="Anything you'd like us to know: nervous habits, requests, reminders…"
          className="mt-2 w-full rounded-xl border border-border bg-card px-4 py-2.5 text-sm text-foreground outline-none focus:border-accent-dark"
        />
      </div>

      {mode === "create" && (
        <WaiverSection value={waiver} onChange={updateWaiver} />
      )}

      <div className="rounded-2xl bg-accent-tint p-6">
        {isAdmin && (
          <div className="mb-4 rounded-xl border border-accent-dark/40 bg-card px-3.5 py-2.5">
            <p className="text-sm font-medium text-foreground/90">
              Discount for this booking (optional)
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <select
                value={adminDiscountType}
                onChange={(e) =>
                  setAdminDiscountType(
                    e.target.value as "none" | "percent" | "amount" | "exact",
                  )
                }
                className="rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-accent-dark"
              >
                <option value="none">No discount</option>
                <option value="percent">% off</option>
                <option value="amount">$ off</option>
                <option value="exact">Set exact price</option>
              </select>
              {adminDiscountType !== "none" && (
                <input
                  type="number"
                  min={0}
                  step={1}
                  value={adminDiscountValue}
                  onChange={(e) => setAdminDiscountValue(e.target.value)}
                  placeholder={adminDiscountType === "exact" ? "Total price" : "Amount"}
                  className="w-28 rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-accent-dark"
                />
              )}
            </div>
          </div>
        )}

        {!isAdmin && mode === "create" && !couponCodeApplied && (
          <div className="mb-4 rounded-xl border border-accent-dark/40 bg-card px-3.5 py-2.5">
            <p className="text-sm font-medium text-foreground/90">
              Have a coupon code?
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={couponCodeInput}
                onChange={(e) => {
                  setCouponCodeInput(e.target.value);
                  setCouponCodeError(null);
                }}
                placeholder="Enter code"
                className="w-36 rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground uppercase outline-none focus:border-accent-dark"
              />
              <button
                type="button"
                onClick={handleApplyCouponCode}
                disabled={couponCodeSubmitting || !couponCodeInput.trim()}
                className="rounded-full border border-accent-dark px-4 py-2 text-sm font-medium text-accent-dark transition-colors hover:bg-accent-dark hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
              >
                {couponCodeSubmitting ? "Applying…" : "Apply"}
              </button>
            </div>
            {couponCodeError && (
              <p className="mt-2 text-xs text-accent-dark">{couponCodeError}</p>
            )}
          </div>
        )}

        {!isAdmin && mode === "create" && referralAsk === "asking" && (
          <div className="mb-4 rounded-xl border border-accent-dark/40 bg-card px-3.5 py-3">
            <p className="text-sm font-medium text-foreground/90">
              Did a friend send you our way?
            </p>
            <p className="mt-1 text-xs text-muted">
              Tell us who, and they&apos;ll get 10% off their next groom too,
              as our thank-you.
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={referralAnswer}
                onChange={(e) => setReferralAnswer(e.target.value)}
                onKeyDown={(e) => {
                  // Enter would submit the whole booking form.
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleSubmitWhoReferred();
                  }
                }}
                maxLength={120}
                placeholder="Name, phone or email"
                aria-label="Who referred you"
                className="min-w-0 flex-1 rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-accent-dark"
              />
              <button
                type="button"
                onClick={handleSubmitWhoReferred}
                disabled={referralSubmitting || !referralAnswer.trim()}
                className="rounded-full border border-accent-dark px-4 py-2 text-sm font-medium text-accent-dark transition-colors hover:bg-accent-dark hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
              >
                {referralSubmitting ? "Saving…" : "Send"}
              </button>
            </div>
            <button
              type="button"
              onClick={() => setReferralAsk("hidden")}
              className="mt-2 text-xs text-muted underline underline-offset-2 hover:text-foreground"
            >
              No one, skip this
            </button>
          </div>
        )}

        {!isAdmin && mode === "create" && referralAsk === "thanks" && (
          <p className="mb-4 rounded-xl border border-accent-dark/40 bg-card px-3.5 py-2.5 text-sm text-foreground/90">
            💛 Thank you! We&apos;ll make sure your friend gets their 10% off
            once your booking is paid.
          </p>
        )}

        {mode === "create" && customerCoupons.length > 0 && (
          <label className="mb-4 flex items-center justify-between gap-2 rounded-xl border border-accent-dark/40 bg-card px-3.5 py-2.5 text-sm text-foreground/90">
            <span className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={applyCoupon}
                onChange={(e) => setApplyCoupon(e.target.checked)}
                className="h-4 w-4 rounded border-border accent-accent"
              />
              {customerCoupons.length > 1
                ? `Use my ${customerCoupons.length} available coupons`
                : "Use my available coupon"}
            </span>
            <span className="shrink-0 text-xs font-medium text-accent-dark">
              {couponsSummaryLabel(customerCoupons)}
            </span>
          </label>
        )}

        <div className="flex items-baseline justify-between text-sm text-foreground/80">
          <span>Subtotal</span>
          <span className="flex items-baseline gap-2">
            {(effectiveDiscountPercent != null || flatDiscountAmount > 0) &&
              originalTotal !== total && (
                <span className="text-muted line-through">{money(originalTotal)}</span>
              )}
            <span>{money(total)}</span>
          </span>
        </div>
        <div className="mt-1 flex items-baseline justify-between text-sm text-foreground/80">
          <span>Sales tax ({SALES_TAX_PERCENT}%)</span>
          <span>{money(salesTax)}</span>
        </div>
        <div className="mt-2 flex items-baseline justify-between border-t border-border/60 pt-2">
          <span className="font-serif text-lg text-foreground">
            Estimated total
          </span>
          <span className="font-serif text-3xl text-accent-dark">
            {money(grandTotal)}
          </span>
        </div>
        {promoActive && promoDiscountPercent! > 0 && (
          <p className="mt-1 text-xs font-medium text-accent-dark">
            🎉 {promoDiscountPercent}% off applied — limited-time offer
          </p>
        )}
        {advanceDiscountAmount > 0 && (
          <p className="mt-1 text-xs font-medium text-accent-dark">
            📅 ${advanceDiscountAmount} off applied for booking{" "}
            {config.advanceBookingDiscount.minLeadWeeks}+ weeks ahead
          </p>
        )}
        {couponActive && (
          <div className="mt-3 rounded-xl bg-accent px-4 py-2.5 text-center text-sm font-medium text-white">
            🎁 Redeeming your {couponsSummaryLabel(customerCoupons)} coupon
            {customerCoupons.length > 1 ? "s" : ""} — you&apos;re saving $
            {couponSavings.toFixed(2)}
          </div>
        )}
        {adminDiscountType === "exact" && Number(adminDiscountValue) > 0 && (
          <div className="mt-3 rounded-xl bg-accent px-4 py-2.5 text-center text-sm font-medium text-white">
            Charging an exact price of ${Number(adminDiscountValue).toFixed(2)}
          </div>
        )}
        {adminDiscountType !== "none" &&
          adminDiscountType !== "exact" &&
          adminDiscountSavings > 0 && (
            <div className="mt-3 rounded-xl bg-accent px-4 py-2.5 text-center text-sm font-medium text-white">
              Applying a{" "}
              {adminDiscountType === "percent"
                ? `${adminDiscountPercent}% off`
                : `$${adminDiscountAmount} off`}{" "}
              discount — saving ${adminDiscountSavings.toFixed(2)}
            </div>
          )}
      </div>

      {!isAdmin && (
        <p className="rounded-xl bg-accent-tint px-4 py-3 text-xs text-foreground">
          🐾 <strong>Good to know:</strong> extra fees may apply depending on
          your pet&apos;s coat condition (like matting) and behavior during the
          groom. If needed, these will be added after you pay and will need to
          be paid as well.
        </p>
      )}

      <button
        type="submit"
        disabled={
          (stepped && step !== 4) ||
          hour === null ||
          submitting ||
          !waiverValid ||
          tooYoungToBook ||
          (standalone && selectedAddOns.length === 0) ||
          (pickupDropoff && !pickupAddress.trim()) ||
          (pickupDropoff &&
            (pickupEligibility === "ineligible" ||
              pickupEligibility === "unknown"))
        }
        className="w-full rounded-full bg-accent px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-accent-dark disabled:cursor-not-allowed disabled:opacity-50"
      >
        {tooYoungToBook
          ? "Too young to book yet"
          : standalone && selectedAddOns.length === 0
            ? "Pick at least one add-on"
            : hour === null
              ? "Pick a time to continue"
              : !waiverValid
                ? "Complete the waiver to continue"
                : pickupDropoff && !pickupAddress.trim()
                  ? "Add your pickup address to continue"
                  : mode === "edit"
                    ? "Save Changes"
                    : isAdmin
                      ? "Confirm Booking"
                      : "Continue to Payment"}
      </button>

      </div>
      )}

      {stepped && (
        <div className="flex flex-wrap items-center gap-3">
          {step > 1 && (
            <button
              type="button"
              onClick={() => goToStep(step - 1)}
              className="min-h-12 rounded-full border-2 border-border bg-card px-6 text-sm font-medium text-foreground transition-colors hover:border-accent-dark/60"
            >
              Back
            </button>
          )}
          <span className="flex-1 text-right text-sm text-muted">
            {step < 4 && (
              <span className="lg:hidden">
                Estimated total{" "}
                <span className="font-serif text-lg text-accent-dark">{money(grandTotal)}</span>
              </span>
            )}
          </span>
          {step < 4 && (
            <button
              type="button"
              disabled={nextDisabled}
              onClick={() => goToStep(step + 1)}
              className="min-h-12 w-full rounded-full bg-accent px-7 text-sm font-medium text-white transition-colors hover:bg-accent-dark disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
            >
              {nextLabel}
            </button>
          )}
        </div>
      )}
      </div>

      {stepped && (
        <aside className="hidden rounded-3xl border border-border bg-card p-6 lg:sticky lg:top-6 lg:block">
          <p className="font-serif text-lg text-foreground">{pet.name}&apos;s visit</p>
          <p className="mt-1 text-sm text-foreground/80">
            {hour !== null
              ? `${new Date(`${date}T12:00:00`).toLocaleDateString("en-US", {
                  weekday: "long",
                  month: "long",
                  day: "numeric",
                })} at ${formatHour(hour, minute)}`
              : "Day and time not picked yet"}
          </p>
          <div className="mt-4 space-y-2 border-t border-border pt-3 text-sm">
            {standalone && summaryLines.length === 0 && (
              <p className="text-muted">Quick visit: pick an add-on.</p>
            )}
            {summaryLines.map((l, i) => (
              <div key={i} className="flex justify-between gap-3 text-foreground/90">
                <span>{l.label}</span>
                <span className="shrink-0">{money(l.amount)}</span>
              </div>
            ))}
            {discountTotal > 0 && (
              <div className="flex justify-between gap-3 font-medium text-accent-dark">
                <span>Discounts</span>
                <span className="shrink-0">−{money(discountTotal)}</span>
              </div>
            )}
          </div>
          <div className="mt-3 space-y-1 border-t border-border pt-3 text-sm text-foreground/80">
            <div className="flex justify-between">
              <span>Subtotal</span>
              <span>{money(total)}</span>
            </div>
            <div className="flex justify-between">
              <span>Sales tax ({SALES_TAX_PERCENT}%)</span>
              <span>{money(salesTax)}</span>
            </div>
          </div>
          <div className="mt-3 flex items-baseline justify-between border-t border-border pt-3">
            <span className="font-serif text-base text-foreground">Estimated total</span>
            <span className="font-serif text-2xl text-accent-dark">{money(grandTotal)}</span>
          </div>
        </aside>
      )}

      {showTooYoungModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setShowTooYoungModal(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-border bg-card p-6 shadow-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="font-serif text-lg text-foreground">
              A little too young just yet! 🐾
            </p>
            <p className="mt-2 text-sm text-muted">
              {pet?.name ?? "Your pup"} isn&apos;t quite 8 weeks old. Please
              come back and book once they&apos;ve reached that milestone.
              We can&apos;t wait to meet them soon!
            </p>
            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={() => setShowTooYoungModal(false)}
                className="rounded-full bg-accent px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-dark"
              >
                Okay, got it
              </button>
            </div>
          </div>
        </div>
      )}

    </form>
  );
}
