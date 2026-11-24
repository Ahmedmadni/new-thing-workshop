import { createFileRoute, Link } from '@tanstack/react-router';
import { ScanLine, ArrowUpLeft, Scale, ClipboardList, Package, Upload, MapPin } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { fieldDb } from '@/lib/field/db';
import { fieldMetrics } from '@/lib/field/services';
import { useCompany, meta } from '@/lib/hooks';
import { usePrefs } from '@/lib/prefs';
import { PageHeader } from '@/components/AppShell';
export const Route = createFileRoute('/')({ head: () => meta('مساحات العمل', 'JARD — الجرد الميداني المستقل والمطابقة المحاسبية المحلية.'), component: Home });
function Home() {
  const { lang } = usePrefs(); const l = (ar: string, en: string) => lang === 'ar' ? ar : en; const { company } = useCompany();
  const sessions = useLiveQuery(() => company ? fieldDb.sessions.where('companyId').equals(company.id).toArray() : [], [company?.id]) ?? [];
  const counts = useLiveQuery(() => fieldDb.counts.where('sessionId').anyOf(sessions.map(s => s.id)).toArray(), [sessions.map(s => s.id).join(',')]) ?? [];
  const metrics = fieldMetrics(sessions, counts);
  return <><PageHeader title={l('JARD · جرد', 'JARD')} /><p className="mb-8 text-muted-foreground">{company?.nameAr ?? l('لم تُحدد شركة', 'No company selected')}</p>
    <div className="grid gap-8 md:grid-cols-2">
      <section className="border-t-2 border-foreground py-6"><ScanLine className="mb-5 size-8" /><h2 className="mb-6 text-xl font-semibold">{l('الجرد الميداني', 'Field inventory')}</h2>
        <Link to="/sessions/new" className="btn btn-primary mb-5 w-full">{l('بدء عملية جرد', 'Start field inventory')}<ArrowUpLeft className="size-4" /></Link>
        <div className="grid gap-1">{[{ to: '/sessions', label: l('جلسات الجرد', 'Field sessions'), icon: ClipboardList }, { to: '/items', label: l('الدليل التعريفي', 'Field catalog'), icon: Package }, { to: '/import', label: l('استيراد الدليل', 'Import catalog'), icon: Upload }, { to: '/scan', label: l('المسح وتسجيل العد', 'Scan and count'), icon: ScanLine }, { to: '/companies', label: l('الشركات والمواقع', 'Companies & locations'), icon: MapPin }].map(n => <Link key={n.to} to={n.to} className="flex items-center gap-3 border-b py-3 text-sm hover:bg-muted"><n.icon className="size-4" />{n.label}</Link>)}</div>
      </section>
      <section className="border-t-2 border-foreground py-6"><Scale className="mb-5 size-8" /><h2 className="mb-6 text-xl font-semibold">{l('المطابقة المحاسبية', 'Accounting reconciliation')}</h2>
        <Link to="/accounting" className="btn btn-primary mb-5 w-full">{l('فتح مساحة المطابقة', 'Open reconciliation')}<ArrowUpLeft className="size-4" /></Link>
        <ul className="divide-y text-sm">{[l('استيراد نتائج الفرق الميدانية', 'Import field team results'), l('استيراد الأرصدة المحاسبية', 'Import accounting balances'), l('مراجعة المطابقات والفروقات', 'Review matches and discrepancies'), l('التقارير وأرشيف المطابقة', 'Reports and reconciliation archive')].map(v => <li className="py-3" key={v}>{v}</li>)}</ul>
      </section>
    </div>
    <h2 className="mb-3 mt-8 font-medium">{l('النشاط الميداني', 'Field activity')}</h2><div className="grid grid-cols-2 gap-4 border-y py-5 lg:grid-cols-6">{[[l('جلسات مفتوحة', 'Open sessions'), metrics.open], [l('سجلات مجردة', 'Counted records'), metrics.counted], [l('عمليات المسح', 'Scans'), metrics.scans], [l('مواقع العمل', 'Locations'), metrics.locations], [l('سجلات مكتشفة', 'Discovered'), metrics.discovered], [l('للمراجعة', 'Needs review'), metrics.review]].map(([label, value]) => <div key={label}><div className="label-xs">{label}</div><div className="num mt-2 text-2xl">{value}</div></div>)}</div>
  </>;
}
