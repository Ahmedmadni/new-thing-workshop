import {Link,useLocation} from '@tanstack/react-router';
import {Home,ClipboardList,Package,ScanLine,Building2,Upload,BarChart3,Settings,PanelLeftClose,PanelLeftOpen,Scale,Menu,X,ChevronDown} from 'lucide-react';
import {useEffect,useState,type ReactNode} from 'react';
import {Logo} from './Logo';
import {usePrefs} from '@/lib/prefs';
import {useCompany} from '@/lib/hooks';
import {activePath} from '@/lib/workspace-view';
import {Button} from './ui/button';
import type {Key} from '@/lib/i18n';
const groups:{ar:string;en:string;items:{to:string;k:Key|null;icon:typeof Home}[]}[]=[
 {ar:'الجرد الميداني',en:'Field inventory',items:[{to:'/',k:'home',icon:Home},{to:'/sessions',k:'sessions',icon:ClipboardList},{to:'/items',k:'items',icon:Package},{to:'/scan',k:'scan',icon:ScanLine}]},
 {ar:'الإدارة والتقارير',en:'Management & reports',items:[{to:'/companies',k:'companies',icon:Building2},{to:'/import',k:'import',icon:Upload},{to:'/reports',k:'reports',icon:BarChart3},{to:'/accounting',k:null,icon:Scale}]},
 {ar:'النظام',en:'System',items:[{to:'/settings',k:'settings',icon:Settings}]}
];
export function AppShell({children}:{children:ReactNode}){
 const {t,lang}=usePrefs();const {company}=useCompany();const l=(ar:string,en:string)=>lang==='ar'?ar:en;
 const [collapsed,setCollapsed]=useState(false),[ready,setReady]=useState(false),[menu,setMenu]=useState(false);
 const path=useLocation({select:v=>v.pathname});const active=(to:string)=>activePath(path,to);
 useEffect(()=>{try{setCollapsed(localStorage.getItem('jard.sidebar.compact')==='true');}catch{}setReady(true);},[]);
 useEffect(()=>{if(ready)try{localStorage.setItem('jard.sidebar.compact',String(collapsed));}catch{}},[collapsed,ready]);
 useEffect(()=>{setMenu(false);},[path]);
 const label=(k:Key|null)=>k?t(k):l('المطابقة المحاسبية','Accounting reconciliation');
 const companyName=company?.nameAr||l('لم تحدد شركة','No company selected');
 return <div className="jard-shell flex min-h-dvh">
  <aside className={'jard-sidebar sticky top-0 hidden h-dvh shrink-0 flex-col border-e bg-muted/40 p-3 md:flex '+(collapsed?'w-[72px]':'w-56')}>
   <Link to="/" aria-label={t('home')} className="mb-4 flex items-center gap-2 px-2 py-2"><Logo size={32}/>{!collapsed&&<div className="leading-tight"><div className="font-semibold">JARD</div><div className="label-xs">جرد</div></div>}</Link>
   <Link to="/companies" title={companyName} className="mb-4 flex min-w-0 items-center gap-2 rounded-md border bg-background px-2 py-3"><Building2 className="size-5 shrink-0"/>{!collapsed&&<div className="min-w-0 flex-1"><p className="label-xs">{t('currentCompany')}</p><p className="truncate text-sm font-medium">{companyName}</p></div>}{!collapsed&&<ChevronDown className="size-4 shrink-0"/>}</Link>
   <nav aria-label={l('التنقل الرئيسي','Main navigation')} className="min-h-0 flex-1 overflow-y-auto">
    {groups.map(g=><div key={g.en} className="mb-4 grid gap-1">{!collapsed&&<div className="label-xs px-3 py-1">{l(g.ar,g.en)}</div>}{g.items.map(n=><Link key={n.to} to={n.to} title={label(n.k)} aria-label={label(n.k)} aria-current={active(n.to)?'page':undefined} className={'flex min-h-10 items-center gap-2 rounded-md px-3 text-sm '+(active(n.to)?'bg-primary text-primary-foreground':'text-muted-foreground hover:bg-secondary hover:text-foreground')}><n.icon className="size-[18px] shrink-0"/>{!collapsed&&<span className="min-w-0">{label(n.k)}</span>}</Link>)}</div>)}
   </nav>
   <Button variant="ghost" aria-label={l('تبديل عرض القائمة','Toggle sidebar')} aria-expanded={!collapsed} onClick={()=>setCollapsed(v=>!v)}>{collapsed?<PanelLeftOpen className="rtl:rotate-180"/>:<PanelLeftClose className="rtl:rotate-180"/>}{!collapsed&&l('طي القائمة','Collapse sidebar')}</Button>
  </aside>
  <main className="min-w-0 flex-1 pb-24 md:pb-0">
   <header className="jard-mobile-header sticky top-0 z-10 flex items-center gap-3 border-b bg-background px-4 py-2 md:hidden"><Link to="/" aria-label={t('home')} className="flex size-11 items-center justify-center rounded-md focus-visible:ring-2 focus-visible:ring-ring"><Logo size={30}/></Link><Link to="/companies" className="flex min-h-11 min-w-0 flex-1 flex-col justify-center"><span className="label-xs block">{t('currentCompany')}</span><span className="block truncate text-sm font-medium">{companyName}</span></Link><Button size="icon" variant="ghost" aria-label={t('settings')} asChild><Link to="/settings"><Settings className="size-5"/></Link></Button></header>
   <div className="jard-content mx-auto p-4 md:p-5 xl:p-8">{children}</div>
  </main>
  {menu&&<div className="fixed inset-x-0 bottom-[calc(64px+env(safe-area-inset-bottom))] z-30 max-h-[65dvh] overflow-y-auto rounded-t-xl border bg-background p-4 shadow-xl md:hidden" role="region" aria-label={l('المزيد من الأدوات','More tools')} onKeyDown={e=>{if(e.key==='Escape')setMenu(false);}}><div className="mb-3 flex items-center justify-between"><h2 className="font-semibold">{l('المزيد','More')}</h2><Button size="icon" variant="ghost" aria-label={l('إغلاق','Close')} onClick={()=>setMenu(false)}><X/></Button></div><div className="grid grid-cols-2 gap-2">{groups.flatMap(g=>g.items).filter(n=>!['/','/sessions','/items','/scan'].includes(n.to)).map(n=><Link key={n.to} to={n.to} onClick={()=>setMenu(false)} className="flex min-h-16 items-center gap-2 rounded-lg border p-3 text-sm"><n.icon className="size-5 shrink-0"/>{label(n.k)}</Link>)}</div></div>}
  <nav aria-label={l('التنقل السفلي','Bottom navigation')} className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t bg-background pb-[env(safe-area-inset-bottom)] md:hidden">
    <MobileItem to="/" icon={Home} label={t('home')} on={active('/')}/><MobileItem to="/sessions" icon={ClipboardList} label={l('الجرد','Audits')} on={active('/sessions')}/>
    <Link to="/scan" aria-label={t('scan')} aria-current={active('/scan')?'page':undefined} className="flex flex-col items-center justify-center gap-1 text-[11px]"><span className="-mt-5 flex size-12 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-md"><ScanLine className="size-6"/></span>{t('scan')}</Link>
    <MobileItem to="/items" icon={Package} label={l('الدليل','Catalog')} on={active('/items')}/>
    <button type="button" aria-expanded={menu} className={'flex h-16 flex-col items-center justify-center gap-1 text-[11px] '+(menu||groups.slice(1).some(g=>g.items.some(n=>active(n.to)))?'text-foreground font-medium':'text-muted-foreground')} onClick={()=>setMenu(v=>!v)}><Menu className="size-5"/>{l('المزيد','More')}</button>
  </nav>
 </div>;
}
function MobileItem({to,icon:Icon,label,on}:{to:string;icon:typeof Home;label:string;on:boolean}){return <Link to={to} aria-current={on?'page':undefined} className={'flex h-16 flex-col items-center justify-center gap-1 text-[11px] '+(on?'text-foreground font-medium':'text-muted-foreground')}><Icon className="size-5"/>{label}</Link>;}
export function PageHeader({title,actions}:{title:string;actions?:ReactNode}){return <div className="mb-5 flex flex-wrap items-start justify-between gap-3"><h1 className="min-w-0 break-words text-xl font-semibold tracking-normal sm:text-2xl">{title}</h1>{actions&&<div className="grid w-full min-w-0 grid-cols-1 gap-2 sm:flex sm:w-auto sm:flex-wrap [&>*]:justify-center">{actions}</div>}</div>;}
export function StatusBadge({ s }: { s: string }) {
  const { t } = usePrefs();
  const cls: Record<string, string> = {
    matched: "text-success", shortage: "text-destructive", surplus: "text-warning", discovered: "text-info",
    pending_recount: "text-warning", not_counted: "text-muted-foreground",
  };
  return <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${cls[s] ?? ""}`}><span className="size-1.5 rounded-full bg-current" />{t(s as Key)}</span>;
}
