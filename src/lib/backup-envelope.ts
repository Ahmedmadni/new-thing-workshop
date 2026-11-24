export const MAX_BACKUP_BYTES=160*1024*1024;
export type BackupKind='jard-field-backup'|'jard-vault-backup'|'jard-team-assignment';
async function digest(payload:string){
  const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(payload));
  return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
}
export async function packBackup(kind:BackupKind,data:unknown){
  const payload=JSON.stringify(data);
  const result=JSON.stringify({kind,version:1,createdAt:new Date().toISOString(),sha256:await digest(payload),payload});
  if(new TextEncoder().encode(result).length>MAX_BACKUP_BYTES)throw new Error('Backup exceeds 160 MB');
  return result;
}
export async function unpackBackup(text:string,kind:BackupKind):Promise<unknown>{
  if(text.length>MAX_BACKUP_BYTES||new TextEncoder().encode(text).length>MAX_BACKUP_BYTES)throw new Error('Backup exceeds 160 MB');
  const envelope=JSON.parse(text);
  if(!envelope||envelope.kind!==kind||envelope.version!==1||typeof envelope.payload!=='string'||typeof envelope.sha256!=='string')throw new Error('Invalid backup type or version');
  if(await digest(envelope.payload)!==envelope.sha256)throw new Error('Backup checksum mismatch');
  return JSON.parse(envelope.payload);
}
export async function readBackupFile(file:File){if(file.size>MAX_BACKUP_BYTES)throw new Error('Backup exceeds 160 MB');return file.text();}
