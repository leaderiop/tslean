/** `useDefineForClassFields: false` (the default for a target below ES2022): a field is assigned, not defined, and one without a value is not made at all. */
class A { v = 1; get kind(): string { return "a" } }
class B extends A { declare v: number; w?: number; u: number | undefined }
export function keysOfB(): string { const b = new B(); return `${Object.keys(b).join()} ${b.v} ${"w" in b} ${JSON.stringify(b)}` }
class P { constructor(readonly x: number) {} y = this.x + 1 }
export function parameterFirst(n: number): string { const p = new P(n); return `${p.y} ${Object.keys(p).join()}` }
class S { total = 0; set level(v: number) { this.total += v } get level(): number { return this.total } }
export function setterOnce(): string { const s = new S(); s.level = 3; s.level = 4; return String(s.level) }
class Q { a?: number; b = 2 }
export function spreadOfQ(): string { return `${JSON.stringify(Object.entries({ ...new Q() }))} ${Object.keys({ ...new Q() }).length}` }
