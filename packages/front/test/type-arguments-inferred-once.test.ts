import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirType } from "@ts-lean/tsir"
import { planMonomorphization } from "../src/mono.ts"
import { withProject } from "../src/project.ts"
import type { CheckerAdapter, Node, TypeRef } from "../src/tsapi.ts"
import { collectTypeDecls, createTypeMapContext, mapType } from "../src/types.ts"
import { programConfig } from "./support/program-config.ts"
import { shareChecker } from "./support/kept-checker.ts"

shareChecker()

/** T-P6-381: the type arguments of a call are inferred by comparing two types once, not once per path that leads to them. The bound is
 * on how often the inference reads a type, never on the time. */

interface Inferred {
  /** What each generic was called at, by the name of the generic: its instances, or why there is none. */
  readonly plan: Record<string, readonly Record<string, TsirType>[] | string>
  /** How often the type read most was read. */
  readonly most: number
  /** How often a candidate was compared with another. */
  readonly candidates: number
}

/** The plan of the one file `source`; the mapper reads the types through another adapter, so its reads do not count. */
function infer(source: string): Inferred {
  const dir = mkdtempSync(join(tmpdir(), "tsl-inferred-once-"))
  try {
    writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { target: "esnext", module: "nodenext", moduleResolution: "nodenext", strict: true, noUncheckedIndexedAccess: true, exactOptionalPropertyTypes: true, noEmit: true, types: [] }, include: ["input.ts"] }))
    writeFileSync(join(dir, "input.ts"), source)
    return withProject({ repoRoot: dir, tsconfig: "tsconfig.json" }, ({ adapter, sourceFiles }) => {
      const reads = new Map<number, number>()
      const counting: CheckerAdapter = new Proxy(adapter, {
        get(target, property, receiver) {
          if (property !== "typeFacts") return Reflect.get(target, property, receiver)
          return (type: TypeRef) => {
            const id = target.typeId(type)
            const n = (reads.get(id) ?? 0) + 1
            // Stops a comparison made once per path before it takes hours.
            if (n > 5000) throw new Error(`a type was read more than 5000 times: ${target.typeText(type)}`)
            reads.set(id, n)
            return target.typeFacts(type)
          }
        },
      })
      const file = sourceFiles.find((f) => f.fileName.endsWith("/input.ts"))!
      const types = createTypeMapContext({ adapter, sourceFile: file, sourceFiles, repoRoot: dir })
      collectTypeDecls(types, [file])
      let candidates = 0
      const plan = planMonomorphization({
        adapter: counting,
        sourceFiles: [file],
        cap: 10,
        relOf: () => "input.ts",
        mapArg: (_file, type, at) => {
          const mapped = mapType(types, type, at, 0)
          return "code" in mapped ? null : Object.defineProperty({ ...mapped }, "toJSON", { value: () => (candidates++, mapped) })
        },
      })
      const nameOf = (node: Node): string => (node as unknown as { readonly name: { readonly text: string } }).name.text
      return {
        plan: Object.fromEntries([
          ...[...plan.instancesByDecl].map(([node, list]) => [nameOf(node), list.map((i) => Object.fromEntries([...i.bindings].map(([k, b]) => [k, b.encoded])))]),
          ...[...plan.unresolvedByDecl].map(([node, reason]) => [nameOf(node), reason]),
        ]),
        most: Math.max(...reads.values()),
        candidates,
      }
    })
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

const range = (n: number): readonly number[] => Array.from({ length: n }, (_, i) => i)
const KINDS = ["a", "b", "c", "d"]
const NUM: TsirType = { k: "num" }
const STR: TsirType = { k: "str" }
const UNRESOLVED = "a type argument is not inferable or does not map to a verified type"

/** `n` generic tagged unions, each variant of which has two fields of the next one, and a call that is given the first. */
const chain = (n: number, fields = (next: string): string => `readonly n: T; readonly l: ${next} | undefined; readonly r: ${next} | undefined`): string => [
  ...range(n).map((i) => `type A${i}<T> = ${KINDS.map((k) => `{ readonly k: "${k}"; ${fields(`A${i + 1}<T>`)} }`).join(" | ")}`),
  `type A${n}<T> = { readonly k: "a"; readonly n: T } | { readonly k: "b" }`,
  "function pick<T>(x: A0<T>, d: T): T { return d }",
  "export const g = (x: A0<number>): number => pick(x, 1)",
].join("\n")

