import { createFileRoute } from "@tanstack/react-router";
import { meta } from "@/lib/hooks";
import { PageHeader } from "@/components/AppShell";
export const Route = createFileRoute("/scan")({
  head: () => meta("Scan", "Scan — JARD audit system."),
  component: () => <><PageHeader title="Scan" /><p className="text-muted-foreground">قيد التطوير</p></>,
});
