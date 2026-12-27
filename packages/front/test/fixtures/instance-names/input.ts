// T-P6-442: which call gets which instance of a generic, and which use of a generic record which declaration.
type Dict = Record<string, number>
interface Box<T> { readonly held: T }
interface Chain<T> { readonly held: T; readonly next: Chain<T> | null }
const map = (): Map<string, number> => new Map([["a", 1]])
const dict = (): Dict => ({ a: 1 })
const same = <T>(x: T): T => x
export const ofMap = (): number => same(map()).size
export const ofDict = (): number => same(dict())["a"] ?? 0
export const ofReadonlyMap = (n: ReadonlyMap<string, number>): number => same(n).size
export const boxOfMap = (n: number): Box<Map<string, number>> => ({ held: new Map([["a", n]]) })
export const boxOfDict = (n: number): Box<Dict> => ({ held: { a: n } })
export const chainOfMap = (n: number): Chain<Map<string, number>> => ({ held: new Map([["a", n]]), next: null })
export const chainOfDict = (n: number): Chain<Dict> => ({ held: { a: n }, next: null })

namespace Inner { export function list<T>(x: T): T[] { return [x, x] } }
import inner = Inner.list
export function list<T>(x: T): T[] { return [x] }
export function ofOwn(n: number): number { return list(n).length }
export function ofInner(n: number): number { return inner(n).length }
