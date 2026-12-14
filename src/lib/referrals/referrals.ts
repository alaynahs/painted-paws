// Plain server module on purpose (no "use server"): these must only ever be
// called from trusted server code, never exposed as client-callable actions.
import { cookies } from "next/headers";
import { createServiceClient } from "@/lib/supabase/service";
import { notifyEmail } from "@/lib/notifications/service";
import { sendEmail } from "@/lib/notifications/send";
import {
  BUSINESS_EMAIL,
  BUSINESS_NAME,
  couponGrantedEmail,
} from "@/lib/notifications/templates";
import {
  REFERRAL_COOKIE,
  asksWhoReferred,
  REFERRAL_DISCOUNT_PERCENT,
  normalizeReferralCode,
  referralLink,
} from "./constants";

function firstName(fullName: string | null | undefined) {
  return (fullName || "").trim().split(" ")[0] || "";
}

// Called right after a new account is created (email signup) and after
// every auth callback (Google sign-in, email confirmation). If the browser
// arrived through a friend's /r/<code> link, this links the two accounts
// and gives the new customer their welcome coupon. Every guard lives here,
// so calling it for an existing customer is a harmless no-op:
//   - the friend must be a customer with no bookings yet (truly new),
//   - each friend can only ever be referred once (unique referred_id),
//   - nobody can refer themselves.
// The cookie is cleared whatever the outcome — a referral link is one shot.
export async function claimReferralForUser(userId: string): Promise<boolean> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(REFERRAL_COOKIE)?.value;
  if (raw === undefined) return false;
  cookieStore.delete(REFERRAL_COOKIE);
  const code = normalizeReferralCode(raw);
  if (!code) return false;

  const supabase = createServiceClient();

  const { data: referrer } = await supabase
    .from("profiles")
    .select("id, full_name")
    .eq("referral_code", code)
    .maybeSingle();
  if (!referrer || referrer.id === userId) return false;

  const { data: friend } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", userId)
    .maybeSingle();
  if (!friend || friend.role !== "customer") return false;

  const { count: priorBookings } = await supabase
    .from("appointments")
    .select("id", { count: "exact", head: true })
    .eq("customer_id", userId);
  if ((priorBookings ?? 0) > 0) return false;

  // The unique constraint on referred_id is the real "only once" guard —
  // if this insert fails, the friend was already referred by someone.
  const { error: referralError } = await supabase
    .from("referrals")
    .insert({ referrer_id: referrer.id, referred_id: userId });
  if (referralError) return false;

  const referrerName = firstName(referrer.full_name);
  await supabase.from("coupons").insert({
    customer_id: userId,
    discount_percent: REFERRAL_DISCOUNT_PERCENT,
    note: referrerName
      ? `Friend referral from ${referrerName}: ${REFERRAL_DISCOUNT_PERCENT}% off your first booking`
      : `Friend referral: ${REFERRAL_DISCOUNT_PERCENT}% off your first booking`,
  });

  return true;
}

