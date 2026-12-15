import type { Metadata } from "next";
import { BiDashboard } from "@/components/bi/bi-dashboard";

export const metadata: Metadata = {
  title: "BI — Pesquisas e Acessos",
};

export default function AdminPesquisasPage() {
  return <BiDashboard />;
}
