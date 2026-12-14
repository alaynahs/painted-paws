import ServicesExplorer from "@/components/services-explorer";
import { getPricingConfig } from "@/lib/pricing/config";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta(
  "Dog & Cat Grooming Prices | Painted Paws, Pflugerville TX",
  "Baths, tidy-ups and full grooms for dogs, plus gentle bath services for cats. See prices for your pet's size and coat, then book online.",
);

export default async function ServicesPage() {
  const config = await getPricingConfig();

  return (
    <div className="mx-auto max-w-6xl 2xl:max-w-7xl px-6 pt-14 pb-20">
      <header className="mx-auto max-w-2xl text-center">
        <p className="text-sm font-medium tracking-wide text-accent-dark uppercase">
          Services &amp; prices
        </p>
        <h1 className="mt-3 font-serif text-4xl text-foreground sm:text-5xl">
          Every groom starts with the essentials.
        </h1>
        <p className="mt-4 text-muted">
          Pick a service, then make it your own with extras. Every visit uses a
          shampoo chosen for your pet. You&apos;ll see your pet&apos;s exact
          price as you book.
        </p>
      </header>
      <ServicesExplorer config={config} />
    </div>
  );
}
