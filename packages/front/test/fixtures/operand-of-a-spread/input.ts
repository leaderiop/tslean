/** T-P6-426: spreads whose operand takes its type from the place, which the lost reads of the checker must not type. */
interface F { readonly kids: readonly number[]; readonly n: number }
function take(a: number, ...xs: readonly F[]): number { return a + xs.length }

export const listed = (fs: readonly F[]): readonly F[] => [...fs.map((f) => ({ ...f, kids: [] })), ...[{ n: 1, kids: [] }]]
export const passed = (fs: readonly F[]): number => take(1, ...fs.map((f) => ({ ...f, kids: [] })))
export const object = (n: number): readonly F[] => [...[{ ...{ kids: [] }, n }]]
