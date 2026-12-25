/** T-P6-197: a claim about a container the model has no narrowing to, where the container is read whole: each function is refused. */
type Texts = readonly (string | null)[]
const isPair = (xs: Texts): xs is readonly [null, null] => xs.length > 0
export function tupleOfArray(xs: Texts): boolean { return isPair(xs) ? xs[0] === null : false }
const isNullFn = (f: () => string | null): f is () => null => f() !== ""
export function functionPassed(s: string | null): boolean { const f = (): string | null => s; const g = (h: () => null): boolean => h() === null; return isNullFn(f) ? g(f) : false }
interface Slot { readonly v: string | null; readonly n: number }
interface Wide { readonly v: null; readonly n: number; readonly extra: string }
const isWide = (b: Slot): b is Wide => b.n > 0
export function widerRecord(b: Slot): boolean { if (isWide(b)) { const c = b; return c.v === null } return false }
interface Chain { readonly v: string | null; readonly next: Chain | null }
interface NullChain { readonly v: null; readonly next: NullChain | null }
const isNullChain = (c: Chain): c is NullChain => c.v !== ""
export function recursive(c: Chain): boolean { if (isNullChain(c)) { const d = c; return d.v === null } return false }
// The field alone is narrowed.
export function recursiveField(c: Chain): boolean { return isNullChain(c) ? c.v === null : false }
