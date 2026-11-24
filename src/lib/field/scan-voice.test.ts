// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { ScanGate } from './scan-gate';
import { parseSpokenQuantity } from './voice';
describe('Safe scanning and dictation', () => {
  it('does not count a stationary barcode even after blank reads', async () => {
    const gate = new ScanGate(); const save = vi.fn(async () => {});
    await gate.accept('001',save); await gate.accept('',save); await gate.accept('001',save);
    expect(save).toHaveBeenCalledTimes(1);
    await gate.accept('001',save,true); await gate.accept('002',save); await gate.accept('001',save);
    expect(save).toHaveBeenCalledTimes(4);
  });
  it('rejects concurrent scan callbacks while persistence is pending', async () => {
    const gate = new ScanGate(); let finish!: () => void;
    const save = vi.fn(() => new Promise<void>(resolve => { finish = resolve; }));
    const first = gate.accept('a',save); expect(await gate.accept('b',save)).toBe(false);
    finish(); await first; expect(save).toHaveBeenCalledTimes(1);
  });
  it('releases the scan lock after a failed write', async () => {
    const gate = new ScanGate(); await expect(gate.accept('a',async () => { throw Error('failure'); })).rejects.toThrow('failure');
    expect(await gate.accept('a',async () => {},true)).toBe(true);
  });
  it('normalizes Arabic and Persian digits without guessing spoken numbers or multiple quantities', () => {
    expect(parseSpokenQuantity('١٢٫٥')).toBe('12.5'); expect(parseSpokenQuantity('۱۲')).toBe('12');
    for (const input of ['خمسة','2 3','-2','Infinity','12,5','']) expect(parseSpokenQuantity(input)).toBeNull();
  });
});
