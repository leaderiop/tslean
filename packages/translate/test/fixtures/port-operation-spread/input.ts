import { Context, Effect } from "effect"

/** T-P6-249: spread arguments of a port operation, packed into the list of its rest parameter. */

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
export type Numbers = readonly number[]
export interface Port {
  readonly all: (...ns: readonly number[]) => Effect.Effect<string>
  readonly after: (b: B, ...ns: readonly number[]) => Effect.Effect<string>
  readonly between: (n: number, o?: number | null, u?: undefined, ...bs: readonly B[]) => Effect.Effect<string>
  readonly voided: (u: void, ...ns: readonly number[]) => Effect.Effect<string>
  readonly unions: (...us: readonly U[]) => Effect.Effect<string>
  readonly maybes: (...ns: readonly (number | undefined)[]) => Effect.Effect<string>
  readonly lists: (...ls: readonly (readonly B[])[]) => Effect.Effect<string>
  readonly mutable: (...bs: B[]) => Effect.Effect<string>
  readonly aliased: (...ns: Numbers) => Effect.Effect<string>
  readonly named: Named
  readonly texts: (...ts: readonly string[]) => Effect.Effect<string>
  readonly maybeOp?: (...ns: readonly number[]) => Effect.Effect<string>
  method(...ns: readonly number[]): Effect.Effect<string>
}
export const PortTag = Context.Service<Port>("t/Spread")

export function alone(ns: readonly number[]): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.all(...ns)
  })
}
export function afterFixed(x: X, ns: readonly number[]): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.after(x, ...ns)
  })
}
export function spreadFirst(ns: readonly number[]): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.all(...ns, 7)
  })
}
export function spreadBetween(m: number, ns: readonly number[]): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.all(m, ...ns, m + 1)
  })
}
export function spreadTwice(ns: readonly number[], ms: readonly number[]): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.all(...ns, ...ms, ...ns)
  })
}
export function spreadLiteral(n: number): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.all(...[n, n * 2])
  })
}
export function spreadComputed(ns: readonly number[]): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.all(...ns.map((n) => n + 1))
  })
}
export function betweenAll(xs: readonly X[]): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.between(1, 2, undefined, ...xs)
  })
}
export function betweenNull(n: number, x: X): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.between(n, null, undefined, x)
  })
}
export function betweenOmitted(n: number): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.between(n)
  })
}
export function voidedGiven(ns: readonly number[]): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.voided(undefined, ...ns)
  })
}
export function voidedOmitted(): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.voided()
  })
}
export function variants(as: readonly A[], u: U): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.unions(u, ...as)
  })
}
export function records(xs: readonly X[], b: B): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.named({ _tag: "C", v: 1 }, ...xs, b)
  })
}
export function options(ns: readonly number[]): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.maybes(undefined, ...ns)
  })
}
export function fromSet(ns: ReadonlySet<number>): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.all(1, ...ns)
  })
}
export function fromText(s: string): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.texts(...s)
  })
}
export function textAfter(s: string, t: string): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.texts(t, ...s)
  })
}
export function listOfLists(xss: readonly (readonly X[])[], bs: readonly B[]): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.lists(bs, ...xss)
  })
}
export function mutableList(xs: X[]): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.mutable(...xs)
  })
}
export function aliasedList(ns: Numbers): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.aliased(...ns)
  })
}
export function methodSpread(ns: readonly number[]): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.method(...ns)
  })
}
export function optionalOperation(ns: readonly number[]): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    if (p.maybeOp === undefined) return "absent"
    return yield* p.maybeOp(...ns)
  })
}
export function used(ns: readonly number[]): Effect.Effect<string, never, Port> {
  return PortTag.use((p) => p.all(...ns))
}
function positive(n: number, name: string): Effect.Effect<number, string> {
  return Effect.gen(function* () {
    if (n > 0) return n
    return yield* Effect.fail(name)
  })
}
/** The arguments run in their order, the items of the list among them. */
export function inOrder(m: number, n: number, ns: readonly number[]): Effect.Effect<string, never, Port> {
  return Effect.catch(
    Effect.gen(function* () {
      const p = yield* PortTag
      return yield* p.after({ v: yield* positive(m, "first") }, ...ns, yield* positive(n, "second"))
    }),
    (e) => Effect.succeed(e),
  )
}
