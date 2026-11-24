import { createFileRoute } from "@tanstack/react-router";
import { meta } from "@/lib/hooks";
import { PageHeader } from "@/components/AppShell";
export const Route = createFileRoute("/sessions/$id")({
  head: () => meta("Audit workspace", "Audit workspace — JARD audit system."),
  component: () => <><PageHeader title="Audit workspace" /><p className="text-muted-foreground">قيد التطوير</p></>,
});
