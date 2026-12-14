import Link from "next/link";
import PawIcon from "@/components/paw-icon";
import PortfolioGallery from "@/components/portfolio-gallery";
import ReviewList from "@/components/review-list";
import { createClient } from "@/lib/supabase/server";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta(
  "Grooming Photos & Reviews | Painted Paws, Pflugerville TX",
  "Recent grooms and real customer reviews from our one-on-one grooming studio in Pflugerville, TX.",
);

const testimonials = [
  {
    quote:
      "Bella always comes home so squeaky clean and her coat sparkling. Thank you for taking such good care of her!",
    attribution: "Bella's pet parent, a regular",
  },
  {
    quote: "Very knowledgeable and helpful for our needs.",
    attribution: "A new customer",
  },
  {
    quote:
      "Alaynah and my dog Sammy are best friends! She always loves coming to the salon to see her.",
    attribution: "Sammy's pet parent",
  },
  {
    quote: "Matilda always comes home looking and smelling great! Thank you Alaynah!",
    attribution: "Matilda's pet parent",
  },
  {
    quote:
      "We are beyond happy with our visit. The groom quality, knowledge, and friendliness were a 10/10 across the board. It's clear how much care goes into every appointment.",
    attribution: "A very happy pet parent",
  },
  {
    quote:
      "The de-shed treatment on our husky duo was incredible. The before and after pictures still give us chills. Seeing our babies all cleaned up and fluffy again made our whole day.",
    attribution: "Husky duo's pet parent",
  },
  {
    quote:
      "Always so kind, so patient, and clearly loves what she does. You can tell every dog that walks in gets treated like family.",
    attribution: "A regular client",
  },
  {
    quote:
      "She's so passionate about the pets that come through her door, always eager to learn and always gentle, and it shows in the results every time.",
    attribution: "A grateful pet parent",
  },
  {
    quote:
      "Curbside drop-off and pickup is so easy, right on time every time, and my pup always comes out calm and happy. You can tell how much care goes into keeping things organized.",
    attribution: "A returning pet parent",
  },
  {
    quote:
      "She puts so much heart into every groom and genuinely gets to know each dog. It's obvious in the results and in how comfortable my pup is every time we come back.",
    attribution: "Loyal customer",
  },
];

export default async function PortfolioPage() {
  const supabase = await createClient();
  const { data: photos } = await supabase
    .from("site_photos")
    .select("*")
    .eq("location", "portfolio")
    .order("sort_order", { ascending: true });

  const transformations = (photos ?? []).map((p) => ({
    id: p.id,
    caption: p.caption,
    tag: p.tag ?? "",
    src: supabase.storage.from("site-photos").getPublicUrl(p.storage_path).data
      .publicUrl,
  }));

  // The longest, most detailed review gets the spotlight; the rest follow.
  const featured = testimonials.find((t) => t.attribution === "A very happy pet parent") ?? testimonials[0];
  const others = testimonials.filter((t) => t !== featured);

  return (
    <div className="mx-auto max-w-6xl 2xl:max-w-7xl px-6 pt-14 pb-20">
      <header className="mx-auto max-w-2xl text-center">
        <p className="text-sm font-medium tracking-wide text-accent-dark uppercase">
          Portfolio
        </p>
        <h1 className="mt-3 font-serif text-4xl text-foreground sm:text-5xl">
          Every dog has a story.
        </h1>
        <p className="mt-4 text-muted">
          Real pups, fresh from the table. From a simple bath and blow-out to
          a breed-standard cut. Tap any photo to see it bigger.
        </p>
      </header>

      <PortfolioGallery photos={transformations} />

      <section className="mt-14">
        <figure className="rounded-3xl bg-accent-tint px-6 py-8 text-center sm:px-10">
          <PawIcon className="mx-auto h-6 w-6 text-accent-dark" />
          <blockquote className="mx-auto mt-3 max-w-3xl font-serif text-xl leading-snug text-foreground italic sm:text-2xl">
            &ldquo;{featured.quote}&rdquo;
          </blockquote>
          <figcaption className="mt-3.5 text-[13px] font-semibold tracking-wide text-accent-dark uppercase">
            {featured.attribution}
          </figcaption>
        </figure>

        <h2 className="mt-10 font-serif text-2xl text-foreground sm:text-[26px]">
          What pet parents say
        </h2>
        <ReviewList reviews={others} initial={6} />
      </section>

      <section className="mt-11 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed border-border px-6 py-5">
        <div>
          <p className="font-semibold text-foreground">
            Creative grooming photos are coming soon
          </p>
          <p className="mt-0.5 text-sm text-muted">
            Pet-safe color pops and full designs. We&apos;ll add them here as
            soon as they&apos;re ready.
          </p>
        </div>
        <span className="rounded-full bg-border/70 px-2.5 py-1 text-[11px] font-semibold tracking-wide text-foreground/80 uppercase">
          Coming soon
        </span>
      </section>

      <section className="mt-11 rounded-3xl bg-accent px-6 py-8 text-center text-white">
        <h2 className="font-serif text-[28px]">Ready to see your pup here?</h2>
        <p className="mx-auto mt-1.5 max-w-md text-[15px] text-white/85">
          Book an appointment and let&apos;s create something your dog will
          wear proudly.
        </p>
        <Link
          href="/book"
          className="mt-5 inline-block rounded-full bg-white px-7 py-3 text-sm font-semibold text-[#2c5770] transition-colors hover:bg-white/90"
        >
          Book an appointment
        </Link>
      </section>
    </div>
  );
}
