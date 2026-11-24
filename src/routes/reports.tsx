import { createFileRoute } from "@tanstack/react-router";
import { meta } from "@/lib/hooks";
import { PageHeader } from "@/components/AppShell";
export const Route = createFileRoute("/reports")({
  head: () => meta("Reports", "Reports — JARD audit system."),
  component: () => <><PageHeader title="Reports" /><p className="text-muted-foreground">قيد التطوير</p></>,
});
