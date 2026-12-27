// T-P6-442: a dictionary and a `Map` of the same keys and values gave one instance of a generic, with the body of whichever call came
// last in the source. Each generic is called with both, in one order and in the other.
type Dict = Record<string, number>
const dict = (): Dict => ({ a: 1 })
const map = (): Map<string, number> => new Map([["a", 1]])
const has = (u: unknown): boolean => typeof u === "object" && u !== null && "a" in u
const mapFirst = <T>(x: T): unknown => x
export function t442mapFirstMap(): boolean { return has(mapFirst(map())) }
export function t442mapFirstDict(): boolean { return has(mapFirst(dict())) }
const dictFirst = <T>(x: T): unknown => x
export function t442dictFirstDict(): boolean { return has(dictFirst(dict())) }
export function t442dictFirstMap(): boolean { return has(dictFirst(map())) }
const inList = <T>(x: T): unknown => [x]
const first = (u: unknown): unknown => (Array.isArray(u) ? u[0] : u)
export function t442inListMap(): boolean { return has(first(inList(map()))) }
export function t442inListDict(): boolean { return has(first(inList(dict()))) }
const second = <A, B>(_a: A, b: B): unknown => b
export function t442secondMap(): boolean { return has(second(dict(), map())) }
export function t442secondDict(): boolean { return has(second(map(), dict())) }
interface Box<T> { readonly held: T }
const boxed = <T>(held: T): Box<T> => ({ held })
const opened = <T>(b: Box<T>): unknown => b.held
export function t442boxOfMap(): boolean { return has(opened(boxed(map()))) }
export function t442boxOfDict(): boolean { return has(opened(boxed(dict()))) }
const thrown = <T>(x: T): number => { throw x }
export function t442throwsMap(): number { return thrown(map()) }
export function t442throwsDict(): number { return thrown(dict()) }
const thrownInList = <T>(x: T): number => { throw [x] }
export function t442throwsDictInList(): number { return thrownInList(dict()) }
export function t442throwsMapInList(): number { return thrownInList(map()) }
