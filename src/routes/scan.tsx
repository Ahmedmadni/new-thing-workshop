import {createFileRoute,Link,useNavigate} from '@tanstack/react-router';
import {useLiveQuery} from 'dexie-react-hooks';
import {fieldDb} from '@/lib/field/db';
import {meta,useCompany} from '@/lib/hooks';
import {usePrefs} from '@/lib/prefs';
import {PageHeader} from '@/components/AppShell';
import {FieldScanner} from '@/components/FieldScanner';
import {selectScanSession} from '@/lib/workspace-view';
export const Route=createFileRoute('/scan')({validateSearch:(s:Record<string,unknown>):{s?:string}=>typeof s['s']==='string'?{s:s['s']}:{},head:()=>meta('المسح الميداني','مسح الباركود والبحث والتسجيل الميداني دون بيانات مالية.'),component:Scan});
function Scan(){
 const {company}=useCompany();const {lang}=usePrefs();const l=(ar:string,en:string)=>lang==='ar'?ar:en;const search=Route.useSearch();const nav=useNavigate({from:'/scan'});
 const sessions=useLiveQuery(()=>company?fieldDb.sessions.where('companyId').equals(company.id).filter(s=>['active','draft'].includes(s.status)).toArray():[],[company?.id]);
 const session=selectScanSession(sessions??[],search.s??'');
 return <><PageHeader title={l('المسح والتسجيل الميداني','Field scan & count')}/>{sessions===undefined?<p role="status">{l('جارٍ تجهيز الجلسات…','Loading audits…')}</p>:!sessions.length?<Link to={company?'/sessions/new':'/companies'} className="btn btn-primary">{company?l('بدء جلسة جرد','Start audit'):l('إضافة شركة','Add company')}</Link>:<div className="grid gap-4"><label className="grid max-w-xl gap-1"><span className="label-xs">{l('جلسة الجرد','Audit session')}</span><select className="field" value={session?.id??''} onChange={e=>void nav({search:e.target.value?{s:e.target.value}:{},replace:true})}><option value="">{l('اختر جلسة الجرد','Choose audit session')}</option>{sessions.map(s=><option key={s.id} value={s.id}>{s.name} · {s.owner||'—'} · v{s.revision}</option>)}</select></label>{session?<div className="jard-scan-container"><FieldScanner key={session.id} session={session}/></div>:<p role="status" className="rounded-lg border p-4 text-sm">{l('حدد الجلسة الصحيحة قبل المسح لتجنب تسجيل العد في جلسة أخرى.','Select the correct audit before scanning to avoid counting in another session.')}</p>}</div>}</>;
}
