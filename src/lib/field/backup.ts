import { z } from 'zod';
import Dexie from 'dexie';
import { identifiers,isInternalBarcode } from './barcode';
import { fieldDb } from './db';
import { serializePhoto, validatePhotos, decodePhoto } from './photos';
import {serializeAudio,validateAudio} from './audio';
import { packBackup,unpackBackup } from '../backup-envelope';
const id=z.string().min(1).max(200);
const str=z.string();const time=z.number().finite().nonnegative().max(8.64e15);
const company=z.object({id,nameAr:str.min(1),nameEn:str.optional(),crNumber:str.optional(),taxNumber:str.optional(),address:str.optional(),phone:str.optional(),currency:str,createdAt:time}).strict();
const location=z.object({id,companyId:id,parentId:str.optional(),name:str,type:str}).strict();
const item=z.object({id,companyId:id,kind:z.enum(['inventory','asset']),name:str.min(1),nameEn:str,code:str,assetNumber:str,barcodes:z.array(str),category:str,unit:str,serial:str,model:str,manufacturer:str,notes:str,createdAt:time,custom:z.record(str,str)}).strict();
const session=z.object({id,companyId:id,name:str,date:str,owner:str,committee:str,type:str,mode:z.enum(['quantity','continuous','individual','search']),status:z.enum(['draft','active','paused','completed','delivered','archived']),locationIds:z.array(str),revision:z.number().int().positive(),catalog:z.array(item),createdAt:time,catalogVersion:str}).strict();
const count=z.object({id,sessionId:id,item,qty:z.number().finite(),locationId:str,condition:str,notes:str,fieldDescription:str,custodian:str,unit:str,at:time,by:str,source:z.enum(['manual','scan','image','keyboard','migration']),recountOf:str,discovered:z.boolean(),needsReview:z.boolean()}).strict();
const log=z.object({id,sessionId:id,at:time,action:str,detail:str}).strict();
const exportRow=z.object({id,sessionId:id,at:time,revision:z.number().int().positive()}).strict();
const meta=z.object({id:z.literal('legacy-v1'),value:str}).strict();
const photo=z.object({id,countId:id,mime:z.enum(['image/jpeg','image/png','image/webp']),at:time,data:str}).strict();
const audio=z.object({id,countId:id,mime:z.enum(['audio/webm','audio/ogg','audio/mp4']),at:time,data:str}).strict();
const schema=z.object({companies:z.array(company),locations:z.array(location),catalog:z.array(item),sessions:z.array(session),counts:z.array(count),auditLog:z.array(log),exports:z.array(exportRow),meta:z.array(meta),photos:z.array(photo),audio:z.array(audio).default([])}).strict();
export type FieldBackup=z.infer<typeof schema>;
function unique(rows:{id:string}[]){const ids=new Set(rows.map(r=>r.id));if(ids.size!==rows.length)throw new Error('Duplicate backup ID');return ids;}
export function validateFieldBackup(value:unknown):FieldBackup{
  const b=schema.parse(value);
  const companies=unique(b.companies);unique(b.locations);unique(b.catalog);unique(b.sessions);unique(b.counts);unique(b.auditLog);unique(b.exports);unique(b.meta);unique(b.photos);
  const locs=new Map(b.locations.map(l=>[l.id,l]));const sessions=new Map(b.sessions.map(s=>[s.id,s]));const counts=new Map(b.counts.map(c=>[c.id,c]));
  for(const row of [...b.locations,...b.catalog,...b.sessions])if(!companies.has(row.companyId))throw new Error('Missing company reference');
  for(const l of b.locations){const seen=new Set([l.id]);let p=l.parentId;while(p){const parent=locs.get(p);if(!parent||parent.companyId!==l.companyId||seen.has(p))throw new Error('Invalid location hierarchy');seen.add(p);p=parent.parentId;}}
  for(const s of b.sessions){unique(s.catalog);if(s.catalog.some(i=>i.companyId!==s.companyId))throw new Error('Cross-company catalog');}
  const replaced=new Set<string>();
  for(const c of b.counts){
    const s=sessions.get(c.sessionId);
    if(!s||c.item.companyId!==s.companyId)throw new Error('Invalid count session');
    if((c.qty<0||(c.item.kind==='asset'&&(!Number.isInteger(c.qty)||c.qty>1)))&&!(c.source==='migration'&&c.needsReview))throw new Error('Invalid quantity');
    if(c.recountOf){const prior=counts.get(c.recountOf);if(!prior||prior.id===c.id||prior.sessionId!==c.sessionId||prior.item.id!==c.item.id||prior.at>c.at||replaced.has(prior.id))throw new Error('Invalid recount history');replaced.add(prior.id);}
    const seen=new Set([c.id]);let p=c.recountOf;while(p){if(seen.has(p))throw new Error('Cyclic recount history');seen.add(p);p=counts.get(p)?.recountOf??'';}
  }
  if([...b.auditLog,...b.exports].some(r=>!sessions.has(r.sessionId)))throw new Error('Missing session reference');
  if(b.photos.some(p=>!counts.has(p.countId)))throw new Error('Orphan photo');
  const groups=new Map<string,typeof b.photos>();
  for(const p of b.photos){const key=counts.get(p.countId)!.sessionId;const g=groups.get(key)??[];g.push(p);groups.set(key,g);}
  for(const photos of groups.values())validatePhotos(photos,new Set(photos.map(p=>p.countId)));
  unique(b.audio);const audioGroups=new Map<string,typeof b.audio>();for(const a of b.audio){const c=counts.get(a.countId);if(!c)throw Error('Orphan audio');const g=audioGroups.get(c.sessionId)??[];g.push(a);audioGroups.set(c.sessionId,g);}for(const g of audioGroups.values())validateAudio(g,new Set(g.map(a=>a.countId)));
  return b;
}
export async function captureFieldBackup():Promise<FieldBackup>{
  const snapshot=await fieldDb.transaction('r',fieldDb.tables,async()=>{
    const [companies,locations,catalog,sessions,counts,auditLog,exports,meta,evidence,audio]=await Promise.all([fieldDb.companies.toArray(),fieldDb.locations.toArray(),fieldDb.catalog.toArray(),fieldDb.sessions.toArray(),fieldDb.counts.toArray(),fieldDb.auditLog.toArray(),fieldDb.exports.toArray(),fieldDb.meta.toArray(),fieldDb.evidence.toArray(),fieldDb.audio.toArray()]);
    return {companies,locations,catalog,sessions,counts,auditLog,exports,meta:meta.filter(r=>r.id==='legacy-v1'),evidence,audio};
  });
  const {evidence,audio,...rows}=snapshot;
  return validateFieldBackup({...rows,photos:await Promise.all(evidence.map(serializePhoto)),audio:await Promise.all(audio.map(serializeAudio))});
}
export async function createFieldBackup(){return packBackup('jard-field-backup',await captureFieldBackup());}
export async function parseFieldBackup(text:string){return validateFieldBackup(await unpackBackup(text,'jard-field-backup'));}
export function backupSummary(b:FieldBackup){return {companies:b.companies.length,locations:b.locations.length,catalog:b.catalog.length,sessions:b.sessions.length,counts:b.counts.length,photos:b.photos.length,audio:b.audio.length};}
// Stable comparison is independent of JSON property insertion order.
function canonical(value:unknown):string{
 if(Array.isArray(value))return '['+value.map(canonical).join(',')+']';
 if(value&&typeof value==='object')return '{'+Object.entries(value).filter(([,v])=>v!==undefined).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>JSON.stringify(k)+':'+canonical(v)).join(',')+'}';
 return JSON.stringify(value)??'null';
}
export async function restoreFieldBackup(backup:FieldBackup,mode:'merge'|'replace'='merge'){
  const b=validateFieldBackup(backup);
  const evidence=b.photos.map(p=>({id:p.id,countId:p.countId,at:p.at,blob:new Blob([decodePhoto(p.data).buffer as ArrayBuffer],{type:p.mime})}));
  const recordings=b.audio.map(a=>({id:a.id,countId:a.countId,at:a.at,blob:new Blob([decodePhoto(a.data).buffer as ArrayBuffer],{type:a.mime})}));
  // Compare existing photo bytes inside the transaction using Dexie.waitFor.
  await fieldDb.transaction('rw',fieldDb.tables,async()=>{
    if(mode==='replace')for(const table of fieldDb.tables)await table.clear();
    async function merge<T extends {id:string}>(table:import('dexie').Table<T,string>,rows:T[]){
      for(const row of rows){const current=await table.get(row.id);if(current){if(canonical(current)!==canonical(row))throw new Error('Existing record conflict: '+table.name+' / '+row.id);}else await table.add(row);}
    }
    const aliases=new Map<string,string>();
    const all=[...await fieldDb.catalog.toArray(),...(await fieldDb.sessions.toArray()).flatMap(s=>s.catalog),...(await fieldDb.counts.toArray()).map(c=>c.item),...b.catalog,...b.sessions.flatMap(s=>s.catalog),...b.counts.map(c=>c.item)];
    for(const i of all)for(const value of identifiers(i).filter(isInternalBarcode)){const key=i.companyId+':'+value;const owner=aliases.get(key);if(owner&&owner!==i.id)throw new Error('Internal barcode conflict: '+value);aliases.set(key,i.id);}
    await merge(fieldDb.companies,b.companies);await merge(fieldDb.locations,b.locations);await merge(fieldDb.catalog,b.catalog);
    await merge(fieldDb.sessions,b.sessions);await merge(fieldDb.counts,b.counts);await merge(fieldDb.auditLog,b.auditLog);await merge(fieldDb.exports,b.exports);
    // Migration marker is operational metadata, not a user record; always prevent legacy reimport after restore.
    if(!await fieldDb.meta.get('legacy-v1'))await fieldDb.meta.put(b.meta[0]??{id:'legacy-v1',value:new Date().toISOString()});
    for(const [table,records] of [[fieldDb.evidence,evidence],[fieldDb.audio,recordings]] as const)for(const p of records){const old=await table.get(p.id);if(!old){await table.add(p);continue;}
      const same=old.countId===p.countId&&old.at===p.at&&old.blob.type===p.blob.type&&old.blob.size===p.blob.size&&await Dexie.waitFor(Promise.all([old.blob.arrayBuffer(),p.blob.arrayBuffer()]).then(([a,b])=>new Uint8Array(a).every((v,i)=>v===new Uint8Array(b)[i])));
      if(!same)throw new Error('Existing evidence conflict: '+p.id);
    }
  });
}
