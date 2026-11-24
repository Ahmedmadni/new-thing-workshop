// @vitest-environment node
import 'fake-indexeddb/auto';
import {beforeEach,describe,it,expect} from 'vitest';
import JSZip from 'jszip';
import {fieldDb} from './db';
import {sanitizeCatalog,type FieldSession,type FieldCount} from './model';
import {recordCount,reopenSession,transitionSession} from './services';
import {bundleFor,createPackage,parsePackage,validateBundle} from './package';
import {createFieldBackup,parseFieldBackup,restoreFieldBackup} from './backup';
const company={id:'c',nameAr:'Company',currency:'SAR',createdAt:1};
const item=sanitizeCatalog({id:'i',name:'Item'},'c');
const s:FieldSession={id:'s',companyId:'c',name:'S',date:'2026-11-24',owner:'A',committee:'',type:'mixed',mode:'quantity',status:'active',locationIds:[],revision:1,catalog:[item],createdAt:1,catalogVersion:'v'};
const input:Omit<FieldCount,'id'|'sessionId'|'item'|'at'>={qty:1,locationId:'',condition:'',notes:'',fieldDescription:'',custodian:'',unit:'',by:'A',source:'manual',recountOf:'',discovered:false,needsReview:false};
// Header fixture tests container validation, not actual sound decoding.
const clip=()=>new Blob([new Uint8Array([26,69,223,163,0,1,2,3,4,5,6,7])],{type:'audio/webm'});
beforeEach(async()=>{await Promise.all(fieldDb.tables.map(t=>t.clear()));await fieldDb.companies.add(company);await fieldDb.catalog.add(item);await fieldDb.sessions.add(s);});
describe('Local audio evidence',()=>{
 it('saves with count and round trips a checksummed JARD package',async()=>{const c=await recordCount('s',item,input,[],[clip()]);const b=await bundleFor('s');expect(b.audio?.[0]?.countId).toBe(c.id);const bytes=await createPackage(b);expect((await parsePackage(bytes.buffer)).audio).toEqual(b.audio);const z=await JSZip.loadAsync(bytes);z.file('voice-notes/'+b.audio![0]!.id+'.webm','tampered');await expect(parsePackage(await z.generateAsync({type:'arraybuffer'}))).rejects.toThrow(/Checksum/);});
 it('rejects invalid or orphan audio and leaves count untouched',async()=>{await expect(recordCount('s',item,input,[],[new Blob(['bad'],{type:'audio/webm'})])).rejects.toThrow();expect(await fieldDb.counts.count()).toBe(0);const b=await bundleFor('s');expect(()=>validateBundle({...b,audio:[{id:'a',countId:'missing',mime:'audio/webm',at:1,data:'AAAA'}]})).toThrow(/reference/);});
 it('preserves delivered evidence on reopening and rejects locked writes',async()=>{await recordCount('s',item,input,[],[clip()]);await transitionSession('s','completed');await transitionSession('s','delivered');await expect(recordCount('s',item,input,[],[clip()])).rejects.toThrow(/locked/);const id=await reopenSession('s','review');expect((await bundleFor(id)).audio).toHaveLength(1);expect((await bundleFor('s')).audio).toHaveLength(1);});
 it('backs up and restores audio including safe idempotent merge',async()=>{await recordCount('s',item,input,[],[clip()]);const b=await parseFieldBackup(await createFieldBackup());await restoreFieldBackup(b);expect(await fieldDb.audio.count()).toBe(1);await Promise.all(fieldDb.tables.map(t=>t.clear()));await restoreFieldBackup(b);expect((await bundleFor('s')).audio).toEqual(b.audio);});
});
