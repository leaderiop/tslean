import { describe, expect, it } from "vitest"
import type { TsirFunction, TsirModule, TsirStmt } from "@ts-lean/tsir"
import { atKnownVoids } from "../src/void-values.ts"
import { NUM, REL, VOID, call, fn, local, ret } from "./support/backward-module.ts"

/** What a function of result `void` is known to give is found over the calls of the program (T-P6-262): a value that one function of a
 * cycle gives is a value of each that returns a call of it, whichever is asked first, and a chain of calls can be longer than the stack
 * is deep. `f<i>` returns nothing or a call of others, and `any` is a parameter of type `void`: no one knows what it is. */

const range = (n: number): number[] => Array.from({ length: n }, (_, i) => i)
const gives = (...values: readonly (string | null)[]): readonly TsirStmt[] =>
  values.map((v) => ret(v === null ? null : v === "any" ? local("any", VOID) : call(v, [], VOID)))
const f = (name: string, body: readonly TsirStmt[]): TsirFunction => fn(name, [["any", VOID]], VOID, body)
/** The functions known to give `undefined`. */
const known = (functions: readonly TsirFunction[]): string[] => {
  const module = { path: REL, imports: [], types: [], functions, constants: [] } as unknown as TsirModule
  return atKnownVoids([module])[0]!.functions.filter((g) => g.result.k === "undef").map((g) => g.name).sort()
}

describe("functions that return calls of one another", () => {
  it.each([2, 3])("a cycle of %i gives undefined, unless one member gives a value, whichever is asked first", (n) => {
    const ring = (value: number | undefined): TsirFunction[] => range(n).map((i) => f(`f${i}`, gives(null, `f${(i + 1) % n}`, ...(i === value ? ["any"] : []))))
    for (const first of range(n)) {
      const turned = (fns: readonly TsirFunction[]): readonly TsirFunction[] => [...fns.slice(first), ...fns.slice(0, first)]
      expect(known(turned(ring(undefined)))).toEqual(range(n).map((i) => `f${i}`))
      for (const value of range(n)) expect([first, value, known(turned(ring(value)))]).toEqual([first, value, []])
    }
  })

  it("two cycles that share a function: the value of one is a value of those that reach it, and of no other", () => {
    const functions = [f("shared", gives("a", null)), f("a", gives("shared", "any")), f("b", gives("shared", null)), f("alone", gives("alone", null)), f("late", gives("alone"))]
    for (const order of [functions, [...functions].reverse()]) expect(known(order)).toEqual(["alone", "late"])
  })

  it("a value is one of every function that reaches it, by whichever way it was found first", () => {
    const functions = [f("asks", gives("top")), f("top", gives("a", "b")), f("a", gives("shared")), f("b", gives("shared")), f("shared", gives("any"))]
    for (const order of [functions, [...functions].reverse()]) expect(known(order)).toEqual([])
  })

  it("a call of a function of another type is no `undefined`, though that function never ends", () => {
    const never = fn("never", [], NUM, [ret(call("never", [], NUM))])
    expect(known([never, f("calls", [ret(call("never", [], NUM))])])).toEqual([])
  })

  it("a chain of 8,000 needs no stack of that depth, in either order, and its last value is a value of each", () => {
    const chain = (last: string | null): TsirFunction[] => range(8000).map((i) => f(`f${i}`, gives(i === 7999 ? last : `f${i + 1}`)))
    for (const order of [(fns: TsirFunction[]) => fns, (fns: TsirFunction[]) => fns.reverse()]) {
      expect(known(order(chain(null)))).toHaveLength(8000)
      expect(known(order(chain("any")))).toEqual([])
    }
  })
})
