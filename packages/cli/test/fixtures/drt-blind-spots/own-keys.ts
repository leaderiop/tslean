/* Own keys that a value of a caller can have and the model does not hold (T-P6-839). Node runs the same bodies: the entries of the report are what keeps
 * each of these from a divergence, and the last four need none. */
export const count = (v: unknown): number => (typeof v === "object" && v !== null ? Object.keys(v).length : 0)
export const values = (v: unknown): number => (typeof v === "object" && v !== null ? Object.values(v).length : 0)
export const owns = (v: unknown, k: string): boolean => typeof v === "object" && v !== null && Object.hasOwn(v, k)
export const ownsWritten = (v: unknown): boolean => typeof v === "object" && v !== null && Object.hasOwn(v, "k")
export const has = (v: unknown, k: string): boolean => typeof v === "object" && v !== null && k in v
export const countList = (xs: readonly string[]): number => count(xs)
export const hasWritten = (d: Readonly<Record<string, number>>): boolean => has(d, "k")
export const read = (d: Readonly<Record<string, number>>, k: string): number => d[k] ?? 0
export const length = (xs: readonly string[]): number => xs.length
export const answered = (xs: readonly string[]): readonly string[] => xs
export const keys = (d: Readonly<Record<string, number>>): readonly string[] => Object.keys(d)
export const sum = (d: Readonly<Record<string, number>>): number => Object.entries(d).reduce((n, [, x]) => n + x, 0)
