import { Metadata } from "next";
import SettingsClient from "./SettingsClient";

export const metadata: Metadata = {
  title: "Settings",
  description: "Theme, accessibility, storage, and privacy preferences for KaruviLab.",
  robots: {
    index: false,
    follow: true,
  },
  alternates: {
    canonical: "https://karuvilab.com/settings/",
  },
};

export default function SettingsPage() {
  return (
    <div className="max-w-7xl mx-auto px-4 md:px-8 py-12">
      <SettingsClient />
    </div>
  );
}