// Called whenever an appointment's payment is confirmed (Stripe webhook, or
// the owner marking an in-person payment as paid). If this is the first
// paid booking of a referred friend, the referrer gets their 10% coupon and
// an email. The conditional update (rewarded_at is null) is atomic, so a
// retried webhook or a second paid booking can never reward twice.
export async function rewardReferrerForPaidAppointment(appointmentId: string) {
  const supabase = createServiceClient();

  const { data: appt } = await supabase
    .from("appointments")
    .select("customer_id, status")
    .eq("id", appointmentId)
    .maybeSingle();
  if (!appt || appt.status === "cancelled") return;

  const { data: claimed } = await supabase
    .from("referrals")
    .update({
      rewarded_at: new Date().toISOString(),
      rewarded_appointment_id: appointmentId,
    })
    .eq("referred_id", appt.customer_id)
    .is("rewarded_at", null)
    .select("referrer_id")
    .maybeSingle();
  if (!claimed) return;

  const [{ data: referrer }, { data: friend }] = await Promise.all([
    supabase
      .from("profiles")
      .select("full_name, email")
      .eq("id", claimed.referrer_id)
      .maybeSingle(),
    supabase
      .from("profiles")
      .select("full_name")
      .eq("id", appt.customer_id)
      .maybeSingle(),
  ]);

  const friendName = firstName(friend?.full_name) || "your friend";
  const note = `Thanks for referring ${friendName}!`;

  await supabase.from("coupons").insert({
    customer_id: claimed.referrer_id,
    discount_percent: REFERRAL_DISCOUNT_PERCENT,
    note,
  });

  await notifyEmail(
    supabase,
    { customerId: claimed.referrer_id, email: referrer?.email ?? null },
    "coupon_granted",
    couponGrantedEmail({
      firstName: firstName(referrer?.full_name) || "there",
      discountLabel: `${REFERRAL_DISCOUNT_PERCENT}% off`,
      note,
    }),
  );
}

export interface ReferralSummary {
  code: string;
  friendsJoined: number;
  friendsBooked: number;
}

// Powers the "Refer a friend" card on the account page. Returns null (and
// the card simply hides) if the referral migration hasn't been run yet.
export async function getReferralSummary(userId: string): Promise<ReferralSummary | null> {
  const supabase = createServiceClient();
  const { data: profile, error } = await supabase
    .from("profiles")
    .select("referral_code")
    .eq("id", userId)
    .maybeSingle();
  if (error || !profile?.referral_code) return null;

  const { data: referrals } = await supabase
    .from("referrals")
    .select("rewarded_at")
    .eq("referrer_id", userId);

  return {
    code: profile.referral_code,
    friendsJoined: referrals?.length ?? 0,
    friendsBooked: (referrals ?? []).filter((r) => r.rewarded_at).length,
  };
}

// The customer's full share link, for the "all done" email and the
// tip/review page. Null if they have no code yet (e.g. migration not run),
// so callers simply leave the referral part out.
export async function getReferralLinkForCustomer(
  customerId: string,
): Promise<string | null> {
  const { data, error } = await createServiceClient()
    .from("profiles")
    .select("referral_code, role")
    .eq("id", customerId)
    .maybeSingle();
  if (error || !data?.referral_code || data.role !== "customer") return null;
  return referralLink(data.referral_code);
}

// ── "Who sent you?" box (after a welcome code like WELCOME10) ──

function digitsOnly(value: string) {
  const digits = value.replace(/\D/g, "");
  // Compare US numbers without the leading country code.
  return digits.length === 11 && digits.startsWith("1") ? digits.slice(1) : digits;
}

