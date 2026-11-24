import {readFileSync,existsSync} from 'node:fs';
import assert from 'node:assert/strict';
const root='.output/public';
const worker=readFileSync(root+'/jard-sw.js','utf8');
const assets=JSON.parse(worker.match(/const JARD_ASSETS=(\[[^\n]*\]);/)[1]);
assert(assets.length>10);for(const path of assets)assert(existsSync(root+path),'Missing '+path);
assert(assets.some(p=>p.endsWith('.woff2')));assert(assets.some(p=>p.endsWith('.css')));assert(assets.some(p=>p.includes('xlsx')||p.includes('spreadsheet')));
const manifest=JSON.parse(readFileSync(root+'/manifest.webmanifest','utf8'));assert.equal(manifest.display,'standalone');assert.equal(manifest.orientation,'any');
for(const icon of manifest.icons){const bytes=readFileSync(root+icon.src);assert.equal(bytes.readUInt32BE(16),Number(icon.sizes.split('x')[0]));assert.equal(bytes.readUInt32BE(20),Number(icon.sizes.split('x')[1]));}
console.log('Verified PWA build: '+assets.length+' cached assets, all files present, valid icon sizes.');
