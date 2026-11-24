import type { BookBalance, ComparisonBasis } from './model';
import type { FieldCount } from '../field/model';
export const countDate=(f:FieldCount)=>new Date(f.at).toISOString().slice(0,10);
export const validDate=(v:string)=>/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
export function comparison(members:FieldCount[],book:BookBalance,cutoff:string,basis?:ComparisonBasis,legacy=false){
 const empty={physicalConverted:null,comparisonBookQty:null,movementNet:null};
 const first=members[0];const bookDate=book.balanceDate||cutoff;
 if(!first||!validDate(bookDate)||members.some(f=>!Number.isFinite(f.at)||Math.abs(f.at)>8.64e15))return {...empty,error:'movement_pending'};
 const date=countDate(first);
 const unit=first.unit;
 const different=unit!==book.unit;
 if(members.some(f=>f.unit!==unit))return {...empty,error:'unit_conflict'};
 if(!legacy&&members.some(f=>countDate(f)!==date))return {...empty,error:'movement_pending'};
 if(basis){
  if(book.kind!=='inventory'||!unit||!book.unit||basis.fieldUnit!==unit||basis.bookUnit!==book.unit||basis.bookDate!==bookDate||basis.countDate!==date||
    !Number.isFinite(basis.factor)||basis.factor<=0||(!different&&basis.factor!==1)||!Number.isFinite(basis.receipts)||basis.receipts<0||!Number.isFinite(basis.issues)||basis.issues<0||!basis.reviewer.trim()||!basis.reference.trim()||(date===bookDate&&(basis.receipts!==0||basis.issues!==0)))return {...empty,error:'pending'};
 }else{
  if(different&&unit&&book.unit)return {...empty,error:'unit_conflict'};
  if(!legacy&&different)return {...empty,error:'unit_conflict'};
  if(!legacy&&book.kind==='inventory'&&date!==bookDate)return {...empty,error:'movement_pending'};
 }
 const movementNet=basis?(basis.receipts-basis.issues)*(date<bookDate?-1:1):0;
 const physicalConverted=members.reduce((n,f)=>n+f.qty,0)*(basis?.factor??1);
 const comparisonBookQty=book.bookQty+movementNet;
 if(!Number.isFinite(physicalConverted)||!Number.isFinite(comparisonBookQty)||comparisonBookQty<0)return {...empty,error:'pending'};
 return {physicalConverted,comparisonBookQty,movementNet,error:null};
}