function plainName(value: string) {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

// Finds the one existing customer the answer clearly points to: an exact
// email, an exact phone number, or an exact full name that only one
// customer has. Anything vaguer returns null and the owner sorts it out
// from the email below, rather than the reward landing on the wrong person.
async function findReferrerByAnswer(
  supabase: ReturnType<typeof createServiceClient>,
  answer: string,
  newCustomerId: string,
): Promise<{ id: string; full_name: string | null } | null> {
  const { data: customers } = await supabase
    .from("profiles")
    .select("id, full_name, email, phone")
    .eq("role", "customer")
    .neq("id", newCustomerId);
  if (!customers) return null;

  let matches: typeof customers = [];
  if (answer.includes("@")) {
    const email = answer.trim().toLowerCase();
    matches = customers.filter((c) => (c.email ?? "").trim().toLowerCase() === email);
  } else if (digitsOnly(answer).length >= 10) {
    const phone = digitsOnly(answer);
    matches = customers.filter((c) => c.phone && digitsOnly(c.phone) === phone);
  } else if (plainName(answer).includes(" ")) {
    const name = plainName(answer);
    matches = customers.filter((c) => c.full_name && plainName(c.full_name) === name);
  }
  return matches.length === 1 ? matches[0] : null;
}

export type WhoReferredResult = "saved" | "not_allowed";

// Called once from the checkout box shown after a new customer applies a
// welcome code. Saves their answer on that welcome coupon (so it can only
// be answered once and shows on their account), links the friend through
// the normal referrals table when there's a clear match (the existing
// rewardReferrerForPaidAppointment then gives the friend 10% once this
// booking is paid), and always emails the owner what was typed.
export async function recordWhoReferred(
  userId: string,
  rawAnswer: string,
): Promise<WhoReferredResult> {
  const answer = rawAnswer.trim().slice(0, 120);
  if (!answer) return "not_allowed";

  const supabase = createServiceClient();

  // Must have applied one of the asking codes, and not answered yet.
  const { data: codeDefs } = await supabase
    .from("coupons")
    .select("id, code")
    .is("customer_id", null)
    .not("code", "is", null);
  const askingIds = (codeDefs ?? [])
    .filter((d) => asksWhoReferred(d.code))
    .map((d) => d.id);
  if (askingIds.length === 0) return "not_allowed";

  const { data: welcomeCoupon } = await supabase
    .from("coupons")
    .select("id, note")
    .eq("customer_id", userId)
    .in("source_code_id", askingIds)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!welcomeCoupon || welcomeCoupon.note) return "not_allowed";

  const { data: newCustomer } = await supabase
    .from("profiles")
    .select("full_name, email, phone, role")
    .eq("id", userId)
    .maybeSingle();
  if (!newCustomer || newCustomer.role !== "customer") return "not_allowed";

  // Claim the answer first: the conditional update means a double-click
  // or a second tab can't record (or email) twice.
  const { data: claimed } = await supabase
    .from("coupons")
    .update({ note: `Welcome code. You told us ${answer} sent you.` })
    .eq("id", welcomeCoupon.id)
    .is("note", null)
    .select("id")
    .maybeSingle();
  if (!claimed) return "not_allowed";

  const referrer = await findReferrerByAnswer(supabase, answer, userId);

  // Same rules as a share link: only a truly new customer, referred once.
  let outcome: "linked" | "no_match" | "already_customer" | "already_referred" =
    "no_match";
  if (referrer) {
    const { count: priorBookings } = await supabase
      .from("appointments")
      .select("id", { count: "exact", head: true })
      .eq("customer_id", userId);
    if ((priorBookings ?? 0) > 0) {
      outcome = "already_customer";
    } else {
      const { error } = await supabase
        .from("referrals")
        .insert({ referrer_id: referrer.id, referred_id: userId });
      outcome = error ? "already_referred" : "linked";
    }
  }

  const newName = newCustomer.full_name?.trim() || "A new customer";
  const referrerName = referrer?.full_name?.trim() || "that customer";
  const outcomeLine = {
    linked: `We matched this to your customer ${referrerName}. They'll get a 10% off coupon (and an email) automatically once ${newName}'s booking is paid.`,
    no_match: `We couldn't match this to one customer on the site, so nobody got a coupon yet. If you know who it is, you can give them 10% off at /admin/coupons.`,
    already_customer: `This matched ${referrerName}, but ${newName} has booked before, so no referral coupon was given. You can still give one at /admin/coupons.`,
    already_referred: `This matched ${referrerName}, but ${newName} was already referred by someone else, so no second coupon was given.`,
  }[outcome];

  await sendEmail(
    BUSINESS_EMAIL,
    `${newName} says a friend sent them`,
    `${newName} used a welcome code and told us who sent them:

"${answer}"

${outcomeLine}

New customer: ${newName}${newCustomer.phone ? ` · ${newCustomer.phone}` : ""}${newCustomer.email ? ` · ${newCustomer.email}` : ""}

${BUSINESS_NAME} site`,
  );

  return "saved";
}
