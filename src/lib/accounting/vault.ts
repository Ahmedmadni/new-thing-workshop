import Dexie from 'dexie';
import type { VaultData } from './model';
import { packBackup,unpackBackup } from '../backup-envelope';
import { encodePhoto,decodePhoto } from '../field/photos';
interface Encrypted { id: string; salt: number[]; iv: number[]; bytes: number[] | Uint8Array<ArrayBuffer> }
const database = new Dexie('jard-accounting-vault'); database.version(1).stores({ encrypted: 'id' });
const table=database.table<Encrypted,string>('encrypted');
let key: CryptoKey | null = null; let salt: Uint8Array<ArrayBuffer> | null = null; let version:string|null=null;let epoch=0;
const fingerprint=(record:Encrypted|undefined)=>record?record.salt.join(',')+':'+record.iv.join(','):null;
export const lockVault = () => { epoch++;key = null; salt = null; version=null; };
export const vaultIsUnlocked=()=>key!==null;
export async function vaultExists() { return !!await table.get('vault'); }
async function derive(password:string,currentSalt:Uint8Array<ArrayBuffer>){
 if(password.length<8)throw new Error('كلمة المرور 8 أحرف على الأقل / Password must have at least 8 characters');
 const material=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'PBKDF2',salt:currentSalt,iterations:210000,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
async function decrypt(record:Encrypted,derived:CryptoKey):Promise<VaultData>{
 try{
  const data=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:new Uint8Array(record.iv)},derived,new Uint8Array(record.bytes)))) as VaultData;
  if(!data||!Array.isArray(data.sessions)||data.sessions.some(s=>!s||typeof s.id!=='string'||typeof s.companyId!=='string'||!Array.isArray(s.fields)||!Array.isArray(s.snapshots)||!Array.isArray(s.matches)||!Array.isArray(s.reviews)))throw Error('Invalid vault data');
  return data;
 }catch{throw new Error('كلمة المرور غير صحيحة أو الملف تالف / Incorrect password or damaged vault');}
}
export async function unlockVault(password: string): Promise<VaultData> {
  lockVault();const ticket=epoch;const record=await table.get('vault');
  const currentSalt=record?new Uint8Array(record.salt):crypto.getRandomValues(new Uint8Array(16));
  const derived=await derive(password,currentSalt);
  const data=record?await decrypt(record,derived):{sessions:[]};
  if(ticket!==epoch)throw Error('Vault unlock cancelled');
  key=derived;salt=currentSalt;version=fingerprint(record);
  try{if(!record)await saveVault(data);if(ticket!==epoch)throw Error('Vault unlock cancelled');return data;}catch(e){if(ticket===epoch)lockVault();throw e;}
}
export async function saveVault(data: VaultData) {
  if(!key||!salt)throw new Error('الخزنة مقفلة / Vault locked');
  const k=key;const s=salt;const expected=version;
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const bytes=await crypto.subtle.encrypt({name:'AES-GCM',iv},k,new TextEncoder().encode(JSON.stringify(data)));
  if(key!==k)throw new Error('Vault locked');
  const next={id:'vault',salt:Array.from(s),iv:Array.from(iv),bytes:new Uint8Array(bytes)};
  await database.transaction('rw',table,async()=>{if(key!==k||fingerprint(await table.get('vault'))!==expected)throw new Error('Vault changed in another operation; reopen it');await table.put(next);});
  if(key===k)version=fingerprint(next);
}
async function packRecord(record:Encrypted){return packBackup('jard-vault-backup',{salt:encodePhoto(new Uint8Array(record.salt)),iv:encodePhoto(new Uint8Array(record.iv)),bytes:encodePhoto(new Uint8Array(record.bytes))});}
export async function createVaultBackup(){
 if(!key)throw new Error('Vault locked');
 const ticket=epoch;const record=await table.get('vault');if(ticket!==epoch||!key||!record||fingerprint(record)!==version)throw new Error('Vault changed; reopen it');
 const backup=await packRecord(record);if(ticket!==epoch||!key)throw Error('Vault locked');return backup;
}
export async function restoreVaultBackup(text:string,password:string,currentPassword?:string){
 const value=await unpackBackup(text,'jard-vault-backup');
 if(!value||typeof value!=='object')throw new Error('Invalid vault backup');
 const r=value as Record<string,unknown>;
 if(typeof r['salt']!=='string'||typeof r['iv']!=='string'||typeof r['bytes']!=='string')throw new Error('Invalid vault backup');
 const s=decodePhoto(r['salt']);const iv=decodePhoto(r['iv']);const bytes=decodePhoto(r['bytes']);
 if(s.length!==16||iv.length!==12||bytes.length<16)throw new Error('Invalid vault backup');
 const next={id:'vault',salt:Array.from(s),iv:Array.from(iv),bytes:new Uint8Array(bytes)};
 const data=await decrypt(next,await derive(password,new Uint8Array(s)));
 const existing=await table.get('vault');
 if(existing){if(!currentPassword)throw new Error('Current vault password required');await decrypt(existing,await derive(currentPassword,new Uint8Array(existing.salt)));}
 await database.transaction('rw',table,async()=>{
   if(fingerprint(await table.get('vault'))!==fingerprint(existing))throw new Error('Vault changed during restore');
   // Retain the old encrypted record as a recovery copy, never plaintext.
   if(existing)await table.put({...existing,id:'recovery-before-restore'});
   await table.put(next);
 });
 lockVault();
 return data.sessions.length;
}

export async function recoveryVaultBackup(password:string){
 const record=await table.get('recovery-before-restore');if(!record)throw new Error('No previous recovery copy');
 await decrypt(record,await derive(password,new Uint8Array(record.salt)));
 return packRecord(record);
}
