import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { claimReferralForUser } from "@/lib/referrals/referrals";

// Landing point for Supabase auth email links (password reset, email
// confirmation) — exchanges the one-time code in the link for a real
// session, then continues on to wherever the link was meant to go.
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next") ?? "/account";

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      // Covers Google sign-up and email-confirmed sign-up arriving through a
      // friend's share link. Safe for existing customers: it only ever
      // rewards a brand-new account with no bookings.
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) await claimReferralForUser(user.id);
      return NextResponse.redirect(`${origin}${next}`);
    }
  }

  return NextResponse.redirect(
    `${origin}/login?error=${encodeURIComponent(
      "That link is invalid or has expired. Please try again.",
    )}`,
  );
}