describe("two types are compared once, however many paths lead to them (T-P6-381)", () => {
  it("a chain of generic unions: no type is read more than 4 times as often in a chain twice as deep", () => {
    const [short, long] = [infer(chain(2)), infer(chain(4))]
    expect(short.plan).toEqual({ pick: [{ T: NUM }] })
    expect(long.plan).toEqual({ pick: [{ T: NUM }] })
    expect(long.most).toBeLessThanOrEqual(4 * short.most)
  })

  it("a parameter bound on many paths is one candidate", () => {
    const [short, long] = [2, 4].map((n) => infer(chain(n, (next) => `readonly l: ${next}; readonly n: T`)))
    expect(short!.plan).toEqual({ pick: [{ T: NUM }] })
    expect(long!.plan).toEqual({ pick: [{ T: NUM }] })
    expect(long!.candidates).toBeLessThanOrEqual(4 * short!.candidates)
  })

  it("a chain deeper than the depth bound is inferred: the parameter is bound above it", () => {
    expect(infer(chain(9)).plan).toEqual({ pick: [{ T: NUM }] })
  })
})

describe("what a comparison made again binds", () => {
  const nest = (n: number, inner: string): string => (n === 0 ? inner : `{ readonly x: ${nest(n - 1, inner)} }`)
  const inferOne = (declarations: string, parameters: string, given: string): Inferred["plan"][string] =>
    infer(`${declarations}
function pick<T>(${parameters}): T { throw new Error("") }
export const g = (${given}) => pick(x)`).plan["pick"]!

  it("a type met in two members of the actual union binds what it bound in the first", () => {
    expect(inferOne("interface P<T> { readonly v: T }", "x: { readonly k: string; readonly p: P<T> }", `x: { readonly k: "a"; readonly p: P<number> } | { readonly k: "b"; readonly p: P<number> }`)).toEqual([{ T: NUM }])
  })

  it("the same formal against another actual binds what that one has", () => {
    // The formal is compared with each member of the actual union: the first binds nothing.
    expect(inferOne("", "x: { readonly v?: T; readonly w: string }", "x: { readonly w: string } & { readonly v?: undefined } | { readonly w: string; readonly v: number }")).toEqual([{ T: NUM }])
  })

  it("a formal visited before a comparison is not visited in it: the first property decides the parameter", () => {
    // The first variant is compared with both: `v` alone would bind `T` to `string` too.
    const u = `u: { readonly k: "a"; readonly v: T } | { readonly k: "b"; readonly v: string; readonly t: T }`
    const given = u.replaceAll(": T", ": number")
    expect(inferOne("", `x: { readonly v: T; readonly ${u} }`, `x: { readonly v: number; readonly ${given} }`)).toEqual([{ T: NUM }])
    expect(inferOne("", `x: { readonly ${u} }`, `x: { readonly ${given} }`)).toBe(UNRESOLVED)
  })

  it("a comparison made where a formal had been visited is made again where it has not", () => {
    // The first variant visits `T` at `v`, so `Q<T>` binds nothing there; then it fails at `z`, below the depth bound.
    const declarations = `type Q<T> = { readonly q: T }
type U<T> = { readonly k: "a"; readonly v: T; readonly w: Q<T>; readonly z: ${nest(20, "number")} } | { readonly k: "b"; readonly w: Q<T> }`
    expect(inferOne(declarations, "x: U<T>", "x: U<number>")).toEqual([{ T: NUM }])
  })

  it("a comparison that failed below the depth bound is made again above it", () => {
    const declarations = `type Q<T> = ${nest(6, "T")}
type U<T> = { readonly k: "a"; readonly v: ${nest(10, "Q<T>")} } | { readonly k: "b"; readonly w: Q<T> }`
    expect(inferOne(declarations, "x: U<T>", "x: U<number>")).toEqual([{ T: NUM }])
  })

  it("two arguments are two comparisons: a parameter each binds to another type is no inference", () => {
    const of = (b: string): Inferred["plan"][string] => infer(`interface P<T> { readonly v: T }
function pick<T, U>(x: P<T>, y: P<U>): T { return x.v }
export const g = (x: P<number>, y: P<${b}>) => pick(x, y)`).plan["pick"]!
    expect(of("string")).toEqual([{ T: NUM, U: STR }])
    expect(of("number")).toEqual([{ T: NUM, U: NUM }])
  })
})
