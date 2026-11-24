import {fieldDb} from './db';
import {validateFieldBackup,restoreFieldBackup,type FieldBackup} from './backup';
import {packBackup,unpackBackup} from '../backup-envelope';
import {scopeOverlap,typeOverlap} from './scope';
export async function createTeamAssignment(id:string){
 const b=await fieldDb.transaction('r',fieldDb.tables,async()=>{
  const s=await fieldDb.sessions.get(id);if(!s||s.status!=='draft'||!s.owner.trim()||!s.locationIds.length||await fieldDb.counts.where('sessionId').equals(id).count())throw new Error('Only empty draft assignments can be exported');
  const company=await fieldDb.companies.get(s.companyId);if(!company)throw new Error('Missing company');
  const all=await fieldDb.locations.where('companyId').equals(s.companyId).toArray();
  const ids=new Set(s.locationIds);for(const id of s.locationIds){let p=all.find(l=>l.id===id)?.parentId;while(p&&!ids.has(p)){ids.add(p);p=all.find(l=>l.id===p)?.parentId;}}
  return validateFieldBackup({companies:[company],locations:all.filter(l=>ids.has(l.id)),catalog:s.catalog,sessions:[s],counts:[],auditLog:await fieldDb.auditLog.where('sessionId').equals(id).toArray(),exports:[],meta:[],photos:[]});
 });
 return packBackup('jard-team-assignment',b);
}
function validateAssignment(value:unknown){
 const b=validateFieldBackup(value);
 const s=b.sessions[0];
 if(b.companies.length!==1||b.sessions.length!==1||!s||s.status!=='draft'||!s.owner.trim()||!s.locationIds.length||b.counts.length||b.photos.length||b.exports.length||s.locationIds.some(id=>!b.locations.some(l=>l.id===id))||JSON.stringify(b.catalog)!==JSON.stringify(s.catalog))throw new Error('Invalid team assignment');
 return b;
}
export async function parseTeamAssignment(text:string){return validateAssignment(await unpackBackup(text,'jard-team-assignment'));}
export async function importTeamAssignment(input:FieldBackup){
 const b=validateAssignment(input);const s=b.sessions[0];if(!s)throw new Error('Missing assignment');
 await fieldDb.transaction('rw',fieldDb.tables,async()=>{
  const current=await fieldDb.sessions.where('companyId').equals(s.companyId).toArray();
  if(current.some(x=>x.id===s.id))throw new Error('Assignment already imported');
  const locations=[...await fieldDb.locations.where('companyId').equals(s.companyId).toArray(),...b.locations];
  if(current.some(x=>x.date===s.date&&x.status!=='archived'&&typeOverlap(x.type,s.type)&&scopeOverlap(x.locationIds,s.locationIds,locations)))throw new Error('Overlapping team scope');
  await restoreFieldBackup(b);
 });
 return s.id;
}
