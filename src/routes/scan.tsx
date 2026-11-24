import { createFileRoute, Link } from '@tanstack/react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { fieldDb } from '@/lib/field/db';
import { meta, useCompany } from '@/lib/hooks';
import { usePrefs } from '@/lib/prefs';
import { PageHeader } from '@/components/AppShell';
import { FieldScanner } from '@/components/FieldScanner';
export const Route = createFileRoute('/scan')({ validateSearch: (s: Record<string, unknown>): { s?: string } => typeof s['s'] === 'string' ? { s: s['s'] } : {}, head: () => meta('المسح الميداني', 'مسح الباركود والبحث والتسجيل الميداني دون بيانات مالية.'), component: Scan });
function Scan() {
  const { company } = useCompany(); const { lang } = usePrefs(); const search = Route.useSearch(); const [sid, setSid] = useState(search.s ?? '');
  const sessions = useLiveQuery(() => company ? fieldDb.sessions.where('companyId').equals(company.id).filter(s => ['active', 'draft'].includes(s.status)).toArray() : [], [company?.id]) ?? [];
  const session = sessions.find(s => s.id === sid) ?? sessions[0];
  return <><PageHeader title={lang === 'ar' ? 'المسح والتسجيل الميداني' : 'Field scan & count'} />{!session ? <Link to="/sessions/new" className="btn btn-primary">{lang === 'ar' ? 'بدء جلسة جرد' : 'Start field session'}</Link> : <div className="max-w-xl"><select aria-label="Session" className="field mb-4" value={session.id} onChange={e => setSid(e.target.value)}>{sessions.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select><FieldScanner key={session.id} session={session} /></div>}</>;
}
