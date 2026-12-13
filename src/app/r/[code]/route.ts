import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import {
  REFERRAL_COOKIE,
  REFERRAL_COOKIE_MAX_AGE,
  normalizeReferralCode,
} from "@/lib/referrals/constants";

// A customer's share link: /r/<code>. Remembers the code in a cookie for 30
// days, then sends the friend to sign up. The discount itself is only
// granted once the friend actually creates a new account (see
// claimReferralForUser), so visiting this link alone does nothing.
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ code: string }> },
) {
  const { code: rawCode } = await params;
  const code = normalizeReferralCode(rawCode);
  const origin = request.nextUrl.origin;

  if (code) {
    const { data: referrer } = await createServiceClient()
      .from("profiles")
      .select("id")
      .eq("referral_code", code)
      .maybeSingle();

    if (referrer) {
      // Customers opening their own link go to their account page, where the
      // share card is, instead of the friend sign-up page.
      const supabase = await createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user?.id === referrer.id) {
        return NextResponse.redirect(`${origin}/account`);
      }

      const response = NextResponse.redirect(`${origin}/signup?referred=1`);
      response.cookies.set(REFERRAL_COOKIE, code, {
        maxAge: REFERRAL_COOKIE_MAX_AGE,
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
      });
      return response;
    }
  }

  // Unknown or mistyped code: just land on the home page, no discount.
  return NextResponse.redirect(`${origin}/`);
}
