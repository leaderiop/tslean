// T-P6-13: where a structural rule already names an instantiation's record, it keeps it.

// A generic interface instantiated as a member of a tagged union is that union's variant record (T-P0-29), not a second
// record of its own: `Ok<number>` is the variant `ResOk` wherever it is met.
export interface Ok<T> {
  readonly _tag: "ok"
  readonly v: T
}
export interface Err {
  readonly _tag: "err"
  readonly e: string
}
export type Res = Ok<number> | Err

export function fromRes(r: Res): number {
  return r._tag === "ok" ? r.v : r.e.length
}

export function fromOk(o: Ok<number>): number {
  return o.v
}

// A type argument the body never reads does not need to map: the record does not depend on it, so it keeps the
// structural record of its fields (no name can encode an `any` argument).
export interface Tagged<T> {
  readonly n: number
}

export function phantom(t: Tagged<any>): number {
  return t.n
}

// The same with a first argument that maps (a record of its own) and a second that does not: nothing the attempt to name
// the instantiation registered is left behind.
export interface Phantom2<A, B> {
  readonly n: number
}

export function phantom2(t: Phantom2<{ readonly z: boolean }, any>): number {
  return t.n
}

// A non-generic type alias of an object type is no instantiation: it keeps its own path, wherever its type is met.
export type Point = { readonly x: number; readonly y: number }

export function px(p: Point): number {
  return p.x
}

export function origin(): Point {
  return { x: 0, y: 0 }
}

export function shifted(n: number) {
  const p: Point = { x: n, y: n }
  return p
}
