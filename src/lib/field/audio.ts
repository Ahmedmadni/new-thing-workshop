import type {AudioMime,FieldAudio,StoredAudio} from './model';
import {encodePhoto,decodePhoto} from './photos';
export const MAX_AUDIO_BYTES=2*1024*1024, MAX_AUDIO_PER_COUNT=3, MAX_SESSION_AUDIO_BYTES=10*1024*1024, MAX_AUDIO_SECONDS=60;
export function audioMime(value:string):AudioMime|null{const m=value.split(';')[0]?.trim().toLowerCase();return m==='audio/webm'||m==='audio/ogg'||m==='audio/mp4'?m:null;}
export function audioExtension(m:AudioMime){return m==='audio/webm'?'webm':m==='audio/ogg'?'ogg':'m4a';}
export function validateAudioBytes(b:Uint8Array,m:unknown):asserts m is AudioMime{
 const h=(a:number,z:number)=>String.fromCharCode(...b.slice(a,z));
 const ok=m==='audio/webm'?b[0]===26&&b[1]===69&&b[2]===223&&b[3]===163:m==='audio/ogg'?h(0,4)==='OggS':m==='audio/mp4'?h(4,8)==='ftyp':false;
 if(!ok||b.length<12||b.length>MAX_AUDIO_BYTES)throw Error('Invalid audio or exceeds 2 MB / تسجيل غير صالح أو يتجاوز 2 MB');
}
export async function checkAudio(blob:Blob){if(blob.size>MAX_AUDIO_BYTES)throw Error('Audio size limit');validateAudioBytes(new Uint8Array(await blob.arrayBuffer()),blob.type);}
export async function serializeAudio(a:StoredAudio):Promise<FieldAudio>{const b=new Uint8Array(await a.blob.arrayBuffer());const mime=a.blob.type;validateAudioBytes(b,mime);return {id:a.id,countId:a.countId,at:a.at,mime,data:encodePhoto(b)};}
export function validateAudio(value:unknown,countIds:Set<string>):FieldAudio[]{
 if(value===undefined)return [];
 if(!Array.isArray(value))throw Error('Invalid audio list');
 const ids=new Set<string>(), per=new Map<string,number>();let size=0;
 return value.map((a:FieldAudio)=>{
 if(!a||typeof a.id!=='string'||! /^[a-zA-Z0-9_-]{1,100}$/.test(a.id)||ids.has(a.id)||!countIds.has(a.countId)||!Number.isFinite(a.at)||a.at<0||a.at>8.64e15||typeof a.data!=='string'||a.data.length>Math.ceil(MAX_AUDIO_BYTES/3)*4)throw Error('Invalid audio reference');
 const bytes=decodePhoto(a.data);const mime=a.mime;validateAudioBytes(bytes,mime);size+=bytes.length;const n=(per.get(a.countId)??0)+1;
 if(n>MAX_AUDIO_PER_COUNT||size>MAX_SESSION_AUDIO_BYTES)throw Error('Audio evidence limit exceeded');
 ids.add(a.id);per.set(a.countId,n);return {id:a.id,countId:a.countId,at:a.at,mime,data:encodePhoto(bytes)};
 });
}
