// tables that are looked up by a key of the input
const ROMAN = { I: 1, V: 5, X: 10 } as const
type K = keyof typeof ROMAN
export function val(k: K): number { return ROMAN[k] }
export function isK(s: string): s is K { return s in ROMAN }
export function keys(): string { return Object.keys(ROMAN).join() }
