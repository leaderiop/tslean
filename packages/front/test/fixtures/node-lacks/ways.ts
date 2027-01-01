import { M, quoted, round, table } from "./held.ts"
import * as held from "./held.ts"
const NAME = "escape"
export function called(x: number): number { return Math.f16round(x) }
export function optional(x: number): number { return Math?.f16round?.(x) }
export function byKey(s: string): string { return RegExp["escape"](s) }
export function byConstantKey(s: string): string { return RegExp[NAME](s) }
export function byTemplateKey(s: string): string { return RegExp[`escape`](s) }
export function escapedName(x: number): number { return Math.f16\u0072ound(x) }
export function asked(): boolean { return typeof Math.f16round === "function" }
export function askedWithIn(): boolean { return "f16round" in Math }
export function guarded(x: number): number { return typeof Math.f16round === "function" ? Math.f16round(x) : x }
export function held1(x: number): number { const f = Math.f16round; return f(x) }
export function pattern(x: number): number { const { f16round } = Math; return f16round(x) }
export function renamed(x: number): number { const { f16round: half } = Math; return half(x) }
export function byKeyInPattern(s: string): string { const { ["escape"]: e } = RegExp; return e(s) }
export function aliased(x: number): number { const m = Math; return m.f16round(x) }
export function aliasedElsewhere(x: number): number { return M.f16round(x) }
export function ofOtherFile(x: number): number { return round(x) }
export function ofPatternElsewhere(s: string): string { return quoted(s) }
export function ofNamespace(x: number): number { return held.round(x) }
export function ofTable(): number { return table.half }
export function parameter(m: Math, x: number): number { return m.f16round(x) }
export function bound(x: number): number { return Math.f16round.call(Math, x) }
export function picked(m: Pick<Math, "f16round">, x: number): number { return m.f16round(x) }
export function handedOn(xs: readonly number[]): readonly number[] { return xs.map(Math.f16round) }
export function nested(xs: readonly number[]): readonly number[] { return xs.map((x) => Math.f16round(x)) }
export function throughGlobal(x: number): number { return globalThis.Math.f16round(x) }
export function byDefault(x: number, f: number = Math.f16round(1)): number { return x + f }
export class Box { readonly n: number = Math.f16round(1); constructor(readonly x: number) {} }
export function usesCaller(x: number): number { return called(x) }
// Not one of them: a member of the program with such a name, and a type alone.
export interface Own { readonly toHex: (n: number) => string; readonly escape: string }
export function own(o: Own): string { return o.toHex(1) + o.escape }
export function typeAlone(x: number, _: Float16Array | undefined): number { return x }
export function escape(s: string): string { return s }
export function ownFunction(s: string): string { return escape(s) }
export function float(x: number): number { return Math.fround(x) }
