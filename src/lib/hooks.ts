import { useLiveQuery } from "dexie-react-hooks";
import { fieldDb as db } from "./field/db";
import { usePrefs } from "./prefs";

export function useCompany() {
  const { companyId } = usePrefs();
  const companies = useLiveQuery(() => db.companies.orderBy("createdAt").toArray(), []);
  const company = companies?.find((c) => c.id === companyId) ?? companies?.[0];
  return { companies, company, loading: companies === undefined };
}

export const meta = (title: string, description: string) => ({
  meta: [
    { title: `${title} — JARD | جرد` },
    { name: "description", content: description },
    { property: "og:title", content: `${title} — JARD` },
    { property: "og:description", content: description },
    { property: "og:type", content: "website" },
    { property: "og:site_name", content: "JARD | جرد" },
    { name: "twitter:card", content: "summary" },
  ],
});
