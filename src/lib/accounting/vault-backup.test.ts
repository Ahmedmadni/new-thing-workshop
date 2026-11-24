// @vitest-environment node
import 'fake-indexeddb/auto';
import {describe,it,expect} from 'vitest';
import {unlockVault,lockVault,saveVault,createVaultBackup,restoreVaultBackup,recoveryVaultBackup} from './vault';
import type {AccountingSession} from './model';
const s:AccountingSession={id:'a',companyId:'c',companyName:'SECRET COMPANY',name:'Audit',cutoff:'2026-11-24',scope:'',createdAt:1,status:'review',fields:[],snapshots:[],matches:[],reviews:[],movementsReviewed:false};
describe('Vault backup',()=>{
 it('keeps financial data encrypted and requires both passwords before replacement',async()=>{
 const password='original-password';await unlockVault(password);await saveVault({sessions:[s]});const backup=await createVaultBackup();expect(backup).not.toContain('SECRET COMPANY');await saveVault({sessions:[]});lockVault();
 await expect(restoreVaultBackup(backup,'wrong-password',password)).rejects.toThrow(/Incorrect password/);
 await expect(restoreVaultBackup(backup,password)).rejects.toThrow(/Current vault password/);
 await expect(restoreVaultBackup(backup,password,'wrong-current')).rejects.toThrow(/Incorrect password/);
 expect((await unlockVault(password)).sessions).toEqual([]);lockVault();
 expect(await restoreVaultBackup(backup,password,password)).toBe(1);
 const recovery=await recoveryVaultBackup(password);expect(recovery).not.toContain('SECRET COMPANY');
 await expect(saveVault({sessions:[]})).rejects.toThrow(/locked/);
 expect((await unlockVault(password)).sessions).toEqual([s]);lockVault();
 });
});
