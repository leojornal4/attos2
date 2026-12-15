import type { Metadata } from "next";
import { AdminEditionsTable } from "@/components/admin/editions-table";

export const metadata: Metadata = {
  title: "Jornais Oficiais",
};

export default function AdminJornaisPage() {
  return <AdminEditionsTable />;
}
