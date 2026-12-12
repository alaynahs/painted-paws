import Link from "next/link";
import type { ReactNode } from "react";
import PawIcon from "@/components/paw-icon";
import GiveawayBanner from "@/components/giveaway-banner";
import { GIVEAWAY_DEADLINE_ISO, isGiveawayActive } from "@/lib/giveaway";
import { getActivePromotion } from "@/lib/promotions/actions";
import { getFeaturedCouponCode } from "@/lib/coupons/actions";

function discountLabel(coupon: {
  discountPercent: number | null;
  discountAmount: number | null;
}): string {
  return coupon.discountPercent != null
    ? `${coupon.discountPercent}% off`
    : `$${coupon.discountAmount} off`;
}

export default async function PromoBanner() {
  if (isGiveawayActive()) {
    return <GiveawayBanner deadlineIso={GIVEAWAY_DEADLINE_ISO} />;
  }

  const promo = await getActivePromotion();
  let message: ReactNode = promo
    ? promo.bannerMessage ||
      (promo.discountPercent > 0
        ? `Limited time: ${promo.discountPercent}% off any groom${
            promo.remaining != null
              ? `, only ${promo.remaining} spot${promo.remaining === 1 ? "" : "s"} left`
              : ""
          }`
        : null)
    : null;

  if (!message) {
    const coupon = await getFeaturedCouponCode();
    if (coupon) {
      message = (
        <>
          Use code{" "}
          <span className="font-semibold tracking-wider">{coupon.code}</span>{" "}
          for {discountLabel(coupon)} your next groom
        </>
      );
    }
  }

  if (!message) return null;

  return (
    <Link
      href="/book"
      className="group flex flex-wrap items-center justify-center gap-x-2.5 gap-y-0.5 bg-accent-dark px-4 py-2.5 text-center text-sm leading-snug text-white transition-colors hover:bg-accent sm:text-[15px]"
    >
      <PawIcon className="h-3.5 w-3.5 shrink-0 opacity-75 sm:h-4 sm:w-4" />
      <span>{message}</span>
      <span aria-hidden="true" className="hidden opacity-50 sm:inline">
        ·
      </span>
      <span className="inline-flex basis-full items-center justify-center gap-1 font-semibold underline decoration-white/45 underline-offset-4 group-hover:decoration-white sm:basis-auto">
        Book now
        <svg
          viewBox="0 0 24 24"
          className="h-3.5 w-3.5"
          fill="none"
          stroke="currentColor"
          strokeWidth={2.6}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M5 12h14M13 6l6 6-6 6" />
        </svg>
      </span>
      <PawIcon className="hidden h-4 w-4 shrink-0 opacity-75 sm:block" />
    </Link>
  );
}
