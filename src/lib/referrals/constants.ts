// Shared by the /r/<code> landing route (sets it) and the signup/auth
// callback flows (read it once, then clear it).
export const REFERRAL_COOKIE = "pp_ref";
export const REFERRAL_COOKIE_MAX_AGE = 60 * 60 * 24 * 30; // 30 days
export const REFERRAL_DISCOUNT_PERCENT = 10;

// Codes are 8 uppercase hex characters (see migration 0071). Anything else
// is rejected before it ever reaches a database query.
export function normalizeReferralCode(raw: string | undefined | null): string | null {
  const code = (raw ?? "").trim().toUpperCase();
  return /^[0-9A-F]{8}$/.test(code) ? code : null;
}

// Share links always use the real public domain (same rule as sitemap.ts),
// so a link copied on a preview deployment still works for the friend.
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL?.startsWith("https://www.")
  ? process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "")
  : "https://www.paintedpawsaustin.com";

export function referralLink(code: string) {
  return `${SITE_URL}/r/${code}`;
}

// Shared coupon codes (made at /admin/coupons, e.g. the one printed on the
// business cards) that, once applied at checkout, ask the new customer who
// sent them. Naming a customer gives that person the normal referral
// reward: 10% off once this new customer's first booking is paid.
export const ASK_WHO_REFERRED_CODES = ["WELCOME10"];

export function asksWhoReferred(code: string | undefined | null) {
  return ASK_WHO_REFERRED_CODES.includes((code ?? "").trim().toUpperCase());
}
