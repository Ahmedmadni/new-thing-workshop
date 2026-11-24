import {describe,it,expect} from 'vitest';import {searchMatches,sanitizeLayout,sortRows,paginate} from './table-view';
describe('Smart table view',()=>{
it('searches multiple words across fields and normalizes Arabic digits and diacritics',()=>{expect(searchMatches('أَصْل ٠٠١',['اصل ثابت','001'])).toBe(true);expect(searchMatches('asset 02',['Asset','0002'])).toBe(true);expect(searchMatches('asset missing',['Asset','001'])).toBe(false);});
it('protects required columns, handles stale layouts and clamps widths',()=>{expect(sanitizeLayout({order:['b','b','old'],hidden:['a','b','old'],widths:{a:900,b:2},compact:true},['a','b','c'],['a'])).toEqual({order:['b','a','c'],hidden:['b'],widths:{a:480,b:80},compact:true});});
it('sorts numbers correctly with missing values last in both directions without mutation',()=>{const rows=[10,null,2,0];expect(sortRows(rows,x=>x,false)).toEqual([0,2,10,null]);expect(sortRows(rows,x=>x,true)).toEqual([10,2,0,null]);expect(rows).toEqual([10,null,2,0]);});
it('clamps page after filtering and preserves zero rows',()=>{expect(paginate([1,2],9,25)).toEqual({rows:[1,2],index:0,pages:1,from:1,to:2});expect(paginate([],9,25).from).toBe(0);expect(paginate(Array.from({length:70},(_,i)=>i),1,25).rows[0]).toBe(25);});
});
