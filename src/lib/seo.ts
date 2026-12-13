import type { Metadata } from "next";

// The title and short description Google (and link previews in texts and
// social apps) show for one page. Each public page gets its own, so search
// results describe that page instead of repeating the home page's wording.
export function pageMeta(title: string, description: string): Metadata {
  return {
    title,
    description,
    openGraph: {
      title,
      description,
      images: [{ url: "/og-image.jpg", width: 1200, height: 630 }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: ["/og-image.jpg"],
    },
  };
}
