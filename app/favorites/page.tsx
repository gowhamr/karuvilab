import type { Metadata } from "next";
import FavoritesClientWrapper from "./FavoritesClientWrapper";

export const metadata: Metadata = {
  title: "Favorites",
  description: "Your curated list of favorited tools in KaruviLab.",
  robots: {
    index: false,
    follow: true,
  },
  alternates: {
    canonical: "https://karuvilab.com/favorites/",
  },
};

export default function FavoritesPage() {
  return (
    <div className="max-w-7xl mx-auto px-4 md:px-8 py-12">
      <FavoritesClientWrapper />
    </div>
  );
}
