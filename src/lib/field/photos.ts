import type { FieldPhoto, PhotoMime, StoredPhoto } from './model';
export const MAX_PHOTO_BYTES = 2 * 1024 * 1024;
export const MAX_PHOTOS_PER_COUNT = 5;
export const MAX_SESSION_PHOTO_BYTES = 30 * 1024 * 1024;
const isMime = (v: unknown): v is PhotoMime => v === 'image/jpeg' || v === 'image/png' || v === 'image/webp';
function validSignature(bytes: Uint8Array, mime: PhotoMime) {
  if (mime === 'image/jpeg') return bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  if (mime === 'image/png') return [137,80,78,71,13,10,26,10].every((n,i) => bytes[i] === n);
  return bytes.length >= 12 && String.fromCharCode(...bytes.slice(0,4)) === 'RIFF' && String.fromCharCode(...bytes.slice(8,12)) === 'WEBP';
}
export function validatePhotoBytes(bytes: Uint8Array, mime: unknown): asserts mime is PhotoMime {
  if (!isMime(mime) || !bytes.length || bytes.length > MAX_PHOTO_BYTES || !validSignature(bytes, mime)) throw new Error('صورة غير صالحة أو تتجاوز 2 MB / Invalid image or exceeds 2 MB');
}
export async function checkPhoto(blob: Blob) {
  if (!isMime(blob.type) || blob.size > MAX_PHOTO_BYTES || blob.size === 0) throw new Error('صورة غير صالحة أو تتجاوز 2 MB / Invalid image or exceeds 2 MB');
  validatePhotoBytes(new Uint8Array(await blob.arrayBuffer()), blob.type);
}
export function encodePhoto(bytes: Uint8Array) {
  let text = '';
  for (let i=0; i<bytes.length; i+=8192) text += String.fromCharCode(...bytes.subarray(i,i+8192));
  return btoa(text);
}
export function decodePhoto(data: string) { return Uint8Array.from(atob(data), c => c.charCodeAt(0)); }
export async function serializePhoto(p: StoredPhoto): Promise<FieldPhoto> {
  const bytes = new Uint8Array(await p.blob.arrayBuffer()); const mime = p.blob.type;
  validatePhotoBytes(bytes, mime);
  return { id: p.id, countId: p.countId, at: p.at, mime, data: encodePhoto(bytes) };
}
export function validatePhotos(value: unknown, countIds: Set<string>): FieldPhoto[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) throw new Error('Invalid photo list');
  const ids = new Set<string>(); const perCount = new Map<string, number>(); let total = 0;
  return value.map((p: FieldPhoto) => {
    if (!p || typeof p.id !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(p.id) || ids.has(p.id) || !countIds.has(p.countId) || !Number.isFinite(p.at) || typeof p.data !== 'string' || p.data.length > Math.ceil(MAX_PHOTO_BYTES/3)*4) throw new Error('Invalid photo reference');
    const bytes = decodePhoto(p.data); const mime = p.mime; validatePhotoBytes(bytes, mime);
    total += bytes.length; const n = (perCount.get(p.countId) ?? 0) + 1;
    if (n > MAX_PHOTOS_PER_COUNT || total > MAX_SESSION_PHOTO_BYTES) throw new Error('Photo evidence limit exceeded');
    ids.add(p.id); perCount.set(p.countId,n);
    return { id: p.id, countId: p.countId, mime, at: p.at, data: encodePhoto(bytes) };
  });
}
export function photoFrameSize(width:number,height:number):[number,number] {
  if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)throw Error('Image frame unavailable');
  const scale=Math.min(1,1600/Math.max(width,height));
  return [Math.max(1,Math.round(width*scale)),Math.max(1,Math.round(height*scale))];
}
export async function prepareFrame(source:CanvasImageSource,width:number,height:number):Promise<Blob>{
  const canvas=document.createElement('canvas');
  [canvas.width,canvas.height]=photoFrameSize(width,height);
  const ctx=canvas.getContext('2d');if(!ctx)throw Error('Image processing unavailable');
  ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(source,0,0,canvas.width,canvas.height);
  const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('Image encoding failed')),'image/jpeg',0.8));
  await checkPhoto(blob);return blob;
}
export async function preparePhoto(file: File): Promise<Blob> {
  if (!file.type.startsWith('image/') || file.size > 25 * 1024 * 1024) throw new Error('اختر صورة أقل من 25 MB / Choose an image under 25 MB');
  const url=URL.createObjectURL(file);
  try {const image=new Image();image.src=url;await image.decode();return await prepareFrame(image,image.naturalWidth,image.naturalHeight);}
  finally {URL.revokeObjectURL(url);}
}
