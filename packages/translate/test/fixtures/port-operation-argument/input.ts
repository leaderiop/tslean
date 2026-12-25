import { Context, Effect } from "effect"

/** T-P6-240: the arguments of a port operation, each at another type than the parameter it lands at. */

export type A = { readonly _tag: "A"; readonly v: number }
export type U = A | { readonly _tag: "C"; readonly v: number }
export interface B {
  readonly v: number
}
export interface X {
  readonly v: number
  readonly z: number
}

export type Named = (u: U, ...bs: readonly B[]) => Effect.Effect<string>
export interface Port {
  readonly named: Named
  readonly flag: (first: boolean, second: boolean) => Effect.Effect<string>
  readonly uni: (u: U) => Effect.Effect<string>
  readonly wide: (b: B) => Effect.Effect<string>
  readonly maybe: (n: number | undefined) => Effect.Effect<string>
  readonly nullable: (n: number | null | undefined) => Effect.Effect<string>
  readonly list: (bs: readonly B[]) => Effect.Effect<string>
  readonly pair: (u: U, b: B) => Effect.Effect<string>
  readonly given: (f: (a: X, b: X) => number) => Effect.Effect<string>
  readonly optional: (u: U, n?: number) => Effect.Effect<string>
  readonly all: (...us: readonly U[]) => Effect.Effect<string>
  readonly after: (b: B, ...ns: readonly (number | undefined)[]) => Effect.Effect<string>
  readonly between: (u: U, n?: number, ...bs: readonly B[]) => Effect.Effect<string>
  readonly later: (e: Effect.Effect<number, string>) => Effect.Effect<string>
  readonly trailing: (n: number, o?: number | null, u?: undefined, ...ns: readonly number[]) => Effect.Effect<string>
  readonly empty: (u: void) => Effect.Effect<string>
  readonly none: () => Effect.Effect<string>
  readonly absentOp?: (u: U) => Effect.Effect<string>
  readonly maybeOp?: (u: U) => Effect.Effect<string>
  readonly voided: (n: number, u: undefined) => Effect.Effect<string>
  method(u: U): Effect.Effect<string>
}
export const PortTag = Context.Service<Port>("t/Port")

export function uniA(a: A): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.uni(a)
  })
}
export function wideX(x: X): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.wide(x)
  })
}
export function uniSame(u: U): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.uni(u)
  })
}
export function uniLiteral(v: number): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.uni({ _tag: "C", v })
  })
}
export function uniBranch(a: A, u: U, t: boolean): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.uni(t ? a : u)
  })
}
export function maybeN(n: number): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.maybe(n)
  })
}
export function maybeNone(): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.maybe(undefined)
  })
}
export function nullableN(n: number | null): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.nullable(n)
  })
}
export function listX(xs: readonly X[]): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.list(xs)
  })
}
export function pairAX(a: A, x: X): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.pair(a, x)
  })
}
export function givenFewer(k: number): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.given((a: B) => a.v + k)
  })
}
export function optionalBoth(a: A, n: number): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.optional(a, n)
  })
}
export function optionalOmitted(a: A): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.optional(a)
  })
}
export function allThree(a: A, u: U): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.all(a, u, { _tag: "C", v: 7 })
  })
}
export function allNone(): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.all()
  })
}
export function afterTwo(x: X, n: number): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.after(x, n, undefined)
  })
}
export function afterSum(v: number): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.after({ v: v * 2 }, v + 1, v - 1)
  })
}
export function betweenAll(a: A, n: number, x: X): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.between(a, n, x)
  })
}
export function betweenOmitted(a: A): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.between(a)
  })
}
export function betweenOne(a: A, n: number): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.between(a, n)
  })
}
export function laterN(n: number): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.later(Effect.succeed(n))
  })
}
export function nothing(): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.none()
  })
}
export function methodA(a: A): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.method(a)
  })
}
export function used(a: A): Effect.Effect<string, never, Port> {
  return PortTag.use((p) => p.uni(a))
}
export function flatMapped(a: A): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* Effect.flatMap(p.uni(a), (s) => p.uni({ _tag: "C", v: s.length }))
  })
}
export function optionalOperation(a: A): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    if (p.maybeOp === undefined) return "absent"
    return yield* p.maybeOp(a)
  })
}
export function absentOperation(a: A): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    if (p.absentOp === undefined) return "absent"
    return yield* p.absentOp(a)
  })
}
export function voidedN(n: number): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.voided(n, undefined)
  })
}
export function givenNamed(f: (a: B) => number): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.given(f)
  })
}
export function namedAX(a: A, x: X): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.named(a, x)
  })
}
export function flags(s: boolean, t: boolean): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.flag(s && t, !s)
  })
}
export function maybeFirst(ns: readonly number[]): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.maybe(ns[0])
  })
}
export function trailingOmitted(n: number): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.trailing(n)
  })
}
export function trailingGiven(n: number): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.trailing(n, null)
  })
}
export function emptyOmitted(): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.empty()
  })
}
function positive(n: number, name: string): Effect.Effect<number, string> {
  return Effect.gen(function* () {
    if (n > 0) return n
    return yield* Effect.fail(name)
  })
}
/** The arguments run in their order: where both fail, the failure is the first one's. */
export function inOrder(m: number, n: number): Effect.Effect<string, never, Port> {
  return Effect.catch(
    Effect.gen(function* () {
      const p = yield* PortTag
      return yield* p.after({ v: yield* positive(m, "first") }, yield* positive(n, "second"))
    }),
    (e) => Effect.succeed(e),
  )
}
