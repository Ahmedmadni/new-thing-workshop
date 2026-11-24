import { useEffect, useState, type ReactNode } from 'react';
import { migrateLegacy } from '@/lib/migration';
import { Button } from './ui/button';
export function LocalReady({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false); const [error, setError] = useState('');
  useEffect(() => { let alive = true; migrateLegacy().then(() => { if (alive) setReady(true); }).catch(e => { if (alive) setError(String(e)); }); return () => { alive = false; }; }, []);
  if (error) return <div className="p-8"><p role="alert">تعذر تجهيز البيانات المحلية؛ البيانات السابقة محفوظة. {error}</p><Button onClick={() => window.location.reload()}>إعادة المحاولة</Button></div>;
  if (!ready) return <div role="status" className="p-8 text-muted-foreground">JARD · …</div>;
  return children;
}
