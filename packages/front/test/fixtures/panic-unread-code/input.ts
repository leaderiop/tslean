// T-P6-521: what the search for code that nobody read asks. A read of the checker that is lost there must name more code, and accept no more.
import { one } from "./values.ts"
export { one }
declare function setTimeout(f: string | (() => void), ms: number): void
interface Host { readonly ext: { run(): number } }
export const hosted = (): number => (globalThis as unknown as Host).ext.run()
export const out = (xs: readonly number[]): number => { const { length } = xs; return length }
export const timed = (f: () => void, t: string | (() => void)): void => { setTimeout(f, 0); setTimeout(t, 0) }
const LIST: readonly number[] = [1, 2]
export const read = (): number => LIST.length
