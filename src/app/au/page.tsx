import type { Metadata } from "next";
import TravelApp from "../TravelApp";

export const metadata: Metadata = {
  title: "TAB – Your Travel AI Buddy",
  applicationName: "TAB",
  description: "3 open places near you, picked by AI from real places, with walking directions.",
};

// English version, photo background.
export default function EnglishHome() {
  return <TravelApp hero="photos" lang="en" />;
}
