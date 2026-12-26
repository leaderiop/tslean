// Object types that no declaration names, with the fields of one: a variant, a variant that holds a variant, an interface.
type Inner = { readonly k: "c"; readonly o: { readonly k: "a"; readonly x: { readonly k: "b"; readonly n: number } } }
  | { readonly k: "a"; readonly x: { readonly k: "b"; readonly n: number } }
  | { readonly k: "b"; readonly n: number }
export function inner(x: Inner): number { return x.k === "c" ? x.o.x.n : 0 }

interface Holder { readonly p: { readonly m: number } }
type Point = { readonly m: number }
type Points = readonly Point[]
interface Named { readonly m: number }
export function holder(x: Holder): Named { return x.p }
export function point(x: Point): Point { return x }
export function points(x: Named): Points { return [x] }

interface Box<T> { readonly k: "p"; readonly v: T }
type HeldBox = { readonly b: Box<number> }
type Boxed = { readonly k: "q"; readonly b: Box<number> } | { readonly k: "p"; readonly v: number }
export function box(x: HeldBox): Box<number> { return x.b }
export function boxed(x: Boxed): Boxed { return x.k === "q" ? x.b : x }

// An instantiation keeps its own name beside an interface with its fields.
interface Wrap<T> { readonly w: T }
type HeldWrap = { readonly in: Wrap<number> }
interface Plain { readonly w: number }
export function wrap(x: Wrap<number>): Plain { return x }
export function heldWrap(x: HeldWrap): Wrap<number> { return x.in }
