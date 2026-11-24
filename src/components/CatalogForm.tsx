import { useState } from 'react';
import { fieldDb } from '@/lib/field/db';
import { internalConflict } from '@/lib/field/barcode';
import { sanitizeCatalog, type CatalogItem, type Kind } from '@/lib/field/model';
import { catalogFields, labels } from '@/lib/field/spreadsheet';
import { usePrefs } from '@/lib/prefs';
import { Button } from './ui/button';
import { VoiceInput } from './VoiceInput';
export function CatalogForm({ companyId, barcode = '', onSaved, onCancel }: { companyId: string; barcode?: string; onSaved: (item: CatalogItem) => void; onCancel: () => void }) {
  const { lang } = usePrefs(); const l = (ar: string, en: string) => lang === 'ar' ? ar : en;
  const [values, setValues] = useState<Record<string, string>>({ barcode }); const [kind, setKind] = useState<Kind>('inventory'); const [err, setErr] = useState('');
  const save = async () => {
    try {
      const item = sanitizeCatalog(values, companyId, kind);
      await fieldDb.transaction('rw',fieldDb.catalog,fieldDb.sessions,fieldDb.counts,async()=>{
      const existing = await fieldDb.catalog.where('companyId').equals(companyId).toArray();
      const history=[...(await fieldDb.sessions.where('companyId').equals(companyId).toArray()).flatMap(s=>s.catalog),...(await fieldDb.counts.toArray()).map(c=>c.item).filter(i=>i.companyId===companyId)];
      if(internalConflict(item,[...existing,...history]))throw new Error(l('تعارض باركود داخلي','Internal barcode conflict'));
      if (existing.some(i => (item.code && i.code === item.code) || (item.assetNumber && i.assetNumber === item.assetNumber))) throw new Error(l('الكود أو رقم الأصل مكرر', 'Duplicate code or asset number'));
      await fieldDb.catalog.add(item); }); onSaved(item);
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
  };
  return <form onSubmit={e => { e.preventDefault(); void save(); }} className="grid gap-3 sm:grid-cols-2">
    <label className="grid gap-1 sm:col-span-2"><span className="label-xs">{l('نوع السجل', 'Record kind')}</span><select className="field" value={kind} onChange={e => setKind(e.target.value === 'asset' ? 'asset' : 'inventory')}><option value="inventory">{l('مخزون', 'Inventory')}</option><option value="asset">{l('أصل فردي', 'Individual asset')}</option></select></label>
    {catalogFields.map(f => <label key={f} className={`grid gap-1 ${f === 'name' ? 'sm:col-span-2' : ''}`}><span className="label-xs">{labels[f]?.[lang === 'ar' ? 0 : 1]}{f === 'name' ? ' *' : ''}</span><input required={f === 'name'} className="field" value={values[f] ?? ''} onChange={e => setValues({ ...values, [f]: e.target.value })} /></label>)}
    <div className="sm:col-span-2"><VoiceInput onApply={value => setValues(v => ({ ...v, name: value }))} /></div>
    {err && <p role="alert" className="text-sm text-destructive sm:col-span-2">{err}</p>}
    <div className="flex gap-2 sm:col-span-2"><Button type="submit">{l('حفظ', 'Save')}</Button><Button type="button" variant="ghost" onClick={onCancel}>{l('إلغاء', 'Cancel')}</Button></div>
  </form>;
}
