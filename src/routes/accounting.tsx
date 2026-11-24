import { createFileRoute } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { LockKeyhole, Unlock } from 'lucide-react';
import { meta } from '@/lib/hooks';
import { usePrefs } from '@/lib/prefs';
import { lockVault, unlockVault } from '@/lib/accounting/vault';
import type { VaultData } from '@/lib/accounting/model';
import { PageHeader } from '@/components/AppShell';
import { Button } from '@/components/ui/button';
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
  useEffect(() => () => lockVault(), []);
  const open = async () => {
    setBusy(true); setError('');
    try { setData(await unlockVault(password)); setPassword(''); }
    catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  };
  return <>
    <PageHeader title={l('المطابقة المحاسبية', 'Accounting reconciliation')} actions={data ? <Button variant="outline" onClick={() => { lockVault(); setData(null); }}><LockKeyhole />{l('قفل', 'Lock')}</Button> : null} />
    {!data ? <form className="grid max-w-md gap-4 border-y py-6" onSubmit={e => { e.preventDefault(); void open(); }}>
      <LockKeyhole className="size-8" />
      <label className="grid gap-2"><span className="text-sm">{l('كلمة مرور الخزنة المحلية', 'Local vault password')}</span><input className="field" type="password" minLength={8} required autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} /></label>
      <p className="text-xs text-muted-foreground">{l('في أول استخدام، اختر كلمة مرور جديدة واحفظها؛ لا تتوفر استعادة كلمة المرور.', 'On first use choose and retain a new password; password recovery is unavailable.')}</p>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button type="submit" disabled={busy}><Unlock />{l('فتح الخزنة', 'Unlock vault')}</Button>
    </form> : <div className="divide-y border-y">{data.sessions.length ? data.sessions.map(s => <div className="py-4" key={s.id}><h2 className="font-medium">{s.name}</h2><p className="label-xs">{s.cutoff} · {s.status}</p></div>) : <p className="py-6 text-muted-foreground">{l('لا توجد عمليات مطابقة. إعداد شاشات الاستيراد والمراجعة لم يكتمل بعد.', 'No reconciliations. Import and review screens are not yet complete.')}</p>}</div>}
  </>;
}
