"use server";

import { randomBytes } from "crypto";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { claimReferralForUser } from "@/lib/referrals/referrals";
import {
  GUEST_RESUME_PATH,
  clearGuestPet,
  ensureGuestPet,
  parseGuestChoices,
  parseGuestPet,
  readGuestPet,
  writeGuestChoices,
  writeGuestPet,
} from "@/lib/guest-booking";

const bookError = (message: string) =>
  redirect(`/book?error=${encodeURIComponent(message)}`);

// Step one for a visitor with no account: remember the pet they described
// (in a cookie, nothing is saved to the database yet) and move on to
// picking a service and time.
export async function saveGuestPet(formData: FormData) {
  const pet = parseGuestPet({
    name: formData.get("name"),
    species: formData.get("species"),
    breed: formData.get("breed"),
    coat: formData.get("coat"),
    weightLb: Number(formData.get("weightLb")),
    birthDate: formData.get("birthDate"),
    color: formData.get("color"),
    healthConcerns: formData.get("healthConcerns"),
  });
  if (!pet) {
    redirect(
      `/book?pet=edit&error=${encodeURIComponent(
        "Please fill in your pet's name, breed, weight and birthday.",
      )}`,
    );
  }
  await writeGuestPet(pet);
  redirect("/book");
}

// Reads what the guest picked in the booking form (the same hidden fields a
// signed-in booking submits) and remembers it for after they have an account.
async function rememberChoices(formData: FormData) {
  let addOnNames: unknown = [];
  try {
    addOnNames = JSON.parse((formData.get("addOnNames") as string) || "[]");
  } catch {
    addOnNames = [];
  }
  const choices = parseGuestChoices({
    service: formData.get("service"),
    deshed: formData.get("deshed") === "true",
    waterless: formData.get("waterless") === "true",
    creativeTier: formData.get("creativeTier"),
    addOnNames,
    packageTier: formData.get("packageTier"),
    standalone: formData.get("standalone") === "true",
    date: formData.get("date"),
    hour: Number(formData.get("hour")),
    minute: Number(formData.get("minute")),
    customerNote: formData.get("customerNote"),
    pickupDropoff: formData.get("pickupDropoff") === "true",
    pickupAddress: formData.get("pickupAddress"),
  });
  if (!choices || formData.get("hour") === "") {
    bookError("Please pick a day and time first.");
    return;
  }
  await writeGuestChoices(choices);
}

// Last step for a guest: make their account from just a name, phone and
// email, sign them in, save the pet they described, and send them on to the
// normal waiver-and-payment step with everything they picked still in place.
export async function startGuestBooking(formData: FormData) {
  const fullName = ((formData.get("fullName") as string) || "").trim();
  const phone = ((formData.get("phone") as string) || "").trim();
  const email = ((formData.get("email") as string) || "").trim().toLowerCase();
  const smsConsent = formData.get("smsConsent") === "on";

  const pet = await readGuestPet();
  if (!pet) redirect("/book");

  await rememberChoices(formData);

  if (!fullName || !email.includes("@") || phone.replace(/\D/g, "").length < 10) {
    bookError("Please add your name, a phone number and an email to continue.");
  }
  if (!smsConsent) {
    bookError(
      "Please agree to receive appointment texts to continue. That's how we send booking confirmations and reminders.",
    );
  }

  // Already a customer (same email or phone, e.g. booked by phone before)?
  // Their account can't be opened from here without logging in, so send
  // them to log in; their picks are waiting when they come back.
  const serviceClient = createServiceClient();
  const phoneDigits = phone.replace(/\D/g, "");
  const { data: emailMatch } = await serviceClient
    .from("profiles")
    .select("id")
    .ilike("email", email)
    .maybeSingle();
  let existing = !!emailMatch;
  if (!existing) {
    const { data: withPhone } = await serviceClient
      .from("profiles")
      .select("phone")
      .not("phone", "is", null);
    existing = (withPhone ?? []).some(
      (p) => p.phone?.replace(/\D/g, "") === phoneDigits,
    );
  }
  if (existing) {
    redirect(
      `/login?next=${encodeURIComponent(GUEST_RESUME_PATH)}&message=${encodeURIComponent(
        "Looks like you already have an account with us. Log in and we'll pick up your booking right where you left off.",
      )}`,
    );
  }

  // No password is asked for. The account gets a random one nobody sees,
  // used once to sign this browser in; the customer can create their own
  // later from the login page ("Haven't created a password yet?"), the same
  // way customers the owner added by phone do.
  const password = randomBytes(24).toString("base64url");
  const { data: created, error: createError } =
    await serviceClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName, phone },
    });
  if (createError || !created.user) {
    bookError(
      "We couldn't set up your booking with that email. Please check it and try again, or call or text us.",
    );
    return;
  }
  const userId = created.user.id;

  await serviceClient
    .from("profiles")
    .update({ sms_consent: true, sms_consent_at: new Date().toISOString() })
    .eq("id", userId);

  const supabase = await createClient();
  const { error: signInError } = await supabase.auth.signInWithPassword({
    email,
    password,
  });
  if (signInError) {
    redirect(
      `/login?next=${encodeURIComponent(GUEST_RESUME_PATH)}&message=${encodeURIComponent(
        "Your account is ready. Tap “Haven't created a password yet?” below to finish booking.",
      )}`,
    );
  }

  // Arrived through a friend's share link? Same as a normal sign-up.
  await claimReferralForUser(userId);

  const petId = await ensureGuestPet(serviceClient, userId, pet);
  if (petId) await clearGuestPet();

  redirect(GUEST_RESUME_PATH);
}

// Same last step, but signing in with Google instead of typing details.
export async function startGuestBookingWithGoogle(formData: FormData) {
  if (!(await readGuestPet())) redirect("/book");
  await rememberChoices(formData);

  const supabase = await createClient();
  const origin = (await headers()).get("origin");
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${origin}/auth/callback?next=${encodeURIComponent(GUEST_RESUME_PATH)}`,
    },
  });
  if (error || !data.url) {
    bookError("Could not start Google sign-in. Please use your email instead.");
    return;
  }
  redirect(data.url);
}
