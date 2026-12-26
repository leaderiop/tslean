import { assertNumLie, tick } from "./lib.ts"
function asN(x: unknown): asserts x is number {}
function asN2(x: string | number): asserts x is number {}
function asT(c: boolean): asserts c {}
export function h05a(): string { const x: unknown = "s"; asN(x); const n: number = x; return typeof n }
export function h05p(x: string | number): string { asN2(x); return typeof x }
export function h05pD(): string { return h05p("s") }
export function h05p2(x: string | number): number { asN2(x); return x }
export function h05p2D(): number { return h05p2("s") }
export function h05m(x: unknown): string { assertNumLie(x); return typeof x }
export function h05mD(): string { return h05m("s") }
export function h05c(x: string | number): string { asT(typeof x === "number"); return typeof x }
export function h05cD(): string { return h05c("s") }
export function h05d(x: number | undefined): string { asT(x !== undefined); return typeof x }
export function h05dD(): string { return h05d(undefined) }
export function h05d2(x: number | undefined): number { asT(x !== undefined); return x }
export function h05d2D(): number { return h05d2(undefined) }
export async function h05w(x: string | number): Promise<string> { asN2(x); await tick(); return typeof x }
export async function h05wD(): Promise<string> { return await h05w("s") }
