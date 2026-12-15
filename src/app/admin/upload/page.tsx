import type { Metadata } from "next";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ManualUploadForm } from "@/components/upload/manual-upload-form";
import { GDriveImportPreview } from "@/components/upload/gdrive-import-preview";

export const metadata: Metadata = {
  title: "Nova Edição",
};

export default function AdminUploadPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h2 className="text-xl font-semibold tracking-tight text-foreground">
          Nova Edição
        </h2>
        <p className="text-xs text-muted-foreground">
          Envie um PDF para testar a publicação imediata ou visualize a prévia do
          Google Drive.
        </p>
      </div>

      <Tabs defaultValue="manual" className="w-full">
        <TabsList>
          <TabsTrigger value="manual">Enviar PDF</TabsTrigger>
          <TabsTrigger value="gdrive">Google Drive</TabsTrigger>
        </TabsList>

        <TabsContent value="manual">
          <ManualUploadForm />
        </TabsContent>

        <TabsContent value="gdrive">
          <div className="rounded-xl border border-border bg-white p-6">
            <GDriveImportPreview />
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
