import { createFileRoute } from "@tanstack/react-router";
import { meta } from "@/lib/hooks";
import { PageHeader } from "@/components/AppShell";
export const Route = createFileRoute("/import")({
  head: () => meta("Import", "Import — JARD audit system."),
  component: () => <><PageHeader title="Import" /><p className="text-muted-foreground">قيد التطوير</p></>,
});
