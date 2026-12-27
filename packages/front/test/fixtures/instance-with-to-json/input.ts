import { Far, farMade } from "./classes.ts"
import type { FarHeld } from "./classes.ts"

type Held = { readonly n: number }
export class Named { readonly n: number; constructor(n: number) { this.n = n } toJSON(): string { return "named" } }
const literal = (n: number): Held => ({ n })
const made = (n: number): Held => new Named(n)
const early = (n: number): Held => { if (n > 0) return new Named(n); return literal(n) }
export function ofEarlyReturn(n: number): string { return JSON.stringify(early(n)) }

export function ofCall(n: number): string { return JSON.stringify(made(n)) }
export function ofLocal(n: number): string { const p: Held = new Named(n); return JSON.stringify(p) }
export function ofChoice(n: number): string { const p: Held = n > 0 ? literal(n) : new Named(n); return JSON.stringify(p) }
export function ofArms(n: number): string { return JSON.stringify(n > 0 ? literal(n) : made(n)) }
export function ofLaterWrite(n: number): string { let p: Held = literal(n); p = made(n); return JSON.stringify(p) }
export function ofAlias(n: number): string { const p: Held = new Named(n); const q: Held = p; return JSON.stringify(q) }
const aliased = (n: number): Held => { const p: Held = new Named(n); return p }
export function ofSameName(n: number): string { const p: Held = aliased(n); return JSON.stringify(p) }
export function ofIndented(n: number): string { return JSON.stringify(made(n), null, 2) }
export async function later(n: number): Promise<Held> { return new Named(n) }
export async function ofAwait(n: number): Promise<string> { return JSON.stringify(await later(n)) }
export function ofFar(n: number): string { const p: FarHeld = new Far(n); return JSON.stringify(p) }
export function ofFarCall(n: number): string { return JSON.stringify(farMade(n)) }
const again = (n: number): Held => (n > 0 ? again(n - 1) : made(n))
export function ofRecursion(n: number): string { return JSON.stringify(again(n)) }

export class Got { readonly g: number; constructor(g: number) { this.g = g } get toJSON(): () => string { return () => "got" } }
export function ofGetter(n: number): string { const p: { readonly g: number } = new Got(n); return JSON.stringify(p) }
export class Refused { readonly r: number; constructor(r: number) { this.r = r } toJSON(k: any): any { return k } }
export function ofRefusedMethod(n: number): string { const p: { readonly r: number } = new Refused(n); return JSON.stringify(p) }
export class Bare { readonly z: number = 1; toJSON(): string { return "bare" } }
export function ofNoConstructor(): string { const p: { readonly z: number } = new Bare(); return JSON.stringify(p) }
export class Kept { readonly w: number; private constructor(w: number) { this.w = w } static of(w: number): { readonly w: number } { return new Kept(w) } toJSON(): string { return "kept" } }
export function ofStatic(n: number): string { return JSON.stringify(Kept.of(n)) }
export class Holds { readonly h: number; readonly toJSON: () => string; constructor(h: number) { this.h = h; this.toJSON = () => "holds" } }
export function ofField(n: number): string { const p: { readonly h: number } = new Holds(n); return JSON.stringify(p) }
const constant: Held = new Named(1)
export function ofConstant(): string { return JSON.stringify(constant) }
export function inList(n: number): string { const p: Held[] = [new Named(n)]; return JSON.stringify(p) }
export function inField(n: number): string { const p: { readonly q: Held } = { q: made(n) }; return JSON.stringify(p) }
export function ofCast(n: number): string { return JSON.stringify(new Named(n) as Held) }

export function literalOnly(n: number): string { return JSON.stringify(literal(n)) }
export function copyOfCall(n: number): string { return JSON.stringify({ ...made(n) }) }
export function copyOfNew(n: number): string { const p: Held = { ...new Named(n) }; return JSON.stringify(p) }
export function keysOf(n: number): string[] { return Object.keys(made(n)) }
export class Plain { readonly p: number; constructor(p: number) { this.p = p } double(): number { return this.p * 2 } }
export function plainInstance(n: number): string { const p: { readonly p: number } = new Plain(n); return JSON.stringify(p) }
export class Static { readonly s: number; constructor(s: number) { this.s = s } static toJSON(): string { return "static" } }
export function staticMethod(n: number): string { const p: { readonly s: number } = new Static(n); return JSON.stringify(p) }
//@ exact p
export function declared(p: Held): string { return JSON.stringify(p) }
