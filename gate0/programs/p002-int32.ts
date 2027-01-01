// operators that work on 32 bits
export function or0(x: number): number { return x | 0 }
export function unsigned(x: number): number { return x >>> 0 }
export function shl(x: number, n: number): number { return x << n }
export function shr(x: number, n: number): number { return x >> n }
export function ushr(x: number, n: number): number { return x >>> n }
export function mix(a: number, b: number): string { return `${a & b} ${a | b} ${a ^ b} ${~a}` }
export function hash(s: string): number { let h = 0; for (let i = 0; i < s.length; i++) { h = ((h << 5) - h + s.charCodeAt(i)) | 0 } return h }
export function fnv(s: string): number { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0 } return h }
export function flags(x: number): readonly boolean[] { return [0, 1, 31, 32].map((b) => (x & (1 << b)) !== 0) }
