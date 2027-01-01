/* T-P6-450: functions that take and give structures themselves, so that each value crosses the codecs of the oracle as `drt` sends it. */
export interface Point { readonly x: number; readonly y: number }
type Pair<T> = readonly [T, T]
type Eight = Pair<Pair<Pair<Point>>>
export type Sixteen = Pair<Eight>

export function turned(t: Sixteen): Sixteen { return [t[1], t[0]] }
/** Three members: the rest of the structure is a structure. */
export function rolled(t: readonly [Eight, Eight, Eight]): readonly [Eight, Eight, Eight] { return [t[2], t[0], t[1]] }
/** Here the rest is a product. */
export function counted(t: readonly [Eight, Eight, number]): readonly [Eight, Eight, number] { return [t[1], t[0], t[2] + 1] }

export interface Board { readonly name: string; readonly cells: Sixteen; readonly before?: Sixteen }
export function moved(b: Board): Board { return { ...b, cells: [b.cells[1], b.cells[0]], before: b.cells } }
/** A recursive record: its codecs are in a `mutual` block. */
export interface Tree { readonly cells: Sixteen; readonly under: readonly Tree[] }
export function grown(t: Tree): Tree { return { cells: [t.cells[1], t.cells[0]], under: [t, ...t.under] } }
export function first(all: readonly Sixteen[]): Sixteen | undefined { return all[0] }
/** The step is a script of answers in the oracle. */
export function stepped(t: Sixteen, step: (t: Sixteen) => Sixteen): Sixteen { return step(step(t)) }
