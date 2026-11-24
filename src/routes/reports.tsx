import { createFileRoute, Link } from '@tanstack/react-router';
import { Scale } from 'lucide-react';
import { meta } from '@/lib/hooks';
import { usePrefs } from '@/lib/prefs';
import { PageHeader } from '@/components/AppShell';
export const Route = createFileRoute('/reports')({ head: () => meta('مركز التقارير', 'تقارير الجرد الميداني والمطابقة المحاسبية في مساحتين مستقلتين.'), component: Reports });
function Reports() {
  const { lang } = usePrefs();
  return <><PageHeader title={lang === 'ar' ? 'مركز التقارير' : 'Reports'} /><div className="grid gap-6 border-y py-6 sm:grid-cols-2"><Link className="btn" to="/sessions">{lang === 'ar' ? 'نتائج الجرد والتصدير الميداني' : 'Field results & export'}</Link><Link className="btn btn-primary" to="/accounting"><Scale className="size-4" />{lang === 'ar' ? 'تقارير المطابقة المحاسبية' : 'Accounting reconciliation reports'}</Link></div></>;
}
