type Leaf = { readonly k: "leaf"; readonly v: number }
type Fork = { readonly k: "fork"; readonly left: Leaf; readonly rest: Tree; readonly over?: Fork }
type Tree = Fork | Leaf
function leaf(v: number): Leaf { return { k: "leaf", v } }
function fork(left: Leaf, rest: Tree): Fork { return { k: "fork", left, rest } }
export function grow(v: number): Tree { return fork(leaf(v), fork(leaf(v + 1), leaf(v + 2))) }
export function sum(t: Tree): number { return t.k === "leaf" ? t.v : t.left.v + sum(t.rest) }
export function sumGrown(v: number): number { return sum(grow(v)) }
export function leftmost(t: Tree): Tree { return t.k === "fork" ? t.left : t }

type Inner = { readonly k: "c"; readonly o: { readonly k: "a"; readonly x: { readonly k: "b"; readonly n: number } } }
  | { readonly k: "a"; readonly x: { readonly k: "b"; readonly n: number } }
  | { readonly k: "b"; readonly n: number }
export function opened(x: Inner): Inner { return x.k === "c" ? x.o : x.k === "a" ? x.x : x }

type S = { readonly k: "s"; readonly n: number }
type HeldS = { readonly s: S; readonly own: Own }
type First = S | { readonly k: "x" }
type Second = S | { readonly k: "y" }
function shared(n: number): S { return { k: "s", n } }
export function asFirst(n: number): First { return shared(n) }
export function asSecond(n: number): Second { return shared(n) }

type Own = { readonly k: "o"; readonly n: number }
type Other = { readonly k: "o"; readonly n: number } | { readonly k: "x" }
type Its = Own | { readonly k: "y" }
function own(n: number): Own { return { k: "o", n } }
export function asIts(n: number): Its { return own(n) }
export function asOther(n: number): Other { return own(n) }
export function heldIts(x: HeldS): Its { return x.own }

type Some = Exclude<Every, { readonly k: "c" }>
type A = { readonly k: "a"; readonly n: number }
type Every = A | { readonly k: "b" } | { readonly k: "c" }
function a(n: number): A { return { k: "a", n } }
export function asSome(n: number): Some { return a(n) }
export function asEvery(n: number): Every { return a(n) }

interface Holder { readonly p: { readonly m: number } }
type Point = { readonly m: number }
interface Named { readonly m: number }
function point(m: number): Point { return { m } }
export function named(m: number): Named { return point(m) }
export function inHolder(x: Holder): Named { return x.p }
