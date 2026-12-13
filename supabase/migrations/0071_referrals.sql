-- Friend referrals. Every customer gets a short personal code that powers
-- their share link (/r/<code>). A brand-new customer who signs up through
-- that link gets a 10% personal coupon right away, and the person who
-- shared it gets their own 10% coupon once the friend's first booking is
-- paid. Both rewards are ordinary rows in `coupons`, so they use the exact
-- same apply-at-checkout / burn-on-payment flow every other coupon does.

-- Volatile default: Postgres fills every existing profile with its own
-- random code when the column is added, and new profiles get one on insert.
alter table profiles
  add column if not exists referral_code text
  default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));

create unique index if not exists profiles_referral_code_unique_idx
  on profiles (referral_code);

create table if not exists referrals (
  id uuid primary key default gen_random_uuid(),
  referrer_id uuid not null references profiles (id) on delete cascade,
  -- Unique: a friend can only ever be referred once.
  referred_id uuid not null unique references profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  -- Set once the referrer's reward coupon has been issued (friend's first
  -- booking paid), so it can never be handed out twice.
  rewarded_at timestamptz,
  rewarded_appointment_id uuid references appointments (id) on delete set null,
  constraint referrals_not_self check (referrer_id <> referred_id)
);

alter table referrals enable row level security;

create policy "referrals_select_own" on referrals
  for select using (
    auth.uid() = referrer_id or auth.uid() = referred_id or is_admin()
  );

create policy "referrals_admin_write" on referrals
  for all using (is_admin()) with check (is_admin());
