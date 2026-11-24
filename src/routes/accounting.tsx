import { createFileRoute } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { LockKeyhole, Unlock, Plus } from 'lucide-react';
import { meta, useCompany } from '@/lib/hooks';
import { AccountingWorkspace } from '@/components/AccountingWorkspace';
import { usePrefs } from '@/lib/prefs';
import { lockVault, unlockVault, saveVault } from '@/lib/accounting/vault';
import type { VaultData, AccountingSession } from '@/lib/accounting/model';
import { PageHeader } from '@/components/AppShell';
import { Button } from '@/components/ui/button';
import { VaultBackupPanel } from '@/components/VaultBackupPanel';
export const Route = createFileRoute('/accounting')({
  head: () => meta('المطابقة المحاسبية', 'مساحة المطابقة المحاسبية وخزنة البيانات المحلية المشفرة في JARD.'),
  component: Accounting,
});
function Accounting() {
  const { lang } = usePrefs();
  const l = (ar: string, en: string) => lang === 'ar' ? ar : en;
  const [data, setData] = useState<VaultData | null>(null);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const { company } = useCompany();
  const [sid, setSid] = useState(''); const [creating, setCreating] = useState(false);
  const [name, setName] = useState(''); const [scope, setScope] = useState(''); const [cutoff, setCutoff] = useState(new Date().toISOString().slice(0, 10));
  const current = data?.sessions.find(s => s.id === sid);
  const persist = async (next: VaultData) => { await saveVault(next); setData(next); };
  const saveSession = async (next: AccountingSession) => { if (!data) return; await persist({ sessions: data.sessions.map(s => s.id === next.id ? next : s) }); };
  const create = async () => { if (!data || !company || !name.trim()) return; setBusy(true); try { const session: AccountingSession = { id: crypto.randomUUID(), companyId: company.id, companyName: company.nameAr, name: name.trim(), cutoff, scope, createdAt: Date.now(), status: 'review', fields: [], snapshots: [], matches: [], reviews: [], movementsReviewed: false }; await persist({ sessions: [...data.sessions, session] }); setSid(session.id); setCreating(false); setName(''); } catch (e) { setError(String(e)); } finally { setBusy(false); } };
  useEffect(() => () => lockVault(), []);
  const open = async () => {
    setBusy(true); setError('');
    try { setData(await unlockVault(password)); setPassword(''); }
    catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  };
  return <>
    <PageHeader title={l('المطابقة المحاسبية', 'Accounting reconciliation')} actions={data ? <Button variant="outline" onClick={() => { lockVault(); setData(null); }}><LockKeyhole />{l('قفل', 'Lock')}</Button> : null} />
    <VaultBackupPanel unlocked={!!data} onRestored={()=>{lockVault();setData(null);setSid('');setPassword('');}}/>
    {!data ? <form className="grid max-w-md gap-4 border-y py-6" onSubmit={e => { e.preventDefault(); void open(); }}>
      <LockKeyhole className="size-8" />
      <label className="grid gap-2"><span className="text-sm">{l('كلمة مرور الخزنة المحلية', 'Local vault password')}</span><input className="field" type="password" minLength={8} required autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} /></label>
      <p className="text-xs text-muted-foreground">{l('في أول استخدام، اختر كلمة مرور جديدة واحفظها؛ لا تتوفر استعادة كلمة المرور.', 'On first use choose and retain a new password; password recovery is unavailable.')}</p>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button type="submit" disabled={busy}><Unlock />{l('فتح الخزنة', 'Unlock vault')}</Button>
    </form> : <>
      <div className="mb-5 flex flex-wrap gap-2"><select aria-label={l('عملية المطابقة', 'Reconciliation session')} className="field max-w-sm" value={sid} onChange={e => { setSid(e.target.value); setCreating(false); }}><option value="">{l('اختر عملية مطابقة', 'Select reconciliation')}</option>{data.sessions.map(s => <option key={s.id} value={s.id}>{s.companyName} · {s.name} · {s.status}</option>)}</select><Button variant="outline" onClick={() => setCreating(!creating)}><Plus />{l('مطابقة جديدة', 'New reconciliation')}</Button></div>
      {creating && <form className="mb-6 grid max-w-xl gap-4 border-y py-5" onSubmit={e => { e.preventDefault(); void create(); }}><p className="label-xs">{company?.nameAr ?? l('أضف شركة أولًا', 'Add a company first')}</p><label className="grid gap-1"><span className="label-xs">{l('اسم المطابقة', 'Reconciliation name')}</span><input className="field" required value={name} onChange={e => setName(e.target.value)} /></label><label className="grid gap-1"><span className="label-xs">{l('تاريخ قطع العمليات', 'Cutoff date')}</span><input className="field" type="date" required value={cutoff} onChange={e => setCutoff(e.target.value)} /></label><label className="grid gap-1"><span className="label-xs">{l('نطاق المطابقة', 'Reconciliation scope')}</span><input className="field" value={scope} onChange={e => setScope(e.target.value)} /></label><Button type="submit" disabled={busy || !company}>{l('إنشاء المطابقة', 'Create reconciliation')}</Button></form>}
      {error && <p role="alert" className="mb-4 text-destructive">{error}</p>}
      {current && !creating ? <AccountingWorkspace key={current.id} session={current} onSave={saveSession} /> : !creating && <div className="divide-y border-y">{data.sessions.map(s => <Button key={s.id} variant="ghost" className="h-auto w-full justify-between py-4 text-start" onClick={() => setSid(s.id)}><span className="min-w-0 whitespace-normal">{s.name}<span className="block label-xs">{s.companyName}</span></span><span className="label-xs num">{s.cutoff} · {s.status}</span></Button>)}{!data.sessions.length && <p className="py-6 text-muted-foreground">{l('لا توجد عمليات مطابقة', 'No reconciliations')}</p>}</div>}
    </>}

  </>;
}
