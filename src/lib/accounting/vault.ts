import Dexie from 'dexie';
import type { VaultData } from './model';
interface Encrypted { id: string; salt: number[]; iv: number[]; bytes: number[] }
const database = new Dexie('jard-accounting-vault'); database.version(1).stores({ encrypted: 'id' });
let key: CryptoKey | null = null; let salt: Uint8Array<ArrayBuffer> | null = null;
export const lockVault = () => { key = null; salt = null; };
export async function vaultExists() { return !!await database.table<Encrypted>('encrypted').get('vault'); }
export async function unlockVault(password: string): Promise<VaultData> {
  if (password.length < 8) throw new Error('كلمة المرور 8 أحرف على الأقل / Password must have at least 8 characters');
  const record = await database.table<Encrypted>('encrypted').get('vault');
  const currentSalt = record ? new Uint8Array(record.salt) : crypto.getRandomValues(new Uint8Array(16));
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  const derived = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: currentSalt, iterations: 210000, hash: 'SHA-256' }, material, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  let data: VaultData = { sessions: [] };
  if (record) {
    try { data = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: new Uint8Array(record.iv) }, derived, new Uint8Array(record.bytes)))) as VaultData; }
    catch { throw new Error('كلمة المرور غير صحيحة أو الملف تالف / Incorrect password or damaged vault'); }
  }
  key = derived; salt = currentSalt; if (!record) await saveVault(data); return data;
}
export async function saveVault(data: VaultData) {
  if (!key || !salt) throw new Error('الخزنة مقفلة / Vault locked');
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const bytes = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(data)));
  await database.table<Encrypted>('encrypted').put({ id: 'vault', salt: Array.from(salt), iv: Array.from(iv), bytes: Array.from(new Uint8Array(bytes)) });
}
