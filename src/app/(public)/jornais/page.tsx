import type { Metadata } from "next";
import { PublicEditionsFeed } from "@/components/portal/public-editions-feed";

export const metadata: Metadata = {
  title: "Jornais Oficiais",
};

export default function JornaisPage() {
  return <PublicEditionsFeed />;
}
