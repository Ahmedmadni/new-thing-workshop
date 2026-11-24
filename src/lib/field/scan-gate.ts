/** One accepted read at a time. A stationary or intermittently unreadable code
 * never increments twice; identical units require an explicit repeat or a different code. */
export class ScanGate {
  private last = '';
  private busy = false;
  get lastCode() { return this.last; }
  async accept(code: string, handler: (value: string) => Promise<void>, explicit = false) {
    const value = code.trim();
    if (!value || this.busy || (!explicit && this.last === value)) return false;
    this.busy = true;
    this.last = value;
    try { await handler(value); return true; }
    finally { this.busy = false; }
  }
}
