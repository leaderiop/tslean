import { beforeEach, describe, expect, it } from "vitest"
import type { TsirExpr, TsirFunction, TsirStmt } from "@ts-lean/tsir"
import { extractCached, type Extraction } from "./support/extract-cache.ts"

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const REL = "packages/front/test/fixtures/lambda/input.ts"

/** T-P0-30: block-bodied lambdas in expression position lower (they were
 * TSL-E214), a callback that observes more arguments than the facade passes
 * is never lowered as the one-argument form (identifiers included), and the
 * read-only array callbacks are the facade everywhere (T-P2-22 lifted the recursion gate). Each
 * test failed before the change: see the handoff entry of T-P0-30. */
describe("T-P0-30 front-end", () => {
  let program!: Extraction["program"], outcomes!: Extraction["outcomes"]
  let module!: Extraction["program"]["modules"][number]
  beforeEach(async () => {
    ;({ program, outcomes } = await extractCached("packages/front/test/fixtures/lambda/tsconfig.json", repositoryRoot()))
    module = program.modules.find((m) => m.path === REL)!
  })
  const fnOf = (name: string): TsirFunction | undefined => module.functions.find((f) => f.name === name)
  const status = (name: string) => outcomes.find((o) => o.decl === `v:${REL}#${name}`)

  /** Every node of `value` whose `k` is one of `kinds`, depth first. */
  const nodes = (value: unknown, kinds: readonly string[]): Record<string, unknown>[] => {
    const found: Record<string, unknown>[] = []
    const walk = (v: unknown): void => {
      if (v === null || typeof v !== "object") return
      if (Array.isArray(v)) return v.forEach(walk)
      const node = v as Record<string, unknown>
      if (typeof node["k"] === "string" && kinds.includes(node["k"])) found.push(node)
      for (const key of Object.keys(node)) walk(node[key])
    }
    walk(value)
    return found
  }
  /** The callee of each array-method call of a function: the facade model of a
   * libCall, or the external of an extCall. */
  const calls = (name: string): string[] =>
    nodes(fnOf(name)?.body, ["libCall", "extCall"]).map((n) => String(n["model"] ?? n["ext"])).filter((c) => /Array/.test(c))

  describe("block-bodied lambdas", () => {
    it("lower with a statement body in map and reduce", () => {
      for (const name of ["blockMap", "blockEarly", "blockCapture", "blockReduce"]) {
        expect(status(name)?.status, name).toBe("extracted")
      }
      const map = nodes(fnOf("blockMap")?.body, ["lambda"])[0]!
      expect(Array.isArray(map["body"])).toBe(true)
      expect((map["body"] as TsirStmt[]).map((s) => s.k)).toEqual(["let", "return"])
      expect(calls("blockMap")).toEqual(["lib:es/Array#prototype.map"])
      expect(calls("blockReduce")).toEqual(["lib:es/Array#prototype.reduce"])
    })

    it("keeps an early return inside the lambda body", () => {
      const lambda = nodes(fnOf("blockEarly")?.body, ["lambda"])[0]!
      const body = lambda["body"] as TsirStmt[]
      expect(body.map((s) => s.k)).toEqual(["if", "return"])
      // The function itself ends with the single return of the map call.
      expect(fnOf("blockEarly")?.body.map((s) => s.k)).toEqual(["return"])
    })

    it("records the captured local of a block lambda", () => {
      const lambda = nodes(fnOf("blockCapture")?.body, ["lambda"])[0]!
      expect(lambda["captures"]).toEqual(["l:k"])
    })

    it("refuses a lambda that assigns a captured local (TSL-E302), never a stale snapshot", () => {
      expect(status("blockMutatesCapture")).toMatchObject({ status: "refused", codes: ["TSL-E302"] })
      const diagnostic = program.diagnostics.find((d) => d.code === "TSL-E302")
      expect(diagnostic?.message).toContain('"n"')
    })

    it("refuses a write through a captured object and through the lambda's own parameter, refuses one to the lambda's own local (an interior assignment, TSL-E314)", () => {
      expect(status("blockWritesCapturedField")).toMatchObject({ status: "refused", codes: ["TSL-E302"] })
      expect(status("blockWritesParamField")).toMatchObject({ status: "refused", codes: ["TSL-E230"] })
      // A write to the lambda's own `const` local is an interior assignment: Lean rejects the rebinding of a
      // `const` (loud) and a `let` would keep a stale alias, so TSL-E314 refuses it (T-P0-47 review).
      expect(status("blockWritesOwnLocal")).toMatchObject({ status: "refused", codes: ["TSL-E314"] })
    })

    it("refuses a lambda that assigns its own parameter with the statement it cannot model, not a wrong value", () => {
      // Parameters are immutable Lean binders in the emitted lambda; a write to
      // one is refused rather than silently shadowed.
      expect(status("blockAssignsParam")?.status).toBe("refused")
    })
  })

  describe("callback shape of identifiers (review finding of T-P0-29)", () => {
    it("lowers a one-parameter identifier callback as the facade form", () => {
      expect(calls("mapOne")).toEqual(["lib:es/Array#prototype.map"])
      expect(calls("reducePair")).toEqual(["lib:es/Array#prototype.reduce"])
    })

    // T-P2-30: a callback declaring `(value, index)` (`reduce`: `(acc, value,
    // index)`) with the index typed `number` is the index-passing facade form
    // (the translator picks `mapIdxM`/`reduceIdxM` by the callback's arity).
    it.each(["mapTwo", "mapLiteralTwo"])("%s is the index-passing facade form", (name) => {
      expect(status(name)?.status).toBe("extracted")
      expect(calls(name)).toEqual(["lib:es/Array#prototype.map"])
    })

    it.each(["reduceTriple", "reduceLiteralTriple"])("%s is the index-passing facade form", (name) => {
      expect(calls(name)).toEqual(["lib:es/Array#prototype.reduce"])
    })

    // An optional index is `number | undefined`, not the index the row passes.
    it("mapOptional is the opaque external, never the one-argument form", () => {
      expect(status("mapOptional")?.status).toBe("extracted")
      expect(calls("mapOptional")).toEqual(["x:es/Array#prototype.map"])
    })

    it("mapNone is the one-argument form: JavaScript drops the element that the function does not declare (T-P6-261)", () => {
      expect(status("mapNone")?.status).toBe("extracted")
      expect(calls("mapNone")).toEqual(["lib:es/Array#prototype.map"])
    })

    // A function declared with a rest parameter is one flagged list parameter (`tsir/0.6`, T-CHK-25): `xs.map(restArgs)` extracts, with the
    // function type carrying the flag. `restArgs(...a: number[])` is ill-typed against `map`'s (value, index, array) callback (the array
    // argument is no number), and the translator refuses the program by `TSL-E512` (no conversion from the list element to the array), so
    // nothing is guessed. An inline rest lambda is judged the same way (rest-params.test.ts).
    it("mapRest (a rest-parameter callback declaration handed to map) is extracted; its function type carries the rest flag", () => {
      expect(status("mapRest")?.status).toBe("extracted")
    })

    it("a rest-parameter literal is refused (its rest tuple would be one tuple-typed parameter, T-CHK-06), never lowered", () => {
      expect(status("mapLiteralRest")?.status).toBe("refused")
    })

    it.each(["reduceNoInit"])(
      "%s (no initial value) is the opaque external",
      (name) => {
        expect(calls(name)).toEqual(["x:es/Array#prototype.reduce"])
      },
    )
  })

  // T-P2-22 removed the recursion gate: the read-only array callback methods
  // lower to the monadic facade in EVERY function, so a recursive function, a
  // function that only mentions its own name in a comment or string, and one
  // that calls another local all lower the same way (before, only the first two
  // shapes of the T-P0-30 gate were the facade).
  describe("read-only array callbacks are the facade in every function", () => {
    it("a call or a reference to the function itself", () => {
      expect(calls("callRecursive")).toEqual(["lib:es/Array#prototype.flat", "lib:es/ReadonlyArray#prototype.map"])
      expect(calls("referenceRecursive")).toEqual(["lib:es/ReadonlyArray#prototype.map"])
    })

    it("the function's name in a comment or a string is irrelevant", () => {
      expect(calls("commentOnly")).toEqual(["lib:es/ReadonlyArray#prototype.map"])
    })

    it("a call to another local is irrelevant", () => {
      expect(calls("shadowedName")).toEqual(["lib:es/ReadonlyArray#prototype.map"])
    })
  })

  describe("the registered Array rows", () => {
    it("lowers the shapes the facade models", () => {
      expect(calls("sliceTwo")).toEqual(["lib:es/Array#prototype.slice"])
      expect(calls("sliceOne")).toEqual(["lib:es/Array#prototype.slice"])
      expect(calls("sliceNone")).toEqual(["lib:es/Array#prototype.slice"])
      expect(calls("concatArrays")).toEqual(["lib:es/Array#prototype.concat"])
      expect(calls("includesNum")).toEqual(["lib:es/Array#prototype.includes"])
      expect(calls("indexOfNum")).toEqual(["lib:es/Array#prototype.indexOf"])
    })

    it("keeps every other shape the opaque external", () => {
      expect(calls("concatElement")).toEqual(["x:es/Array#prototype.concat"])
      expect(calls("includesFrom")).toEqual(["x:es/Array#prototype.includes"])
      expect(calls("includesStr")).toEqual(["x:es/Array#prototype.includes"])
      expect(calls("joinNums")).toEqual(["x:es/Array#prototype.join"])
    })
  })
  describe("thrown types and catches through block-bodied lambdas", () => {
    it("a throw inside a lambda body is one of the enclosing function's thrown types", () => {
      expect(fnOf("lambdaThrower")?.throws).toEqual({ k: "lit", value: "neg" })
      expect(fnOf("lambdaCalm")?.throws).toBeNull()
      // a callee called from a lambda body propagates through the call graph like any other call
      expect(fnOf("lambdaCallsThrower")?.throws).toEqual({ k: "lit", value: "boom" })
    })

    it("a catch inside a lambda body over an unknown-thrown union is refused (TSL-E239), like any other catch", () => {
      expect(fnOf("lambdaSwallower")).toBeUndefined()
      expect(program.diagnostics.find((d) => d.code === "TSL-E239" && d.message.includes("lambdaSwallower"))).toBeDefined()
    })
  })
})
