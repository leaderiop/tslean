import { tick } from "./lib.ts"
interface O { v: number | undefined }
const modO: O = { v: 1 }
function clearMod(): void { modO.v = undefined }
let modV: number | undefined = 1
function clearV(): void { modV = undefined }
function clearP(o: O): void { o.v = undefined }
export function h12a(): string { const o: O = { v: 1 }; function clear(): void { o.v = undefined } if (o.v !== undefined) { clear(); const n: number = o.v; return typeof n } return "no" }
export function h12mod(): string { if (modO.v !== undefined) { clearMod(); const n: number = modO.v; return typeof n } return "no" }
export function h12let(): string { if (modV !== undefined) { clearV(); const n: number = modV; return typeof n } return "no" }
export function h12let2(): string { let v: number | undefined = 1; const c = (): void => { v = undefined }; if (v !== undefined) { c(); const n: number = v; return typeof n } return "no" }
export function h12m(o: O): string { if (o.v !== undefined) { clearP(o); const n: number = o.v; return typeof n } return "no" }
export function h12mD(): string { return h12m({ v: 1 }) }
export function h12m2(o: O): number { if (o.v !== undefined) { clearP(o); return o.v } return -1 }
export function h12m2D(): number { return h12m2({ v: 1 }) }
export function h12cb(o: O, f: () => void): string { if (o.v !== undefined) { f(); const n: number = o.v; return typeof n } return "no" }
export function h12cbD(): string { const o: O = { v: 1 }; return h12cb(o, () => { o.v = undefined }) }
export function h12arr(xs: (number | undefined)[]): string { if (xs[0] !== undefined) { xs.pop(); const n: number = xs[0]; return typeof n } return "no" }
export function h12arrD(): string { return h12arr([1]) }
export function h12arrL(): string { const xs: (number | undefined)[] = [1]; if (xs[0] !== undefined) { xs.pop(); const n: number = xs[0]; return typeof n } return "no" }
export function h12arrL2(): number { const xs: number[] = [1]; if (xs[0] !== undefined) { xs.pop(); return xs[0] } return -1 }
export async function h12w(o: O): Promise<string> { if (o.v !== undefined) { await tick(); const n: number = o.v; return typeof n } return "no" }
export async function h12wD(): Promise<string> { const o: O = { v: 1 }; const p = h12w(o); o.v = undefined; return await p }
