// A write into an object the code allocates changes no module state, but an
// object that only looks fresh can be module state: an element of a new
// container built from module state, `new Object(x)`, a constructor
// that returns an existing object, and `this` of a derived constructor whose
// base constructor returns one.
const F1: { A: number } = { A: 1 }
{ const arr = [F1]; arr[0]!.A = 2 }
export const f1Val = (n: number): number => F1.A + n
const F2: { A: number } = { A: 1 }
{ const m = new Map([["k", F2]]); m.get("k")!.A = 3 }
export const f2Val = (n: number): number => F2.A + n
const F3: { A: number } = { A: 1 }
{ const xs = ([] as { A: number }[]).concat([F3]); xs[0]!.A = 4 }
export const f3Val = (n: number): number => F3.A + n
// F4, a Proxy of module state, refuses the state of its whole program:
// it has one of its own, `module-statements-proxy/proxy.ts` (T-P6-497).

const F5: { A: number } = { A: 1 }
{ const o = new Object(F5) as { A: number }; o.A = 6 }
export const f5Val = (n: number): number => F5.A + n
const F6: { A: number } = { A: 1 }
class K6 { constructor() { return F6 } }
{ const k = new K6() as unknown as { A: number }; k.A = 7 }
export const f6Val = (n: number): number => F6.A + n
const F7: { A: number } = { A: 1 }
class B7 { constructor() { return F7 } }
class D7 extends B7 { constructor() { super(); (this as unknown as { A: number }).A = 8 } }
new D7()
export const f7Val = (n: number): number => F7.A + n
const F8: { A: number } = { A: 1 }
{ const src = [F8]; src.find(() => true)!.A = 9 }
export const f8Val = (n: number): number => F8.A + n
const F9: { A: number } = { A: 1 }
{ const xs = Array.from([F9]); xs[0]!.A = 10 }
export const f9Val = (n: number): number => F9.A + n
// Only objects the code allocates are written: F10 stays extracted.
const F10: { A: number } = { A: 1 }
{ const box = [{ A: 0 }]; box[0]!.A = 11; const m = new Map<string, { A: number }>(); m.set("k", { A: 0 }); m.get("k")!.A = 12; void F10.A }
export const f10Val = (n: number): number => F10.A + n
// `Reflect.set(o, k, v, receiver)` defines the property on the receiver.
const F11: { A: number } = { A: 1 }
{ const o = {}; Reflect.set(o, "A", 11, F11) }
export const f11Val = (n: number): number => F11.A + n
