import { describe, expect, it } from "vitest";
import { reconcile } from "./reconcile";

describe("reconcile", () => {
  it("no count entered is not_counted, distinct from zero", () => {
    expect(reconcile(5, []).status).toBe("not_counted");
    expect(reconcile(5, [{ qty: 0, at: 1 }]).status).toBe("shortage");
  });
  it("diff = physical - book, value = diff * cost", () => {
    const r = reconcile(10, [{ qty: 7, at: 1 }], 2.5);
    expect(r.diffQty).toBe(-3);
    expect(r.diffValue).toBe(-7.5);
  });
  it("surplus and matched", () => {
    expect(reconcile(4, [{ qty: 6, at: 1 }]).status).toBe("surplus");
    expect(reconcile(4, [{ qty: 4, at: 1 }]).status).toBe("matched");
  });
  it("recount uses latest entry without losing first", () => {
    const counts = [{ qty: 3, at: 1 }, { qty: 4, at: 2, isRecount: true }];
    expect(reconcile(4, counts).status).toBe("matched");
    expect(counts.length).toBe(2);
  });
  it("item without book balance is discovered", () => {
    expect(reconcile(null, [{ qty: 2, at: 1 }]).status).toBe("discovered");
  });
  it("no value when cost missing", () => {
    expect(reconcile(1, [{ qty: 2, at: 1 }]).diffValue).toBeUndefined();
  });
});
