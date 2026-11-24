import {isAndroidBuild} from './native-platform';
import {createContext,useContext,useEffect,useState,useRef,type ReactNode} from 'react';
type InstallEvent=Event&{prompt:()=>Promise<void>;userChoice:Promise<{outcome:string}>};
type Status='checking'|'ready'|'unavailable'|'incomplete';
type PwaState={online:boolean;status:Status;version:string;waiting:boolean;installed:boolean;canInstall:boolean;install:()=>Promise<void>;check:()=>Promise<void>};
const Context=createContext<PwaState|null>(null);
export function PwaProvider({children}:{children:ReactNode}){
 const [online,setOnline]=useState(true),[status,setStatus]=useState<Status>('checking'),[version,setVersion]=useState(''),[waiting,setWaiting]=useState(false),[installed,setInstalled]=useState(false),[prompt,setPrompt]=useState<InstallEvent|null>(null);
 const registration=useRef<ServiceWorkerRegistration|null>(null);
 const refresh=async()=>{
  const worker=navigator.serviceWorker?.controller;
  setWaiting(!!registration.current?.waiting);
  if(!worker){setStatus('checking');return;}
  const channel=new MessageChannel();
  const result=await new Promise<{ready:boolean;version?:string}>(resolve=>{
   const timer=setTimeout(()=>{channel.port1.close();resolve({ready:false});},4000);
   channel.port1.onmessage=e=>{clearTimeout(timer);channel.port1.close();resolve(e.data);};
   worker.postMessage({type:'JARD_STATUS'},[channel.port2]);
  });
  setStatus(result.ready?'ready':'incomplete');setVersion(result.version??'');
 };
 useEffect(()=>{
  let alive=true;const cleanups:(()=>void)[]=[];
  const sync=()=>setOnline(isAndroidBuild?false:navigator.onLine);sync();window.addEventListener('online',sync);window.addEventListener('offline',sync);
  const display=matchMedia('(display-mode: standalone)');const standalone=()=>setInstalled(display.matches||!!(navigator as Navigator&{standalone?:boolean}).standalone);standalone();display.addEventListener('change',standalone);
  const offer=(e:Event)=>{e.preventDefault();setPrompt(e as InstallEvent);};const done=()=>{setInstalled(true);setPrompt(null);};
  window.addEventListener('beforeinstallprompt',offer);window.addEventListener('appinstalled',done);
  if(isAndroidBuild){setInstalled(true);setStatus('ready');setVersion('Android');}
  else if(import.meta.env.DEV||!window.isSecureContext||!('serviceWorker'in navigator)||window.top!==window.self){setStatus('unavailable');}
  else{
   const change=()=>{void refresh();};navigator.serviceWorker.addEventListener('controllerchange',change);cleanups.push(()=>navigator.serviceWorker.removeEventListener('controllerchange',change));
   navigator.serviceWorker.register('/jard-sw.js',{scope:'/',updateViaCache:'none'}).then(reg=>{
    if(!alive)return;registration.current=reg;const watch=()=>{const w=reg.installing;if(w){const state=()=>{if(w.state==='redundant'&&!navigator.serviceWorker.controller)setStatus('incomplete');if(w.state==='installed'||w.state==='activated')void refresh();};w.addEventListener('statechange',state);cleanups.push(()=>w.removeEventListener('statechange',state));}void refresh();};
    reg.addEventListener('updatefound',watch);cleanups.push(()=>reg.removeEventListener('updatefound',watch));watch();
   }).catch(()=>{if(alive)setStatus('incomplete');});
  }
  return()=>{alive=false;window.removeEventListener('online',sync);window.removeEventListener('offline',sync);display.removeEventListener('change',standalone);window.removeEventListener('beforeinstallprompt',offer);window.removeEventListener('appinstalled',done);cleanups.forEach(fn=>fn());};
 },[]);
 const install=async()=>{if(!prompt)return;await prompt.prompt();await prompt.userChoice;setPrompt(null);};
 const check=async()=>{if(isAndroidBuild)return;if(registration.current&&navigator.onLine)await registration.current.update();await refresh();};
 return <Context.Provider value={{online,status,version,waiting,installed,canInstall:!!prompt&&!installed,install,check}}>{children}</Context.Provider>;
}
export function usePwa(){const value=useContext(Context);if(!value)throw Error('PWA provider missing');return value;}
