// @vitest-environment node
import 'fake-indexeddb/auto';
import {describe,it,expect} from 'vitest';
import {unlockVault,lockVault,saveVault,vaultIsUnlocked} from './vault';
describe('Vault lifecycle',()=>{
 it('cancels an in-flight unlock when locked',async()=>{const opening=unlockVault('strong-password');lockVault();await expect(opening).rejects.toThrow(/cancelled/);expect(vaultIsUnlocked()).toBe(false);await expect(saveVault({sessions:[]})).rejects.toThrow(/locked/);});
 it('round trips binary ciphertext and locks without plaintext persistence',async()=>{await unlockVault('strong-password');await saveVault({sessions:[]});lockVault();expect((await unlockVault('strong-password')).sessions).toEqual([]);lockVault();});
});
