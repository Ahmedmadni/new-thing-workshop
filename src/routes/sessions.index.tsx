import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { Plus, Upload } from 'lucide-react';
import { useState } from 'react';
import { parseTeamAssignment,importTeamAssignment } from '@/lib/field/team';
import { readBackupFile } from '@/lib/backup-envelope';
import { fieldDb } from '@/lib/field/db';
import { fieldStatuses } from '@/lib/field/model';
import { useCompany, meta } from '@/lib/hooks';
import { usePrefs } from '@/lib/prefs';
import { PageHeader } from '@/components/AppShell';
export const Route = createFileRoute('/sessions/')({ head: () => meta('جلسات الجرد الميداني', 'إدارة جلسات الجرد الميداني والمواقع وتسليم النتائج.'), component: Sessions });
function Sessions() {
  const { company } = useCompany(); const { lang,set } = usePrefs();const nav=useNavigate();const [busy,setBusy]=useState(false);const [error,setError]=useState('');const l=(ar:string,en:string)=>lang==='ar'?ar:en;
  const receive=async(f:File)=>{setBusy(true);setError('');try{const b=await parseTeamAssignment(await readBackupFile(f));const s=b.sessions[0]!;if(!window.confirm(l('استيراد تكليف الفريق: ','Import team assignment: ')+s.name+' / '+s.owner))return;const id=await importTeamAssignment(b);set({companyId:s.companyId});await nav({to:'/sessions/$id',params:{id}});}catch(e){setError(String(e));}finally{setBusy(false);}};
  const sessions = useLiveQuery(async () => company ? (await fieldDb.sessions.where('companyId').equals(company.id).sortBy('createdAt')).reverse() : [], [company?.id]) ?? [];
  return <><PageHeader title={lang === 'ar' ? 'جلسات الجرد الميداني' : 'Field sessions'} actions={<><label className="btn cursor-pointer"><Upload className="size-4"/>{l('استلام تكليف','Receive assignment')}<input type="file" className="sr-only" accept=".jardteam" disabled={busy} onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)void receive(f);}}/></label><Link to="/sessions/new" className="btn btn-primary"><Plus className="size-4" />{lang === 'ar' ? 'جلسة جديدة' : 'New session'}</Link></>} />{error&&<p role="alert" className="text-destructive">{error}</p>}<div className="divide-y border-y">{sessions.map(s => <Link key={s.id} to="/sessions/$id" params={{ id: s.id }} className="flex flex-wrap items-center justify-between gap-3 py-4 hover:bg-muted"><div><div className="font-medium">{s.name}</div><div className="label-xs num">{s.date} · v{s.revision} · {s.owner||'—'} · {s.locationIds.length||l('نطاق مفتوح','Open scope')}</div></div><span className="text-sm">{fieldStatuses[s.status][lang === 'ar' ? 0 : 1]}</span></Link>)}{!sessions.length && <p className="p-8 text-muted-foreground">{lang === 'ar' ? 'لا توجد جلسات جرد' : 'No field sessions'}</p>}</div></>;
}
