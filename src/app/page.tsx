import Image from "next/image";
import Link from "next/link";
import HeroFadeGallery from "@/components/hero-fade-gallery";
import HeroQuoteRotator from "@/components/hero-quote-rotator";
import PawIcon from "@/components/paw-icon";
import RevealOnScroll from "@/components/reveal-on-scroll";
import ShowMoreReviews from "@/components/show-more-reviews";
import TrackHomeLanding from "@/components/track-home-landing";
import { createClient } from "@/lib/supabase/server";

// Real reviews, ordered longest to shortest.
const realReviews = [
  {
    quote:
      "My toy poodle was way overdue for a groom and got all the attention and pampering she wanted. She came home happy and looking so cute! I live about 30 minutes away, but it's absolutely worth the drive. Highly recommend!",
    attribution: "Grace G.",
  },
  {
    quote:
      "They did an awesome job with my Pomeranian mix, especially considering he was way overdue and needed some extra attention. He looks and feels so much better, we will be back for sure!",
    attribution: "Camille E.",
  },
  {
    quote:
      "Love coming to Painted Paws Austin. She has reasonable prices, gentle and kind with my pup. Millie has no problem going straight to the door.",
    attribution: "Nayda H.",
  },
  {
    quote:
      "Just had my dog groomed by Alaynah yesterday and she did a fantastic job. I highly recommend.",
    attribution: "Mary Anne S.",
  },
  {
    quote: "Alaynah did an amazing job. We will be back.",
    attribution: "Jamie M.",
  },
  {
    quote: "Great experience with my 2 Shih Tzus.",
    attribution: "Eve G.",
  },
];

// Word-for-word sentences from the reviews above, for the hero.
const heroQuotes = [
  {
    quote:
      "She came home happy and looking so cute! I live about 30 minutes away, but it's absolutely worth the drive.",
    attribution: "Grace G.",
  },
  {
    quote:
      "He was way overdue and needed some extra attention. He looks and feels so much better, we will be back for sure!",
    attribution: "Camille E.",
  },
  {
    quote:
      "She has reasonable prices, gentle and kind with my pup. Millie has no problem going straight to the door.",
    attribution: "Nayda H.",
  },
  {
    quote:
      "Just had my dog groomed by Alaynah yesterday and she did a fantastic job. I highly recommend.",
    attribution: "Mary Anne S.",
  },
];

const steps = [
  {
    title: "Book online",
    body: "Pick your pet, service and time in a couple of minutes. Next-day spots are often open.",
  },
  {
    title: "Text us from the driveway",
    body: "Park, send a quick text, and we'll meet you at your car to bring your pet in.",
  },
  {
    title: "Pick up a happy pet",
    body: "We'll text when they're ready and bring them back out to you, fresh and calm.",
  },
];

const features = [
  {
    title: "Truly one-on-one",
    body: "Your pet is the only one here during their visit. No kennels, no crowded lobby, no waiting in a cage.",
  },
  {
    title: "A calm in-home studio",
    body: "A quiet, dedicated grooming space in a real home, not a busy commercial salon.",
  },
  {
    title: "Never rushed",
    body: "Every visit gets the time it needs, with patient, gentle handling for nervous first-timers.",
  },
  {
    title: "Dogs and cats welcome",
    body: "Baths, trims and full grooms for dogs, plus gentle bath and tidy services for cats.",
  },
  {
    title: "Pampered top to bottom",
    body: "Warm baths, soft towels, and luxury shampoo and conditioner picked for your pet's coat and skin.",
  },
  {
    title: "A little extra luxury",
    body: "Bows, balms and blow-outs for pets who like to leave feeling a little fancier.",
  },
];

function Eyebrow({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-xs font-semibold tracking-widest text-accent-dark uppercase">
      {children}
    </p>
  );
}

