import { Suspense } from "react";
import type { Metadata } from "next";
import { EditionDetailView } from "@/components/portal/edition-detail-view";

export const metadata: Metadata = {
  title: "Edição Oficial",
};

export default async function EdicaoDetalhePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-4xl py-12 text-center text-xs text-muted-foreground">
          Carregando edição…
        </div>
      }
    >
      <EditionDetailView id={id} />
    </Suspense>
  );
}
