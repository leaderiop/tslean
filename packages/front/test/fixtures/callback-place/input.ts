/** T-P6-334: calls that take their type from a callback, where the callback gives something the checker has no type for. */
interface F { readonly kids: readonly number[]; readonly n: number }
interface G { readonly f: F; readonly t: readonly [number, readonly number[]] }

export const members = (fs: readonly F[]): readonly G[] => fs.map((f) => ({ f: { n: f.n, kids: [] }, t: [1, []] }))
export const chain = (fs: readonly F[] | undefined, d: readonly F[]): readonly F[] => fs?.map((f) => ({ ...f, kids: [] })) ?? d
export const block = (fs: readonly F[]): readonly (F | undefined)[] => fs.map((f) => { if (f.n > 1) return { n: 1, kids: [] }; return undefined })
export const flat = (fs: readonly F[]): readonly F[] => fs.flatMap((f) => (f.n > 1 ? [{ n: 1, kids: [] }] : []))
export const from = (fs: readonly F[]): readonly F[] => Array.from(fs, (f) => (f.n > 1 ? f && { n: 1, kids: [] } : { ...f, kids: [] }))
export const noPlace = (fs: readonly F[]): number => fs.map((f) => ({ ...f, kids: [] })).length
export const nullish = (o: F | undefined, d: F): F => (o && { ...o, kids: [] }) ?? d
