"use server";

import { createClient } from "@/lib/supabase/server";
import { recordWhoReferred } from "./referrals";

// Checkout "Who sent you?" box. The signed-in customer is always taken from
// the session, never from the browser, and every other check lives in
// recordWhoReferred.
export async function submitWhoReferred(answer: string): Promise<{ ok: boolean }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || typeof answer !== "string") return { ok: false };
  const result = await recordWhoReferred(user.id, answer);
  return { ok: result === "saved" };
}
