import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { fieldDb } from '@/lib/field/db';
import { createFieldSession } from '@/lib/field/services';
import type { CountMode } from '@/lib/field/model';
import { useCompany, meta } from '@/lib/hooks';
import { usePrefs } from '@/lib/prefs';
import { PageHeader } from '@/components/AppShell';
import { Button } from '@/components/ui/button';
export const Route = createFileRoute('/sessions/new')({ head: () => meta('بدء جرد ميداني', 'إنشاء جلسة جرد مستقلة بدليل تعريفي أو دون دليل.'), component: NewSession });
function NewSession() {
  const { company, companies } = useCompany(); const { lang, set } = usePrefs(); const l = (ar: string, en: string) => lang === 'ar' ? ar : en; const nav = useNavigate();
  const [name, setName] = useState(''); const [owner, setOwner] = useState(''); const [committee, setCommittee] = useState(''); const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [type, setType] = useState('inventory'); const [mode, setMode] = useState<CountMode>('quantity'); const [useCatalog, setUseCatalog] = useState(true); const [locations, setLocations] = useState<string[]>([]); const [err, setErr] = useState('');
  const locs = useLiveQuery(() => company ? fieldDb.locations.where('companyId').equals(company.id).toArray() : [], [company?.id]) ?? [];
  if (!company) return <Link to="/companies" className="btn">{l('إضافة شركة', 'Add company')}</Link>;
  const start = async () => { try { const id = await createFieldSession({ companyId: company.id, name: name.trim(), date, owner, committee, type, mode, locationIds: locations, status: 'active' }, useCatalog); await nav({ to: '/sessions/$id', params: { id } }); } catch (e) { setErr(String(e)); } };
  return <><PageHeader title={l('بدء عملية جرد ميداني', 'Start field inventory')} /><form className="grid max-w-3xl gap-5" onSubmit={e => { e.preventDefault(); void start(); }}>
    <div className="grid gap-4 sm:grid-cols-2"><label className="grid gap-1"><span className="label-xs">{l('الشركة', 'Company')}</span><select className="field" value={company.id} onChange={e => { set({ companyId: e.target.value }); setLocations([]); }}>{companies?.map(c => <option key={c.id} value={c.id}>{c.nameAr}</option>)}</select></label><label className="grid gap-1"><span className="label-xs">{l('نوع الجرد', 'Audit type')}</span><select className="field" value={type} onChange={e => setType(e.target.value)}>{[['inventory', l('مخزون', 'Inventory')], ['fixed_assets', l('أصول ثابتة', 'Fixed assets')], ['equipment', l('معدات', 'Equipment')], ['custody', l('عهد', 'Custody')], ['mixed', l('جرد عام', 'General audit')]].map(([v, text]) => <option key={v} value={v}>{text}</option>)}</select></label>
    {[[l('اسم العملية', 'Session name'), name, setName], [l('المسؤول', 'Owner'), owner, setOwner], [l('أعضاء اللجنة', 'Committee'), committee, setCommittee]].map(([label, value, setter]) => typeof label === 'string' && typeof value === 'string' && typeof setter === 'function' ? <label key={label} className="grid gap-1"><span className="label-xs">{label}</span><input required={label === l('اسم العملية', 'Session name')} className="field" value={value} onChange={e => setter(e.target.value)} /></label> : null)}
    <label className="grid gap-1"><span className="label-xs">{l('التاريخ', 'Date')}</span><input required className="field" type="date" value={date} onChange={e => setDate(e.target.value)} /></label></div>
    <fieldset className="border-y py-4"><legend className="label-xs">{l('المواقع — عدم الاختيار يعني نطاقًا مفتوحًا', 'Locations — no selection means open scope')}</legend><div className="flex flex-wrap gap-4">{locs.map(loc => <label key={loc.id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={locations.includes(loc.id)} onChange={e => setLocations(e.target.checked ? [...locations, loc.id] : locations.filter(v => v !== loc.id))} />{loc.name}</label>)}</div></fieldset>
    <label className="grid gap-1"><span className="label-xs">{l('مصدر الدليل', 'Catalog source')}</span><select className="field" value={useCatalog ? 'catalog' : 'empty'} onChange={e => setUseCatalog(e.target.value === 'catalog')}><option value="catalog">{l('الدليل الحالي — نسخة محفوظة للجلسة', 'Current catalog — frozen session copy')}</option><option value="empty">{l('بدء دون دليل', 'Start without catalog')}</option></select></label><Link to="/import" className="text-sm underline">{l('استيراد دليل جديد', 'Import a new catalog')}</Link>
    <label className="grid gap-1"><span className="label-xs">{l('طريقة تسجيل الكميات', 'Count mode')}</span><select className="field" value={mode} onChange={e => setMode(e.target.value as CountMode)}>{[['quantity', l('إدخال الكمية', 'Quantity entry')], ['continuous', l('عد مستمر', 'Continuous count')], ['individual', l('أصل فردي', 'Individual asset')], ['search', l('بحث فقط', 'Search only')]].map(([v, text]) => <option key={v} value={v}>{text}</option>)}</select></label>
    {err && <p role="alert" className="text-destructive">{err}</p>}<Button type="submit">{l('بدء الجرد', 'Start count')}</Button>
  </form></>;
}