export default async function Home() {
  const supabase = await createClient();
  const [{ data: heroPhotos }, { data: workPhotos }] = await Promise.all([
    supabase
      .from("site_photos")
      .select("*")
      .eq("location", "hero")
      .order("sort_order", { ascending: true }),
    supabase
      .from("site_photos")
      .select("*")
      .eq("location", "portfolio")
      .order("sort_order", { ascending: true })
      .limit(4),
  ]);

  const publicUrl = (path: string) =>
    supabase.storage.from("site-photos").getPublicUrl(path).data.publicUrl;

  const galleryItems = (heroPhotos ?? []).map((p) => ({
    src: publicUrl(p.storage_path),
    caption: p.caption,
  }));

  const recentWork = (workPhotos ?? []).map((p) => ({
    id: p.id as string,
    src: publicUrl(p.storage_path),
    caption: (p.caption ?? "") as string,
    tag: (p.tag ?? "") as string,
  }));

  return (
    <div>
      <TrackHomeLanding />

      {/* Hero */}
      <section className="mx-auto max-w-6xl 2xl:max-w-7xl px-6 pt-5 pb-14 sm:pt-20 sm:pb-20">
        <div className="grid items-center gap-10 lg:grid-cols-[1.1fr_0.9fr] lg:gap-12">
          <div className="max-w-2xl">
            <Eyebrow>
              Village at Northtown, Pflugerville, TX &middot; By appointment
              only
            </Eyebrow>
            <h1 className="mt-4 font-serif text-[42px] leading-[1.04] tracking-tight text-foreground sm:text-6xl">
              One-on-one{" "}
              <span className="italic text-accent-dark">pet grooming.</span>
            </h1>
            <p className="mt-4 max-w-lg text-base leading-relaxed text-muted sm:mt-5 sm:text-lg">
              A private, in-home grooming studio for pets who deserve
              unhurried, one-on-one attention. From classic baths to
              breed-standard haircuts, in a space built for calm, not chaos.
            </p>
            <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-sm font-medium text-muted">
              {[
                "Zero cages",
                "Next-day availability",
                "Insured",
                "3-Day Look Great Guarantee",
              ].map((t) => (
                <li key={t} className="flex items-center gap-1.5">
                  <svg viewBox="0 0 20 20" className="h-3.5 w-3.5 text-accent-dark" fill="none" aria-hidden="true">
                    <path d="M4 10.5l3.5 3.5L16 6" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  {t}
                </li>
              ))}
            </ul>
            <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              <Link
                href="/book"
                className="rounded-full bg-accent px-7 py-3.5 text-center text-sm font-semibold text-white transition-colors hover:bg-accent-dark"
              >
                Book an appointment
              </Link>
              <Link
                href="/portfolio"
                className="rounded-full border border-border px-7 py-3.5 text-center text-sm font-medium text-foreground transition-colors hover:border-accent-dark hover:text-accent-dark"
              >
                See our work
              </Link>
            </div>
            <div className="mt-6">
              <HeroQuoteRotator quotes={heroQuotes} />
            </div>
          </div>
          <HeroFadeGallery items={galleryItems.length > 0 ? galleryItems : undefined} />
        </div>
      </section>

      {/* How a visit works */}
      <section className="border-y border-border bg-card">
        <div className="mx-auto max-w-6xl 2xl:max-w-7xl px-6 py-12 sm:py-16">
          <Eyebrow>How a visit works</Eyebrow>
          <h2 className="mt-2 font-serif text-3xl tracking-tight text-foreground sm:text-4xl">
            Easy for you. Calm for them.
          </h2>
          <ol className="mt-7 grid gap-3 sm:grid-cols-3 sm:gap-4">
            {steps.map((s, i) => (
              <li key={s.title} className="rounded-2xl border border-border bg-background p-5">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-accent-tint text-sm font-semibold text-accent-dark">
                  {i + 1}
                </span>
                <h3 className="mt-3 font-serif text-xl text-foreground">{s.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-muted">{s.body}</p>
              </li>
            ))}
          </ol>
          <p className="mt-4 text-sm text-muted">
            Our studio is a pet-only zone, so drop-off and pickup happen at
            your car. No walk-ins. Appointments only.
          </p>
        </div>
      </section>

      {/* Why Painted Paws */}
      <section className="mx-auto max-w-6xl 2xl:max-w-7xl px-6 pt-14 pb-12 sm:pt-20">
        <RevealOnScroll className="max-w-2xl">
          <Eyebrow>The Painted Paws difference</Eyebrow>
          <h2 className="mt-2 font-serif text-3xl tracking-tight text-foreground sm:text-4xl">
            Less salon, more spa day.
          </h2>
          <p className="mt-3 text-muted">
            No waiting rooms full of strangers, no cage dryers humming down
            the hall. Just your pet, one groomer, and a quiet, cozy space
            built entirely around them.
          </p>
        </RevealOnScroll>
        <div className="mt-9 grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((f, i) => (
            <RevealOnScroll key={f.title} delay={(i % 3) * 100} className="flex gap-3.5">
              <PawIcon className="mt-1 h-5 w-5 flex-none text-accent" />
              <div>
                <h3 className="font-serif text-lg text-foreground">{f.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-muted">{f.body}</p>
              </div>
            </RevealOnScroll>
          ))}
        </div>
      </section>

      {/* Recent work */}
      {recentWork.length > 0 && (
        <section className="mx-auto max-w-6xl 2xl:max-w-7xl px-6 pt-4 pb-14 sm:pb-20">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-2">
            <h2 className="font-serif text-3xl tracking-tight text-foreground sm:text-4xl">
              Fresh off the table
            </h2>
            <Link href="/portfolio" className="text-sm font-semibold text-accent-dark hover:underline">
              See the full portfolio &rarr;
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {recentWork.map((p) => (
              <Link key={p.id} href="/portfolio" className="group block">
                <div className="relative aspect-[4/5] overflow-hidden rounded-2xl bg-accent-tint">
                  <Image
                    src={p.src}
                    alt={p.tag ? `${p.caption}, ${p.tag}` : p.caption}
                    fill
                    sizes="(min-width: 1024px) 270px, 50vw"
                    className="object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                  />
                </div>
                <p className="mt-2 font-serif text-base text-foreground">{p.caption}</p>
                {p.tag && <p className="text-[13px] text-muted">{p.tag}</p>}
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Meet your groomer */}
      <section className="bg-accent-tint">
        <div className="mx-auto grid max-w-5xl items-center 2xl:max-w-6xl gap-8 px-6 py-14 sm:py-20 lg:grid-cols-[0.8fr_1.2fr] lg:gap-12">
          <RevealOnScroll className="mx-auto w-full max-w-[280px] lg:max-w-sm">
            <div className="relative aspect-[3/4] overflow-hidden rounded-3xl">
              <Image
                src="/about-groomer-corgi.jpg"
                alt="Alaynah, the Painted Paws groomer, with a corgi"
                fill
                sizes="(min-width: 1024px) 384px, 280px"
                className="object-cover"
              />
            </div>
          </RevealOnScroll>
          <div>
            <Eyebrow>Meet your groomer</Eyebrow>
            <h2 className="mt-2 font-serif text-3xl tracking-tight text-foreground sm:text-4xl">
              Hi, I&apos;m Alaynah.
            </h2>
            <p className="mt-4 leading-relaxed text-foreground/85">
              I started as a dog walker and sitter, then a bather, then went
              to school to become a groomer and professional pet stylist. I
              went solo to give pets the experience I always wished they could
              have.
            </p>
            <p className="mt-3 leading-relaxed text-foreground/85">
              Most big salons are built around speed, which never gives a pet
              the chance to feel truly comfortable. Painted Paws does it
              differently: unhurried, personal, and paced around your pet, not
              the clock.
            </p>
            <details className="group mt-3">
              <summary className="cursor-pointer list-none text-sm font-semibold text-accent-dark underline underline-offset-4 [&::-webkit-details-marker]:hidden">
                <span className="group-open:hidden">Read more about me</span>
                <span className="hidden group-open:inline">Show less</span>
              </summary>
              <p className="mt-3 leading-relaxed text-foreground/85">
                Animals have been part of my life since childhood. I&apos;ve
                raised birds, rabbits, guinea pigs, a horse, dogs, cats, and
                even a hedgehog, so I bring a real understanding of animal
                behavior and comfort to every appointment.
              </p>
            </details>
          </div>
        </div>
      </section>

      {/* Reviews */}
      <section className="mx-auto max-w-6xl 2xl:max-w-7xl px-6 pt-14 pb-12 sm:pt-20">
        <div className="text-center">
          <Eyebrow>What pet parents say</Eyebrow>
          <h2 className="mt-2 font-serif text-3xl tracking-tight text-foreground sm:text-4xl">
            Happy pets, happy people.
          </h2>
        </div>
        <div className="mt-8">
          <ShowMoreReviews reviews={realReviews} />
        </div>
      </section>

      {/* Closing */}
      <section className="mx-auto max-w-6xl 2xl:max-w-7xl px-6 pb-16 sm:pb-20">
        <div className="rounded-3xl bg-accent px-6 py-10 text-center text-white">
          <h2 className="font-serif text-3xl tracking-tight sm:text-4xl">
            Ready for your pup&apos;s (or kitty&apos;s) spa day?
          </h2>
          <p className="mx-auto mt-3 max-w-md text-white/85">
            Spots are limited to keep every visit calm and unhurried. Booking
            online takes about two minutes.
          </p>
          <Link
            href="/book"
            className="mt-6 inline-block rounded-full bg-white px-8 py-3.5 text-sm font-semibold text-[#2c5770] transition-colors hover:bg-white/90"
          >
            Book an appointment
          </Link>
        </div>
      </section>
    </div>
  );
}
