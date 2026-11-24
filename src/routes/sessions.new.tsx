import { createFileRoute } from "@tanstack/react-router";
import { meta } from "@/lib/hooks";
import { PageHeader } from "@/components/AppShell";
export const Route = createFileRoute("/sessions/new")({
  head: () => meta("New audit", "New audit — JARD audit system."),
  component: () => <><PageHeader title="New audit" /><p className="text-muted-foreground">قيد التطوير</p></>,
});
