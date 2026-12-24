import {createFileRoute,Link,useRouter,type ErrorComponentProps} from '@tanstack/react-router';
import {ScanLine,Scale,ClipboardList,Package,Upload,Building2,Plus,ArrowUpRight,LockKeyhole,FileText} from 'lucide-react';
import {useLiveQuery} from 'dexie-react-hooks';
import {fieldDb} from '@/lib/field/db';
import {fieldStatuses} from '@/lib/field/model';
import {sessionProgress} from '@/lib/workspace-view';
import {useCompany} from '@/lib/hooks';
import {usePrefs} from '@/lib/prefs';
import {PageHeader} from '@/components/AppShell';
export const Route=createFileRoute('/')({head:()=>({
 meta: [
  { title: 'JARD | جرد — إدارة المخزون والأصول الثابتة' },
  { name: 'description', content: 'جرد JARD لإدارة المخزون والأصول الثابتة: جلسات الجرد الميداني، مسح الباركود، والمطابقة المحاسبية المحلية في مساحة مستقلة، مع العمل دون إنترنت.' },
  { property: 'og:title', content: 'JARD | جرد — إدارة المخزون والأصول الثابتة' },
  { property: 'og:description', content: 'جرد JARD لإدارة المخزون والأصول الثابتة: جلسات الجرد الميداني، مسح الباركود، والمطابقة المحاسبية المحلية في مساحة مستقلة، مع العمل دون إنترنت.' },
  { property: 'og:type', content: 'website' },
  { property: 'og:site_name', content: 'JARD | جرد' },
  { property: 'og:url', content: 'https://new-thing-workshop.lovable.app/' },
  { property: 'og:locale', content: 'ar_SA' },
  { name: 'twitter:card', content: 'summary' },
 ],
 links: [{ rel: 'canonical', href: 'https://new-thing-workshop.lovable.app/' }],
}),component:Home,errorComponent:HomeError});
function HomeError({reset}:ErrorComponentProps){
 const router=useRouter();
 return <section role="alert" className="rounded-xl border p-5" dir="rtl">
  <h1 className="font-semibold">تعذّر تحميل لوحة العمل</h1>
  <p className="my-3 text-sm text-muted-foreground">لم نتمكن من عرض البيانات. حاول مرة أخرى.</p>
  <button type="button" className="btn btn-primary" onClick={()=>{router.invalidate();reset();}}>إعادة المحاولة</button>
 </section>;
}
function Home(){
 const {lang}=usePrefs();const l=(ar:string,en:string)=>lang==='ar'?ar:en;const {company,loading}=useCompany();
 const sessions=useLiveQuery(()=>company?fieldDb.sessions.where('companyId').equals(company.id).toArray():[],[company?.id])??[];
 const catalog=useLiveQuery(()=>company?fieldDb.catalog.where('companyId').equals(company.id).count():0,[company?.id])??0;
 const locations=useLiveQuery(()=>company?fieldDb.locations.where('companyId').equals(company.id).count():0,[company?.id])??0;
 const open=sessions.filter(s=>['draft','active','paused'].includes(s.status));const awaiting=sessions.filter(s=>s.status==='completed');
 const recent=[...sessions].sort((a,b)=>b.createdAt-a.createdAt).slice(0,5);
 const counts=useLiveQuery(()=>recent.length?fieldDb.counts.where('sessionId').anyOf(recent.map(s=>s.id)).toArray():[],[recent.map(s=>s.id).join('|')])??[];
 return <><PageHeader title={l('لوحة العمل','Workspace overview')} actions={company?<Link to="/sessions/new" className="btn btn-primary"><Plus className="size-4"/>{l('جرد جديد','New audit')}</Link>:null}/>
 {loading&&<p role="status" className="mb-5 text-sm text-muted-foreground">{l('جارٍ تحميل لوحة العمل…','Loading workspace…')}</p>}
 {!company&&<p className="mb-5 text-sm text-muted-foreground">{l('إدارة الجرد الميداني والمطابقة المحاسبية','Field inventory and accounting reconciliation')}</p>}
 {!loading&&!company&&<section aria-labelledby="home-get-started-heading" className="mb-5 rounded-xl border p-5"><Building2 className="mb-3 size-7"/><h2 id="home-get-started-heading" className="font-semibold">{l('أضف شركة للبدء','Add a company to get started')}</h2><p className="my-3 text-sm text-muted-foreground">{l('أنشئ الشركة ومواقعها، ثم استورد الدليل التعريفي أو ابدأ جردًا فارغًا.','Create a company and locations, then import a catalog or start an empty audit.')}</p><Link to="/companies" className="btn btn-primary">{l('إضافة شركة','Add company')}</Link></section>}
 {company&&<div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">{[[l('جلسات مفتوحة','Open audits'),open.length],[l('بانتظار التسليم','Awaiting delivery'),awaiting.length],[l('سجلات الدليل','Catalog records'),catalog],[l('المواقع','Locations'),locations]].map(([k,v])=><div key={k} className="rounded-xl border bg-card p-4"><p className="text-xs text-muted-foreground">{k}</p><p className="num mt-2 text-2xl font-semibold">{v}</p></div>)}</div>}
 {company&&<section aria-labelledby="recent-audits-heading" className="mb-6"><div className="mb-3 flex items-center justify-between"><h2 id="recent-audits-heading" className="font-semibold">{l('آخر عمليات الجرد','Recent audits')}</h2><Link to="/sessions" className="text-sm underline">{l('عرض الكل','View all')}</Link></div><div className="divide-y rounded-xl border">{recent.map(s=>{const p=sessionProgress(s,counts);return <Link key={s.id} to="/sessions/$id" params={{id:s.id}} className="block p-4 hover:bg-muted/50"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><h3 className="break-words text-sm font-medium"><bdi>{s.name}</bdi></h3><p className="label-xs num">{s.date} · v{s.revision} · {fieldStatuses[s.status][lang==='ar'?0:1]}</p></div><ArrowUpRight className="size-4 shrink-0 rtl:-scale-x-100"/></div><div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs"><span>{l('سجلات العد الفعالة','Effective count records')}: <b className="num">{p.records}</b> · {l('للمراجعة','Needs review')}: {p.review}</span><span className="num">{p.coverage===null?l('لا يوجد دليل','No catalog'):l('تغطية الدليل','Catalog coverage')+': '+p.covered+'/'+p.total+' · '+p.coverage+'%'}</span></div>{p.coverage!==null&&<div role="progressbar" aria-label={l('تغطية الدليل','Catalog coverage')} aria-valuenow={p.coverage} className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full bg-foreground" style={{width:p.coverage+'%'}}/></div>}</Link>;})}{!recent.length&&<div className="p-5 text-center"><p className="mb-3 text-sm text-muted-foreground">{l('لا توجد عمليات جرد بعد','No audits yet')}</p><Link to="/sessions/new" className="btn btn-primary"><Plus className="size-4"/>{l('ابدأ أول جلسة','Start first session')}</Link></div>}</div><p className="mt-2 text-xs text-muted-foreground">{l('التغطية تقيس سجلات الدليل التي تم عدها، لا الكميات الدفترية. كل إصدار يظهر مستقلًا.','Coverage measures catalog identities counted, not book quantities. Each revision is listed separately.')}</p></section>}
 <div className="grid gap-4 lg:grid-cols-2"><section aria-labelledby="field-inventory-heading" className="rounded-xl border bg-card p-5"><div className="mb-4 flex items-center gap-3"><div className="rounded-lg bg-muted p-3"><ScanLine className="size-6"/></div><div><h2 id="field-inventory-heading" className="font-semibold">{l('الجرد الميداني','Field inventory')}</h2><p className="text-xs text-muted-foreground">{l('الدليل والعد والأدلة دون أرصدة دفترية','Catalog, counting and evidence — no book balances')}</p></div></div><Link to={company?'/scan':'/companies'} className="btn btn-primary w-full"><ScanLine className="size-4"/>{l('المسح وتسجيل العد','Scan & count')}</Link><div className="mt-3 grid grid-cols-2 gap-2">{[{to:'/sessions',label:l('عمليات الجرد','Audits'),icon:ClipboardList},{to:'/items',label:l('الدليل التعريفي','Catalog'),icon:Package},{to:'/import',label:l('استيراد الدليل','Import catalog'),icon:Upload},{to:'/companies',label:l('الشركات والمواقع','Companies & locations'),icon:Building2}].map(n=><Link to={n.to} key={n.to} className="flex min-h-12 items-center gap-2 rounded-md border p-2 text-sm"><n.icon className="size-4 shrink-0"/>{n.label}</Link>)}</div></section>
 <section aria-labelledby="accounting-reconciliation-heading" className="rounded-xl border bg-card p-5"><div className="mb-4 flex items-center gap-3"><div className="rounded-lg bg-muted p-3"><Scale className="size-6"/></div><div><h2 id="accounting-reconciliation-heading" className="font-semibold">{l('المطابقة المحاسبية','Accounting reconciliation')}</h2><p className="text-xs text-muted-foreground">{l('الأرصدة والفروقات داخل خزنة مستقلة','Balances and differences in a separate vault')}</p></div></div><Link to="/accounting" className="btn btn-primary w-full"><LockKeyhole className="size-4"/>{l('فتح مساحة المطابقة','Open reconciliation')}</Link><Link to="/reports" className="mt-3 flex min-h-12 items-center gap-2 rounded-md border p-3 text-sm"><FileText className="size-4"/>{l('مركز التقارير','Reports center')}</Link><p className="mt-3 text-xs text-muted-foreground">{l('البيانات المالية لا تظهر في لوحة الجرد الميداني.','Financial data is not shown on the field dashboard.')}</p></section></div>
 </>;
}
