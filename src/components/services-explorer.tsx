"use client";

import { useState } from "react";
import Link from "next/link";
import PawIcon from "@/components/paw-icon";
import {
  DOG_WEIGHT_LABELS,
  PUPPY_WEIGHT_LABELS,
  type DogWeightClass,
  type PricingConfig,
  type PuppyWeightBand,
  type WeightCoatPrice,
} from "@/lib/pricing/pricing";

type Species = "dog" | "cat";
type Coat = "short" | "long";

const DOG_WEIGHT_CLASSES: DogWeightClass[] = ["small", "medium", "large", "xlarge"];
const PUPPY_WEIGHT_BANDS: PuppyWeightBand[] = ["under5", "under10", "under20", "over20"];

const DOG_FREE_WITH_GROOM = [
  "Ear cleaning",
  "Paw pad shave",
  "Sanitary shave",
  "Nail trim",
  "Anal glands",
];
const DOG_EXTRAS = [
  "Bow or bandana",
  "Paw + nose balm",
  "Ear plucking",
  "Deep coat conditioner",
  "Bow + braids",
  "Nail polish",
  "Teeth brushing",
  "Flea bath",
  "Extra brushing",
  "Nail trim + grind",
];
const CAT_ADD_ONS = [
  "Ear cleaning",
  "Paw pad shave",
  "Sanitary trim",
  "Extra brushing",
  "Nail trim",
  "Nail caps",
];

const PACKAGES = [
  {
    key: "freshStart" as const,
    name: "Fresh Start",
    altName: "Refresh",
    body: "Teeth brushing, a bandana or bow, and a deep coat conditioner.",
  },
  {
    key: "pampered" as const,
    name: "Pampered",
    altName: "Indulge",
    body: "Everything in Fresh Start, plus nail grinding.",
  },
  {
    key: "vip" as const,
    name: "VIP Treatment",
    altName: "Prestige",
    body: "Everything in Pampered, plus a paw & nose balm, massage, and a discount on your next visit.",
  },
];

const MEMBERSHIPS = [
  { name: "Bath", body: "A monthly Bath." },
  { name: "Bath & Tidy", body: "A monthly Bath and Tidy Up." },
  { name: "Bath & Full Groom", body: "A monthly Bath and Full Groom." },
];

const CREATIVE_TIERS = [
  { name: "Accent / Color Pop", body: "A single pop of color on the ears, tail, or feet. Any size dog." },
  { name: "Showstopper / Mini Makeover", body: "Multiple color accents across the coat. Any size dog." },
  { name: "Fantasy / Full Transformation", body: "A complete design transformation, priced by your dog's size." },
];

const PICKUP_RULES = [
  "We give arrival and pickup time windows, not exact times.",
  "Pets must be ready to go when we arrive. Additional waiting may incur extra fees.",
  "Dogs must be on a leash; cats must be in a carrier.",
  "We do not enter customers' homes.",
  "Photos are taken for documentation before departure.",
];

const money = (n: number) => `$${n}`;
const lowest = (prices: Record<string, WeightCoatPrice>) =>
  Math.min(...Object.values(prices).flatMap((p) => [p.short, p.long]));

function Check({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={3}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`h-3.5 w-3.5 shrink-0 text-accent ${className}`}
    >
      <path d="M5 12l5 5 9-10" />
    </svg>
  );
}

type Service = {
  name: string;
  pre: string;
  price: string;
  blurb: string;
  items: string[];
  note?: string;
};

function ServiceCard({ s }: { s: Service }) {
  return (
    <article className="flex flex-col gap-1.5 rounded-2xl border border-border bg-card p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="font-serif text-xl text-foreground">{s.name}</h3>
        <span className="shrink-0 text-sm text-muted">
          {s.pre}{" "}
          <strong className="text-lg font-semibold text-accent-dark">{s.price}</strong>
        </span>
      </div>
      <p className="text-sm text-foreground/80">{s.blurb}</p>
      <ul className="mt-2 space-y-1.5 border-t border-border pt-3 text-[13px] text-foreground/80">
        {s.items.map((it) => (
          <li key={it} className="flex gap-2">
            <Check className="mt-0.5" />
            {it}
          </li>
        ))}
      </ul>
      {s.note && <p className="mt-1 text-xs text-muted">{s.note}</p>}
    </article>
  );
}

