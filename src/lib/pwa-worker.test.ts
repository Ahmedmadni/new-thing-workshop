// @vitest-environment node
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {describe,it,expect,vi} from 'vitest';
const origin='https://jard.test',root=origin+'/';
function setup(fail=false){
 const handlers:Record<string,(e:any)=>void>={},store=new Map<string,Response>();
 const cache={put:async(k:string,v:Response)=>{store.set(k,v)},match:async(k:string)=>store.get(k),keys:async()=>[...store.keys()].map(url=>({url}))};
 const caches={open:async()=>cache,keys:async()=>['unrelated','jard-app-v1-old','jard-app-v1-test'],delete:vi.fn(async()=>true)};
 const fetch=vi.fn(async(url:string|Request)=>{if(fail)throw Error('offline');if(url===root)return new Response('<script src="/assets/app.js"></script>',{headers:{'content-type':'text/html'}});return new Response('export {}',{headers:{'content-type':'application/javascript'}})});
 const self={location:{origin},clients:{claim:async()=>{}},addEventListener:(n:string,fn:(e:any)=>void)=>{handlers[n]=fn;}};
 runInNewContext('const JARD_VERSION="test";const JARD_ASSETS=["/assets/app.js"];\n'+readFileSync(new URL('../../scripts/jard-worker.js',import.meta.url),'utf8'),{self,caches,fetch,URL,Response,Set,Error,Promise});
 const event=(n:string,fields:Record<string,unknown>={})=>{let work:Promise<unknown>|undefined;handlers[n]!({...fields,waitUntil:(p:Promise<unknown>)=>work=p,respondWith:(p:Promise<unknown>)=>work=p});return work;};
 return {store,caches,fetch,event};
}
describe('PWA cache policy',()=>{
 it('prepares only anonymous shell and declared assets',async()=>{const s=setup();await s.event('install');expect([...s.store.keys()]).toEqual([origin+'/assets/app.js',root]);expect(s.fetch.mock.calls).toHaveLength(2);});
 it('deletes failed cache and refuses incomplete installation',async()=>{const s=setup(true);await expect(s.event('install')).rejects.toThrow();expect(s.caches.delete).toHaveBeenCalledWith('jard-app-v1-test');});
 it('falls back to root and never intercepts API, post or external resources',async()=>{const s=setup(true);s.store.set(root,new Response('shell'));const nav=(url:string)=>({request:{url,method:'GET',mode:'navigate'}});expect(await (await s.event('fetch',nav(root)) as Response).text()).toBe('shell');expect((await s.event('fetch',nav(origin+'/sessions/abc')) as Response).headers.get('location')).toBe(root);for(const [url,method] of [[origin+'/api/data','GET'],[origin+'/assets/app.js','POST'],['https://other.test/assets/app.js','GET']])expect(s.event('fetch',{request:{url,method,mode:'cors'}})).toBeUndefined();});
 it('cleans up only older app caches',async()=>{const s=setup();await s.event('activate');expect(s.caches.delete.mock.calls).toEqual([['jard-app-v1-old']]);});
});
