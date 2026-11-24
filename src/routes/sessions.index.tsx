import { createFileRoute, Link } from '@tanstack/react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { Plus } from 'lucide-react';
import { fieldDb } from '@/lib/field/db';
import { fieldStatuses } from '@/lib/field/model';
import { useCompany, meta } from '@/lib/hooks';
import { usePrefs } from '@/lib/prefs';
import { PageHeader } from '@/components/AppShell';
export const Route = createFileRoute('/sessions/')({ head: () => meta('جلسات الجرد الميداني', 'إدارة جلسات الجرد الميداني والمواقع وتسليم النتائج.'), component: Sessions });
function Sessions() {
  const { company } = useCompany(); const { lang } = usePrefs();
  const sessions = useLiveQuery(async () => company ? (await fieldDb.sessions.where('companyId').equals(company.id).sortBy('createdAt')).reverse() : [], [company?.id]) ?? [];
  return <><PageHeader title={lang === 'ar' ? 'جلسات الجرد الميداني' : 'Field sessions'} actions={<Link to="/sessions/new" className="btn btn-primary"><Plus className="size-4" />{lang === 'ar' ? 'جلسة جديدة' : 'New session'}</Link>} /><div className="divide-y border-y">{sessions.map(s => <Link key={s.id} to="/sessions/$id" params={{ id: s.id }} className="flex flex-wrap items-center justify-between gap-3 py-4 hover:bg-muted"><div><div className="font-medium">{s.name}</div><div className="label-xs num">{s.date} · v{s.revision}</div></div><span className="text-sm">{fieldStatuses[s.status][lang === 'ar' ? 0 : 1]}</span></Link>)}{!sessions.length && <p className="p-8 text-muted-foreground">{lang === 'ar' ? 'لا توجد جلسات جرد' : 'No field sessions'}</p>}</div></>;
}