function PriceChip({ name, price }: { name: string; price: string }) {
  return (
    <div className="flex justify-between gap-2 rounded-xl bg-background px-3 py-2 text-[13px]">
      <span className="text-foreground/80">{name}</span>
      <strong className="font-semibold text-foreground">{price}</strong>
    </div>
  );
}

const sectionTitle = "font-serif text-2xl text-foreground sm:text-[26px]";

export default function ServicesExplorer({ config }: { config: PricingConfig }) {
  const [species, setSpecies] = useState<Species>("dog");
  const [coat, setCoat] = useState<Coat>("short");
  const dog = species === "dog";
  const deshed = money(config.flatFees.deshed);

  const dogServices: Service[] = [
    {
      name: "Bath",
      pre: "from",
      price: money(lowest(config.dog.bath)),
      blurb: "A refreshing wash and blow-dry.",
      items: ["Shampoo picked for your pet", "15-min brush-out", "Nail trim", "Ear cleaning", "Cologne"],
      note: "Anal gland expression, paw pad trim, and sanitary trim available on request.",
    },
    {
      name: "De-Shed Bath",
      pre: "Bath",
      price: `+${deshed}`,
      blurb: "A Bath with a deep de-shedding treatment.",
      items: ["Everything in a Bath", "15 extra minutes of brushing", "De-shedding treatment"],
    },
    {
      name: "Tidy Up",
      pre: "from",
      price: money(lowest(config.dog.trim)),
      blurb: "A bath plus a light trim.",
      items: ["Everything in a Bath", "Face, feet, and sanitary trim"],
    },
    {
      name: "Full Groom",
      pre: "from",
      price: money(lowest(config.dog.haircut)),
      blurb: "A bath plus a complete haircut.",
      items: ["Everything in a Bath", "Full body contour or breed-standard cut"],
    },
  ];

  const catServices: Service[] = [
    {
      name: "Bath",
      pre: "from",
      price: money(Math.min(config.cat.bath.short, config.cat.bath.long)),
      blurb: "A gentle water bath and blow-out.",
      items: ["Water bath and blow-out", "15-min brushing", "Nail clipping", "Ear cleaning"],
    },
    {
      name: "De-Shed Bath",
      pre: "Bath",
      price: `+${deshed}`,
      blurb: "A Bath with a deep de-shedding treatment.",
      items: ["Everything in a Bath", "15 extra minutes of brushing", "De-shedding treatment"],
    },
    {
      name: "Bath & Tidy",
      pre: "from",
      price: money(Math.min(config.cat.lightTrim.short, config.cat.lightTrim.long)),
      blurb: "A bath plus a light trim.",
      items: ["Everything in a Bath", "Paw pad shave and sanitary trim"],
    },
    {
      name: "Flea Bath",
      pre: "flat",
      price: money(config.cat.fleaBath),
      blurb: "A flea treatment bath and rinse, any size or coat.",
      items: ["Eliminates fleas", "Soothes irritated skin"],
      note: `Flea Bath & Tidy adds a paw pad shave and sanitary trim: ${money(config.cat.fleaBathTidy)} flat.`,
    },
  ];

  const pill = (on: boolean) =>
    `inline-flex min-h-[60px] items-center justify-center gap-2.5 rounded-2xl border-2 text-base font-semibold text-foreground transition-colors ${
      on ? "border-accent bg-accent-tint" : "border-border bg-card hover:border-accent-dark/60"
    }`;

  return (
    <>
      <div
        role="group"
        aria-label="Show services for"
        className="mx-auto mt-8 grid max-w-md grid-cols-2 gap-3"
      >
        {(
          [
            ["dog", "Dogs"],
            ["cat", "Cats"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={species === id}
            onClick={() => setSpecies(id)}
            className={pill(species === id)}
          >
            <PawIcon className="h-5 w-5 text-accent-dark" />
            {label}
          </button>
        ))}
      </div>

      {/* Services */}
      <section className="mt-11">
        <h2 className={sectionTitle}>{dog ? "Services for dogs" : "Services for cats"}</h2>
        <div className="mt-4 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          {(dog ? dogServices : catServices).map((s) => (
            <ServiceCard key={s.name} s={s} />
          ))}
        </div>
      </section>

      {/* Prices */}
      <section className="mt-11">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className={sectionTitle}>Find your price</h2>
            <p className="mt-1 text-sm text-muted">
              {dog
                ? "Dog prices go by size and coat. Pick a coat to see your price."
                : "Cat prices go by coat length, not weight."}
            </p>
          </div>
          {dog && (
            <div role="group" aria-label="Coat type" className="inline-flex gap-1 rounded-full bg-border/60 p-1">
              {(
                [
                  ["short", "Short coat"],
                  ["long", "Long or curly"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={coat === id}
                  onClick={() => setCoat(id)}
                  className={`min-h-10 rounded-full px-4 text-sm font-semibold transition-colors ${
                    coat === id ? "bg-card text-foreground shadow-sm" : "text-muted hover:text-foreground"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="mt-4 grid items-start gap-3.5 lg:grid-cols-2">
          <div className="rounded-2xl border border-border bg-card p-5">
            <p className="mb-3 text-[15px] font-semibold text-foreground">
              {dog ? (coat === "long" ? "Dogs with a long or curly coat" : "Dogs with a short coat") : "Cats"}
            </p>
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="text-right text-xs font-semibold uppercase tracking-wide text-muted">
                  <th className="pb-2 text-left">{dog ? "Size" : "Coat"}</th>
                  <th className="pb-2 pl-2">Bath</th>
                  <th className="pb-2 pl-2">{dog ? "Tidy Up" : "Bath & Tidy"}</th>
                  {dog && <th className="pb-2 pl-2">Full Groom</th>}
                </tr>
              </thead>
              <tbody>
                {dog
                  ? DOG_WEIGHT_CLASSES.map((wc) => {
                      const [label, range] = DOG_WEIGHT_LABELS[wc].replace(")", "").split(" (");
                      return (
                        <tr key={wc} className="border-t border-border text-right font-semibold text-foreground">
                          <td className="py-2.5 text-left font-medium">
                            {label}
                            <span className="block text-xs font-normal text-muted">{range}</span>
                          </td>
                          <td className="py-2.5 pl-2">{money(config.dog.bath[wc][coat])}</td>
                          <td className="py-2.5 pl-2">{money(config.dog.trim[wc][coat])}</td>
                          <td className="py-2.5 pl-2">{money(config.dog.haircut[wc][coat])}</td>
                        </tr>
                      );
                    })
                  : (["short", "long"] as const).map((c) => (
                      <tr key={c} className="border-t border-border text-right font-semibold text-foreground">
                        <td className="py-2.5 text-left font-medium">
                          {c === "short" ? "Short coat" : "Long coat"}
                          <span className="block text-xs font-normal text-muted">Any size</span>
                        </td>
                        <td className="py-2.5 pl-2">{money(config.cat.bath[c])}</td>
                        <td className="py-2.5 pl-2">{money(config.cat.lightTrim[c])}</td>
                      </tr>
                    ))}
              </tbody>
            </table>
            <p className="mt-2.5 text-xs text-muted">
              {dog
                ? `De-shed (+${deshed}), add-ons, and packages are added on top.`
                : `Flea Bath ${money(config.cat.fleaBath)} and Flea Bath & Tidy ${money(config.cat.fleaBathTidy)} flat, any size or coat. De-shed and add-ons are added on top.`}
            </p>
          </div>

          <div className="space-y-3.5">
            {dog ? (
              <>
                <div className="rounded-2xl border border-border bg-card p-5">
                  <p className="text-[15px] font-semibold text-foreground">
                    Puppies <span className="font-normal text-muted">(under 6 months)</span>
                  </p>
                  <p className="mt-1 text-[13px] text-muted">
                    Priced by weight. Prices shown are Bath, Tidy Up, and Full Groom. A Puppy Intro to
                    Grooming is {money(config.puppy.introPrice)} flat, any size.
                  </p>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    {PUPPY_WEIGHT_BANDS.map((b) => (
                      <PriceChip
                        key={b}
                        name={PUPPY_WEIGHT_LABELS[b]}
                        price={`${money(config.puppy.bath[b])} · ${money(config.puppy.trim[b])} · ${money(config.puppy.haircut[b])}`}
                      />
                    ))}
                  </div>
                </div>
                <div className="rounded-2xl border border-border bg-card p-5">
                  <p className="text-[15px] font-semibold text-foreground">
                    Big doodles <span className="font-normal text-muted">(45 lb and up)</span>
                  </p>
                  <p className="mt-1 text-[13px] text-muted">
                    One flat price for standard-size doodle crosses (Goldendoodle, Labradoodle, and
                    similar), any coat. Smaller doodles use the table.
                  </p>
                  <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                    <PriceChip name="Bath" price={money(config.doodleMix.bath45Plus)} />
                    <PriceChip name="Tidy Up" price={money(config.doodleMix.trim45Plus)} />
                    <PriceChip name="Full Groom" price={money(config.doodleMix.haircut45Plus)} />
                  </div>
                </div>
              </>
            ) : (
              <div className="rounded-2xl border border-border bg-card p-5">
                <p className="text-[15px] font-semibold text-foreground">Kittens</p>
                <p className="mt-1 text-[13px] text-muted">
                  Flat price, any size or coat. Waterless options are for kittens not yet ready for a
                  full water bath.
                </p>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  <PriceChip name="Bath" price={money(config.cat.kitten.bath)} />
                  <PriceChip name="Bath & Tidy" price={money(config.cat.kitten.lightTrim)} />
                  <PriceChip name="Waterless Bath" price={money(config.cat.kitten.waterlessBath)} />
                  <PriceChip name="Waterless Bath & Tidy" price={money(config.cat.kitten.waterlessLightTrim)} />
                  <PriceChip name="Flea Bath" price={money(config.cat.kitten.fleaBath)} />
                  <PriceChip name="Flea Bath & Tidy" price={money(config.cat.kitten.fleaBathTidy)} />
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Add-ons */}
      <section className="mt-11 rounded-3xl border border-border bg-card p-6">
        <h2 className={sectionTitle}>Add-ons</h2>
        <p className="mt-1 text-sm text-muted">
          Add any of these to a visit. Each one can also be booked on its own for a quick visit with no bath.
        </p>
        {dog && (
          <>
            <p className="mt-5 mb-2 text-[13px] font-semibold text-accent-dark">
              Already included free with every Bath, Tidy Up, and Full Groom
            </p>
            <div className="flex flex-wrap gap-2">
              {DOG_FREE_WITH_GROOM.map((name) => (
                <span
                  key={name}
                  className="inline-flex items-center gap-1.5 rounded-full bg-accent-tint px-3 py-1.5 text-[13px] text-accent-dark"
                >
                  <Check />
                  {name}
                </span>
              ))}
            </div>
          </>
        )}
        <p className="mt-5 mb-2 text-[13px] font-semibold text-foreground/80">
          {dog ? "Extras" : "Add-ons for cats"}
        </p>
        <div className="flex flex-wrap gap-2">
          {(dog ? DOG_EXTRAS : CAT_ADD_ONS).map((name) => (
            <span
              key={name}
              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-3 py-1.5 text-[13px] text-foreground"
            >
              <PawIcon className="h-3.5 w-3.5 text-accent" />
              {name}
            </span>
          ))}
        </div>
      </section>

      {/* Packages */}
      <section className="mt-11">
        <h2 className={sectionTitle}>Packages</h2>
        <p className="mt-1 text-sm text-muted">
          Can&apos;t decide? These bundle our most popular extras, added on top of any service.
        </p>
        <div className="mt-4 grid gap-3.5 sm:grid-cols-3">
          {PACKAGES.map((p) => (
            <article key={p.key} className="rounded-2xl border border-border bg-card p-5">
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="font-serif text-xl text-foreground">{p.name}</h3>
                <strong className="shrink-0 text-[17px] font-semibold text-accent-dark">
                  +{money(config.packages[p.key])}
                </strong>
              </div>
              <p className="mt-0.5 text-xs text-muted">Also called {p.altName}</p>
              <p className="mt-2.5 text-sm text-foreground/80">{p.body}</p>
            </article>
          ))}
        </div>
      </section>

      {/* Memberships */}
      <section className="mt-11 rounded-3xl bg-accent-tint p-6">
        <div className="flex flex-wrap items-end justify-between gap-2.5">
          <div>
            <h2 className={sectionTitle}>Monthly memberships</h2>
            <p className="mt-1 text-sm text-foreground/80">
              For regulars: one visit a month at your dog&apos;s normal rate, priority booking, and{" "}
              {config.memberAddonDiscountPercent}% off add-ons and bundles.
            </p>
          </div>
          <Link
            href="/membership"
            className="text-sm font-semibold text-accent-dark underline underline-offset-4 hover:text-accent"
          >
            See memberships →
          </Link>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {MEMBERSHIPS.map((m) => (
            <div key={m.name} className="rounded-2xl bg-card px-4.5 py-4">
              <p className="font-serif text-lg text-foreground">{m.name}</p>
              <p className="mt-1 text-[13px] text-foreground/80">{m.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Creative */}
      {dog && (
        <section className="mt-11">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className={sectionTitle}>Creative grooming</h2>
            <span className="rounded-full bg-border/70 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-foreground/80">
              Coming soon
            </span>
          </div>
          <p className="mt-1 text-sm text-muted">
            A splash of color or a full design on top of any Full Groom. Pet-safe dye, applied with
            care. Not bookable yet. Check back soon!
          </p>
          <div className="mt-3.5 grid gap-3 sm:grid-cols-3">
            {CREATIVE_TIERS.map((t) => (
              <div key={t.name} className="rounded-2xl border border-dashed border-border px-4.5 py-4">
                <p className="text-[15px] font-semibold text-foreground">{t.name}</p>
                <p className="mt-1 text-[13px] text-muted">{t.body}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Pickup */}
      <section className="mt-11 rounded-3xl border border-border bg-card p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className={sectionTitle}>Pickup &amp; drop-off</h2>
          <span className="text-sm text-muted">
            <strong className="text-lg font-semibold text-accent-dark">
              {money(config.flatFees.pickupDropoff)}
            </strong>{" "}
            flat, up to 2 animals per trip
          </span>
        </div>
        <p className="mt-1 text-sm text-foreground/80">
          We come to you within a 15-minute radius. Add it when you book.
        </p>
        <ul className="mt-4 grid gap-x-6 gap-y-2.5 text-sm text-foreground/80 md:grid-cols-2">
          {PICKUP_RULES.map((r) => (
            <li key={r} className="flex gap-2">
              <Check className="mt-1" />
              {r}
            </li>
          ))}
        </ul>
        <p className="mt-4">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-tint px-3 py-1.5 text-[13px] font-medium text-accent-dark">
            <Check />
            Clean driving record
          </span>
        </p>
      </section>

      {/* Closing */}
      <section className="mt-11 rounded-3xl bg-accent px-6 py-8 text-center text-white">
        <h2 className="font-serif text-[28px]">Ready when you are</h2>
        <p className="mx-auto mt-1.5 max-w-md text-[15px] text-white/85">
          Pick a service and a time in a few taps. You&apos;ll see your total before you pay.
        </p>
        <Link
          href="/book"
          className="mt-5 inline-block rounded-full bg-white px-7 py-3 text-sm font-semibold text-[#2c5770] transition-colors hover:bg-white/90"
        >
          Book an appointment
        </Link>
      </section>
    </>
  );
}
