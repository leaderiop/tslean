import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { Checker } from "typescript/unstable/sync"
import { afterAll, afterEach, describe, expect, it } from "vitest"
import { SyntaxKind } from "../src/tsapi.ts"
import type { Node } from "../src/tsapi.ts"
import { collectTypeDecls, createTypeMapContext, withDetachedMapper } from "../src/types.ts"
import { type LowerContext } from "../src/lower/context.ts"
import { makeLowerContext } from "../src/lower/lowerers.ts"
import type { Diagnostic, TsirType } from "@ts-lean/tsir"
import { lowerOpaqueCall, relateArgument, type Relation } from "../src/lower/call-flows.ts"
import { libraryRegistry } from "../src/registry/index.ts"
import { withProject } from "../src/project.ts"
import { closeKeptChecker, onKeptChecker } from "./support/kept-checker.ts"
import { extractProgram } from "../src/extract.ts"

/** The relation, through its one entry point (T-FLOW-08): the refusal of an opaque call over `node`, or undefined. */
function libraryCallFlowRefusal(ctx: LowerContext, node: Node, callee: string): Diagnostic | undefined {
  const built = lowerOpaqueCall(ctx, { call: node }, { libCall: { model: "pkg:test/probe#call" as never, form: null, receiver: null, args: [], type: { k: "prim", name: "number" } as never } }, node, callee)
  return "code" in built ? built : undefined
}

/** The function type the mapper gives an argument with a rest parameter (`(a: string, ...rest: E[]) => R`): the list as its last parameter and
 * the rest flag (`tsir/0.6`, T-CHK-25; T-CHK-24 refused the type while TSIR had no flag). These relation pins hand it in by hand to pin the
 * relation's own reading of a rest argument; the program-level outcomes are pinned in `rest-function-types.test.ts`. */
const restArgument = (elem: TsirType, result: TsirType = { k: "str" }): TsirType =>
  ({ k: "fn", params: [{ k: "str" }, { k: "array", elem, readonly: true }], result, throws: null, rest: true }) as unknown as TsirType
const LEN = { k: "ref", decl: "t:packages/front/test/fixtures/call-flows/input.ts#Len" } as unknown as TsirType

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

interface Fixture {
  readonly ctx: LowerContext
  /** The first call or `new` below the declaration `name` of input.ts. */
  readonly callOf: (name: string) => Node
  /** The relation of argument `index` of the first call below `name` to the parameter type of its resolved signature. */
  readonly relationOf: (name: string, index?: number, argMapped?: TsirType, reads?: Partial<LowerContext["adapter"]>) => Relation
}

afterAll(closeKeptChecker)
async function callFlowsFixture<A>(use: (fixture: Fixture) => A): Promise<A> {
  const registry = await libraryRegistry
  return onKeptChecker(() => withProject(
    { repoRoot: repositoryRoot(), tsconfig: "packages/front/test/fixtures/call-flows/tsconfig.json" },
    ({ adapter, program, sourceFiles }) => {
      const sourceFile = sourceFiles.find((file) => file.fileName.endsWith("/fixtures/call-flows/input.ts"))
      if (sourceFile === undefined) throw new Error("fixture input.ts not found")
      const types = createTypeMapContext({ adapter, sourceFile, sourceFiles, repoRoot: repositoryRoot() })
      collectTypeDecls(types, sourceFiles)
      const ctx = makeLowerContext({
        adapter,
        program,
        sf: sourceFile,
        sourceFiles,
        repoRoot: repositoryRoot(),
        declIds: new Set<`v:${string}#${string}`>(),
        diagnostics: [],
        assumptions: [],
        registry,
        types,
      })
      const callOf = (name: string): Node => {
        let declaration: Node | undefined
        sourceFile.forEachChild(function visit(node: Node) {
          if (declaration !== undefined) return
          if ((node.kind === SyntaxKind.VariableDeclaration || node.kind === SyntaxKind.FunctionDeclaration) && (node as unknown as { name: { text?: string } }).name.text === name) declaration = node
          else node.forEachChild(visit)
        })
        if (declaration === undefined) throw new Error(`declaration ${name} not found`)
        let call: Node | undefined
        declaration.forEachChild(function visit(node: Node) {
          if (call !== undefined) return
          if (node.kind === SyntaxKind.CallExpression || node.kind === SyntaxKind.NewExpression) call = node
          else node.forEachChild(visit)
        })
        if (call === undefined) throw new Error(`no call in ${name}`)
        return call
      }
      const relationOf = (name: string, index = 0, supplied?: TsirType, reads: Partial<LowerContext["adapter"]> = {}): Relation => {
        const call = callOf(name)
        const argument = (call as unknown as { arguments: readonly Node[] }).arguments[index] as Node
        const signature = adapter.resolvedSignature(call)
        return withDetachedMapper(types, (scratch) => {
          const arg = adapter.typeAt(argument)
          const param = signature === undefined ? undefined : adapter.parameterType(signature, index)
          if (arg === undefined || param === undefined) throw new Error(`${name}: argument ${index + 1} has no checker type`)
          // An argument the mapper does not map is related by its checker type (T-FLOW-33): `argMapped` is then undefined.
          const argMapped = supplied ?? scratch.map(arg, argument)
          return relateArgument({ ...adapter, ...reads }, types, scratch, arg, argMapped, param, argument)
        })
      }
      return use({ ctx, callOf, relationOf })
    },
  ))
}

describe("libraryCallFlowRefusal (T-P3-15)", () => {
  it.each([
    ["fromCallback", "Array.from", "xss", "argument 1 of Array.from (number[][]) into its parameter type Len at `[]`: the value there is an array"],
    ["arrayOf", "Array.of", "xs", "argument 1 of Array.of (number[]) into its parameter type Len: the value there is an array"],
    ["fill", "fill", "xs", "argument 1 of fill (number[]) into its parameter type Len: the value there is an array"],
    ["mapSet", "set", "xs", "argument 2 of set (number[]) into its parameter type Len: the value there is an array"],
    ["fromString", "Array.from", "s", "argument 1 of Array.from (string) into its parameter type Len at `[]`: the value there is a string"],
    ["fromMapCallback", "Array.from", "m", "argument 1 of Array.from (Map<string, number>) into its parameter type Len at `[]`: the value there is an array"],
    ["mapFromMap", "Map", "m", "argument 1 of Map (Map<string, number[]>) into its parameter type [string, Len] at `[].[]`: the value there is an array"],
    ["values", "Object.values", "{ field: xs }", "argument 1 of Object.values (RecordField-<digest>) into its parameter type Len at `field`: the value there is an array"],
    ["replaceCallback", "replace", "(m: Len) => `${({ ...m }).length}`", "argument 2 of replace ((Len) => string) into its parameter type Len at `(param 1)`: the value there is a string"],
  ])("%s is refused with TSL-E305, located at the argument", async (name, callee, argument, flow) => {
    await callFlowsFixture(({ ctx, callOf }) => {
      const found = libraryCallFlowRefusal(ctx, callOf(name), callee)
      expect(found, name).toBeDefined()
      expect(found?.code).toBe("TSL-E305")
      // An anonymous record's name ends in the digest of its structural identity (T-CHK-11).
      const expected = `structural flow of ${flow}, not an object record`.replaceAll(/[.*+?^${}()|[\]\\]/g, "\\$&").replace("<digest>", "[0-9a-f]{12}")
      expect(found?.message).toMatch(new RegExp(expected))
      // Located at the argument, not at the call.
      expect(found === undefined ? undefined : ctx.sf.text.slice(found.span.start, found.span.end)).toBe(argument)
      // The refusal is recorded in the context's sink, once.
      expect(ctx.diagnostics.filter((d) => d.code === "TSL-E305")).toHaveLength(1)
    })
  })

  it.each([
    ["okFromCallback", "Array.from"],
    ["okArrayOf", "Array.of"],
    ["okFill", "fill"],
    ["okMapSet", "set"],
    ["okFromString", "Array.from"],
    ["okFromMapCallback", "Array.from"],
    ["okMapFromMap", "Map"],
    ["okValues", "Object.values"],
    ["okReplaceCallback", "replace"],
  ])("%s, the same callee with record-typed arguments, is accepted", async (name, callee) => {
    await callFlowsFixture(({ ctx, callOf }) => {
      expect(libraryCallFlowRefusal(ctx, callOf(name), callee), name).toBeUndefined()
      expect(ctx.diagnostics).toEqual([])
    })
  })

  it("a call with no arguments is accepted", async () => {
    await callFlowsFixture(({ ctx, callOf }) => {
      expect(libraryCallFlowRefusal(ctx, callOf("noArguments"), "Map")).toBeUndefined()
      expect(libraryCallFlowRefusal(ctx, callOf("noArgumentCall"), "Math.random")).toBeUndefined()
    })
  })

  it("a parameter type that names an element container but is no type reference returns a result, not a throw", async () => {
    await callFlowsFixture(({ ctx, callOf }) => {
      // `typeArguments` of the user `Iterator` meets a non-reference handle (a native panic the
      // adapter contains): the element is unknown, so there is no flow to refuse.
      const call = callOf("nonReferenceContainer")
      expect(() => libraryCallFlowRefusal(ctx, call, "takesIterator")).not.toThrow()
      expect(libraryCallFlowRefusal(ctx, call, "takesIterator")).toBeUndefined()
      expect(ctx.diagnostics).toEqual([])
    })
  })

  describe("checker panics (T-CHK-04)", () => {
    // The adapter contains a native panic; the walk must not read it as "nothing to relate".
    // The raw checker is not reachable through the adapter, so the panic is injected on the
    // native `Checker` class every instance shares, and restored after each test.
    const restores: Array<() => void> = []
    afterEach(() => {
      for (const restore of restores.splice(0)) restore()
    })
    const panicking = (_ctx: LowerContext, method: "isTypeAssignableTo" | "getSignaturesOfType", when: (...args: never[]) => boolean) => {
      const checker = Checker.prototype as unknown as Record<string, (...args: unknown[]) => unknown>
      const original = checker[method]!
      checker[method] = function (this: unknown, ...args: unknown[]) {
        if (when(...(args as never[]))) throw new Error("injected checker panic")
        return original.apply(this, args)
      }
      restores.push(() => {
        checker[method] = original
      })
    }

    it("the union case: no panic, the one assignable constituent is the candidate and the call is refused", async () => {
      await callFlowsFixture(({ ctx, callOf }) => {
        expect(libraryCallFlowRefusal(ctx, callOf("unionParam"), "Array.of")?.code).toBe("TSL-E305")
      })
    })

    it("a panic on the assignability of a constituent fails loudly (a wrongly kept candidate would lose the refusal)", async () => {
      await callFlowsFixture(({ ctx, callOf }) => {
        panicking(ctx, "isTypeAssignableTo", (_source, target) => ctx.adapter.typeText(target as never) === "Len")
        expect(() => libraryCallFlowRefusal(ctx, callOf("unionParam"), "Array.of")).toThrow(/checker panicked/)
      })
    })

    it("a panic reading a function parameter's call signature fails loudly instead of accepting", async () => {
      await callFlowsFixture(({ ctx, callOf }) => {
        const call = callOf("replaceCallback")
        expect(libraryCallFlowRefusal(ctx, call, "replace")?.code).toBe("TSL-E305")
        ctx.diagnostics.length = 0
        // `String#replace`'s second parameter (a function type with an `any` rest) is walked by its call signature.
        panicking(ctx, "getSignaturesOfType", (type) => ctx.adapter.typeText(type as never).includes("substring: string"))
        expect(() => libraryCallFlowRefusal(ctx, call, "replace")).toThrow(/checker panicked/)
      })
    })
  })
})

describe("relateArgument: the rule table (T-FLOW-11, spec 007 §6)", () => {
  // Every probe is a user `declare function` whose parameter type is the one under test; the argument is a
  // non-record value (an array: structurally a `Len`) unless the name starts with `ok`.
  it.each([
    ["R1", "okArrayOf", 0],
    ["R2", "okUnionParam", 0],
    ["R3", "okBothIterable", 0],
    ["R4", "okIterableParam", 0],
    ["R5", "okTuple", 0],
    ["R5", "okMixedTupleShort", 0],
    ["R6", "okReplaceCallback", 1],
    ["R6", "okCallableResult", 0],
    ["R6", "callableParam", 0],
    ["R7", "okIndexedParam", 0],
    ["R8", "vacuousAny", 0],
    ["R8", "vacuousUnknown", 0],
    ["R9a", "genericRecordArg", 0],
    ["R8", "rawTemplate", 0],
    ["R8", "objectScalar", 0],
    ["R8", "intersectionScalar", 0],
    ["R2", "unionWithRelated", 0],
    ["R6", "flatMapRecords", 0],
  ] as const)("%s relates %s (argument %#) with no flow", async (rule, name, index) => {
    await callFlowsFixture(({ relationOf }) => {
      expect(relationOf(name, index)).toEqual({ k: "related", rule })
    })
  })

  it.each([
    ["R1", "arrayOf", 0, "", "an array"],
    ["R1", "mapSet", 1, "", "an array"],
    ["R2", "unionParam", 0, "", "an array"],
    ["R3", "bothIterable", 0, "[]", "an array"],
    ["R3", "intersectionIterable", 0, "[]", "an array"],
    ["R4", "iterableParam", 0, "[]", "an array"],
    ["R4", "iterableOfSet", 0, "[]", "an array"],
    ["R4", "fromString", 0, "[]", "a string"],
    ["R4", "mapFromMap", 0, "[].[]", "an array"],
    ["R5", "mixedTupleRequired", 0, "[]", "an array"],
    ["R5", "mixedTupleRest", 0, "[]", "an array"],
    ["R5", "variadicFlow", 0, "[].[]", "an array"],
    ["R6", "replaceCallback", 1, "(param 1)", "a string"],
    ["R6", "callableResult", 0, "(result)", "an array"],
    ["R6", "flatMapFlow", 0, "(result)", "an array"],
    ["R7", "indexedParam", 0, "a", "an array"],
    ["R7", "values", 0, "field", "an array"],
    ["R5", "mixedTupleRestLater", 0, "[]", "an array"],
    ["R5", "deepestTuple", 0, "[].[].[].[].[].[].[].[]", "an array"],
    ["R5", "deepTuple", 0, "[].[].[].[].[].[].[].[].[]", "an array"],
    ["R4", "fromLiteral", 0, "[]", "a string"],
    ["R4", "arrayLikeArgument", 0, "[]", "an array"],
    ["R4", "enumArgument", 0, "[]", "a string"],
    ["R4", "constantItem", 0, "[]", "a string"],
    ["R7", "constantIndexed", 0, "a", "a string"],
    ["R7", "constantBesideIdx", 0, "a", "a string"],
  ] as const)("%s refuses %s (argument %#) as a flow at `%s`", async (_rule, name, index, path, kind) => {
    await callFlowsFixture(({ relationOf }) => {
      const found = relationOf(name, index)
      expect(found.k, name).toBe("flow")
      expect(found.k === "flow" ? { path: found.path, kind: found.kind } : found).toEqual({ path, kind })
    })
  })

  it.each([
    ["genericParam", "type parameter", "T"],
    ["mappedParam", "mapped type", "{ readonly [K in keyof T]: Len; }"],
    ["conditionalParam", "conditional type", "T extends string ? Len : number"],
    ["genericWrappedArg", "mapped type", "{ readonly [K in keyof T]: Len; }"],
    ["pairResidual", "type parameter", "T"],
    ["callableAnyParam", "callback argument type the mapper refuses", "any"],
    ["objectWithRecord", "object type the mapper refuses", "{ readonly inner: Len; readonly meta?: any; }"],
    ["objectWithUnion", "object type the mapper refuses", "{ readonly a: string | Len; readonly meta?: any; }"],
    ["objectWithCallable", "object type the mapper refuses", "{ readonly f: () => Len; readonly meta?: any; }"],
    ["nestedIndexed", "object type the mapper refuses", "{ readonly q: { readonly [k: string]: Len; readonly meta?: any; }; readonly meta?: any; }"],
    ["intersectionRecord", "object type the mapper refuses", "{ readonly p: ReadonlyArray<Len> & { readonly meta?: any; }; readonly meta?: any; }"],
    ["callableObject", "object type the mapper refuses", "(n: number, ...rest: any[]) => Len"],
    ["intersectionResidual", "type parameter", "T"],
    ["callableUnmappedResult", "type parameter", "T"],
    ["indexedUnmapped", "type parameter", "T"],
    ["genericUnionArg", "mapped type", "{ readonly [K in keyof T]: Len; }"],
  ] as const)("R9 (b): %s is a residual (%s) the caller refuses", async (name, kind, typeText) => {
    await callFlowsFixture(({ relationOf }) => {
      expect(relationOf(name)).toEqual({ k: "residual", kind, typeText })
    })
  })

  it("an argument whose TSIR type does not say what it supplies: the elements come from its checker type, else are unknown", async () => {
    await callFlowsFixture(({ relationOf }) => {
      const unknown: TsirType = { k: "bool" }
      // `ReadonlyArray<ReadonlyArray<number>>` names its element: arrays land at `Len`.
      expect(relationOf("iterableParam", 0, unknown)).toMatchObject({ k: "flow", path: "[]", kind: "an array" })
      expect(relationOf("okIterableParam", 0, unknown)).toEqual({ k: "related", rule: "R4" })
      // An enum names no catalogue container: its elements are unknown, so they relate only to a type holding no record.
      expect(relationOf("recordsOfEnum", 0, unknown)).toEqual({ k: "residual", kind: "iterable-like type whose argument supplies unknown elements", typeText: "Iterable<Len>" })
      expect(relationOf("charsOfEnum", 0, unknown)).toEqual({ k: "related", rule: "R4" })
      // Mapped and holding no record (`readonly number[]`): nothing to land at. Holding one through an option: residual.
      expect(relationOf("arraysOfEnum", 0, unknown)).toEqual({ k: "related", rule: "R4" })
      expect(relationOf("optionalLensOfEnum", 0, unknown)).toMatchObject({ k: "residual" })
      // Through a tuple, a Map or a library value the element holds a record or may hold one.
      for (const name of ["entriesOfEnum", "mapsOfEnum", "datesOfEnum", "shapesOfEnum"]) expect(relationOf(name, 0, unknown), name).toMatchObject({ k: "residual", kind: "iterable-like type whose argument supplies unknown elements" })
      // A tuple parameter likewise.
      expect(relationOf("okMixedTupleShort", 0, unknown)).toEqual({ k: "residual", kind: "tuple type whose argument supplies unknown elements", typeText: "readonly [Len, any?, ...Len[]]" })
      expect(relationOf("scalarTuple", 0, unknown)).toEqual({ k: "related", rule: "R5" })
    })
  })

  it("a string enum member supplies its characters to an iterable-like parameter", async () => {
    await callFlowsFixture(({ relationOf }) => {
      expect(relationOf("recordsOfEnum")).toMatchObject({ k: "flow", path: "[]", kind: "a string" })
      expect(relationOf("charsOfEnum")).toEqual({ k: "related", rule: "R4" })
    })
  })

  it("R9 (a) needs EVERY value of the argument to be a record: one number at depth makes it residual (b)", async () => {
    await callFlowsFixture(({ relationOf }) => {
      // `Chain` is records and `undefined` only; `Wrapper`'s record holds a `length: number`.
      expect(relationOf("genericRecordArg").k).toBe("related")
      expect(relationOf("genericWrappedArg").k).toBe("residual")
    })
  })

  it("every probe of the fixture gets a relation: there is no silent outcome", async () => {
    const names = [
      "fromCallback", "arrayOf", "fill", "mapSet", "fromString", "fromMapCallback", "mapFromMap", "values", "replaceCallback",
      "okFromCallback", "okArrayOf", "okFill", "okMapSet", "okFromString", "okMapFromMap", "okValues", "okReplaceCallback",
      "nonReferenceContainer", "unionParam", "intersectionParam", "intersectionIterable", "tupleParam", "tupleRest", "okTuple", "okTupleShort",
      "vacuousNumber", "vacuousAny", "vacuousUnknown", "vacuousPrimitives", "genericParam", "mappedParam", "conditionalParam", "genericRecordArg",
      "genericWrappedArg", "variadicFlow", "scalarTuple", "deepestTuple", "rawTemplate", "objectScalar", "objectWithRecord", "objectWithUnion", "objectWithCallable", "intersectionScalar", "intersectionRecord", "nestedIndexed", "charsOfEnum", "recordsOfEnum", "mixedTupleRequired", "mixedTupleRest", "okMixedTuple", "okMixedTupleShort", "pairResidual", "okUnionParam",
      "okIntersectionIterable", "iterableParam", "okIterableParam", "iterableOfSet", "okBothIterable", "bothIterable", "indexedParam", "okIndexedParam",
      "callableResult", "okCallableResult", "callableParam", "callableAnyParam", "flatMapRecords", "flatMapFlow",
    ]
    await callFlowsFixture(({ relationOf }) => {
      for (const name of names) {
        const arguments_ = name === "mapSet" ? [0, 1] : name === "replaceCallback" || name === "okReplaceCallback" ? [0, 1] : [0]
        for (const index of arguments_) expect(["related", "flow", "residual"], `${name}#${index}`).toContain(relationOf(name, index).k)
      }
    })
  })

  it("an erased element container name that is no catalogue reference falls through to the index rule", async () => {
    await callFlowsFixture(({ relationOf }) => {
      // A user `Iterator` keyed by `symbol`: `libTypeFacts` knows the name but `typeArguments` of a non-reference is undefined.
      expect(relationOf("nonReferenceContainer")).toEqual({ k: "related", rule: "R7" })
    })
  })

  it("vacuousNumber: a mappable primitive parameter is R1, not R8", async () => {
    await callFlowsFixture(({ relationOf }) => {
      expect(relationOf("vacuousNumber")).toEqual({ k: "related", rule: "R1" })
      expect(relationOf("vacuousPrimitives")).toEqual({ k: "related", rule: "R2" })
    })
  })
})

describe("the residual outcomes through lowerOpaqueCall (T-FLOW-11)", () => {
  it.each([
    ["genericParam", "takesT", "xs", "T", "type parameter"],
    ["mappedParam", "takesMapped", "xs", "{ readonly [K in keyof T]: Len; }", "mapped type"],
    ["conditionalParam", "takesConditional", "xs", "T extends string ? Len : number", "conditional type"],
    ["genericWrappedArg", "takesMapped", "w", "{ readonly [K in keyof T]: Len; }", "mapped type"],
  ])("(b) %s is refused with TSL-E305 at the argument, with the pinned message", async (name, callee, argument, typeText, kind) => {
    await callFlowsFixture(({ ctx, callOf }) => {
      const found = libraryCallFlowRefusal(ctx, callOf(name), callee)
      expect(found?.code).toBe("TSL-E305")
      expect(found?.message).toContain(`the parameter type \`${typeText}\` of ${callee} (a ${kind}) cannot be related to argument 1: a non-record value could land at a declared record there (spec 007 §6)`)
      expect(found === undefined ? undefined : ctx.sf.text.slice(found.span.start, found.span.end)).toBe(argument)
      expect(ctx.diagnostics.filter((d) => d.code === "TSL-E305")).toHaveLength(1)
    })
  })

  it("(a) an argument that holds no non-record value at any depth is accepted at an unrelatable parameter", async () => {
    await callFlowsFixture(({ ctx, callOf }) => {
      expect(libraryCallFlowRefusal(ctx, callOf("genericRecordArg"), "takesMapped")).toBeUndefined()
      expect(ctx.diagnostics).toEqual([])
    })
  })

  it.each([
    ["vacuousNumber"],
    ["vacuousAny"],
    ["vacuousUnknown"],
    ["vacuousPrimitives"],
    ["okTuple"],
    ["okMixedTupleShort"],
    ["okIterableParam"],
    ["okBothIterable"],
    ["okIndexedParam"],
    ["okCallableResult"],
    ["callableParam"],
  ])("%s is accepted: a named rule relates it", async (name) => {
    await callFlowsFixture(({ ctx, callOf }) => {
      expect(libraryCallFlowRefusal(ctx, callOf(name), "callee"), name).toBeUndefined()
    })
  })

  it.each([
    ["callableAnyParam", "any", "callback argument type the mapper refuses"],
    ["pairResidual", "T", "type parameter"],
  ])("%s: a nested residual refuses the call", async (name, typeText, kind) => {
    await callFlowsFixture(({ ctx, callOf }) => {
      const found = libraryCallFlowRefusal(ctx, callOf(name), "callee")
      expect(found?.message).toContain(`the parameter type \`${typeText}\` of callee (a ${kind})`)
    })
  })
})

describe("review round 1 of T-FLOW-11", () => {
  const callback = "callback argument type the mapper refuses"

  describe("F1: a value the callee passes that the mapper does not take reaches a record at any depth of the function's parameter", () => {
    it.each([
      ["reviverArray", 1, "any", "JSON.parse", "(_k: string, v: ReadonlyArray<Len>) => v"],
      ["reviverMap", 1, "any", "JSON.parse", "(_k: string, v: ReadonlyMap<string, Len>) => v"],
      ["reviverSet", 1, "any", "JSON.parse", "(_k: string, v: ReadonlySet<Len>) => v"],
      ["reviverTuple", 1, "any", "JSON.parse", "(_k: string, v: readonly [Len, Len]) => v"],
      ["reviverOption", 1, "any", "JSON.parse", "(_k: string, v: Len | undefined) => v"],
      ["reviverRecord", 1, "any", "JSON.parse", "(_k: string, v: Len) => v"],
      ["replaceArray", 1, "any", "replace", "(m: string, _p1: ReadonlyArray<Len>) => m"],
      ["anyPassedArray", 0, "any", "takesAnyFn", "(_l: ReadonlyArray<Len>) => undefined"],
      ["unknownPassedArray", 0, "unknown", "takesUnknownFn", "(_l: ReadonlyArray<Len>) => undefined"],
      ["unknownPassedRecord", 0, "unknown", "takesUnknownFn", "(_l: Len) => undefined"],
      ["callableUnknownParam", 0, "unknown", "takesCallableUnknown", "(x: Len) => x.length"],
    ] as const)("%s is a residual (b) and the call is refused TSL-E305 at the function", async (name, index, typeText, callee, argument) => {
      await callFlowsFixture(({ ctx, callOf, relationOf }) => {
        expect(relationOf(name, index)).toEqual({ k: "residual", kind: callback, typeText })
        const found = libraryCallFlowRefusal(ctx, callOf(name), callee)
        expect(found?.code).toBe("TSL-E305")
        expect(found?.message).toContain(`the parameter type \`${typeText}\` of ${callee} (a ${callback}) cannot be related to argument ${index + 1}`)
        expect(found === undefined ? undefined : ctx.sf.text.slice(found.span.start, found.span.end)).toBe(argument)
      })
    })

    it.each([
      ["okReviverNumbers", 1, "R2"],
      ["okReplaceNumber", 1, "R6"],
      ["okAnyPassed", 0, "R6"],
    ] as const)("%s, whose parameters reach no declared record, is related by %s", async (name, index, rule) => {
      await callFlowsFixture(({ relationOf }) => {
        expect(relationOf(name, index)).toEqual({ k: "related", rule })
      })
    })

    it("okReplaceRest, a rest argument of numbers (handed in: the mapper refuses it, T-CHK-24), is related by R6", async () => {
      await callFlowsFixture(({ relationOf }) => {
        expect(relationOf("okReplaceRest", 1, restArgument({ k: "num" }))).toEqual({ k: "related", rule: "R6" })
      })
    })

    it("a rest parameter of the argument function receives every remaining argument, each of the element type", async () => {
      await callFlowsFixture(({ ctx, callOf, relationOf }) => {
        // `String#replace`'s callback passes `...args: any[]`: a rest parameter of records is reached.
        expect(relationOf("replaceRest", 1, restArgument(LEN))).toEqual({ k: "residual", kind: callback, typeText: "any" })
        // The mapper takes the flagged rest argument (T-CHK-25), so the opaque-call relation reads its rest element `Len` against the `any`
        // the callback is called with: the call is refused TSL-E305 (`rest-function-types.test.ts` pins the program outcome).
        expect(libraryCallFlowRefusal(ctx, callOf("replaceRest"), "replace")?.code).toBe("TSL-E305")
        ctx.diagnostics.length = 0
        // A callee that passes strings through a rest parameter: a string lands at the rest list (`(param 2)`), and the clean control is
        // related by R1 (the function types agree, flag included).
        expect(relationOf("restOfStrings", 0, restArgument(LEN, { k: "prim", name: "void" } as unknown as TsirType))).toMatchObject({ k: "flow", path: "(param 2)", kind: "a string" })
        expect(relationOf("okRestOfStrings", 0, restArgument({ k: "str" }, { k: "prim", name: "void" } as unknown as TsirType))).toEqual({ k: "related", rule: "R1" })
      })
    })
  })

  describe("F2: a union parameter the argument cannot be assigned to, or has no type for, does not absorb the flow", () => {
    it.each([
      ["R2", "optionalArgument", "[]"],
      ["R4", "elementOfUnion", "[].[]"],
      ["R4", "optionalElement", "[].[]"],
      ["R5", "slotOfUnion", "[].[]"],
      ["R6", "resultOfUnion", "(result).[]"],
      ["R7", "valueOfUnion", "a.[]"],
    ] as const)("%s refuses %s as a flow at `%s`: an array lands at `Len`", async (_rule, name, path) => {
      await callFlowsFixture(({ ctx, callOf, relationOf }) => {
        expect(relationOf(name)).toMatchObject({ k: "flow", path, kind: "an array" })
        expect(libraryCallFlowRefusal(ctx, callOf(name), "takes")?.code).toBe("TSL-E305")
      })
    })

    it.each([
      ["R2", "okOptionalArgument"],
      ["R2", "absentArgument"],
      ["R4", "okElementOfUnion"],
      ["R5", "okSlotOfUnion"],
      ["R6", "okResultOfUnion"],
      ["R7", "okValueOfUnion"],
    ] as const)("%s relates %s: records land at `Len`, the absent value at `undefined`", async (rule, name) => {
      await callFlowsFixture(({ ctx, callOf, relationOf }) => {
        expect(relationOf(name)).toEqual({ k: "related", rule })
        expect(libraryCallFlowRefusal(ctx, callOf(name), "takes")).toBeUndefined()
      })
    })

    it("a union parameter none of whose constituents the argument is assignable to has every constituent as a candidate, and none absorbs", async () => {
      await callFlowsFixture(({ relationOf }) => {
        // `boolean` is assignable to neither `Iterable<Len>` nor `number`: `number` relates vacuously, `Iterable<Len>` cannot be related to a boolean.
        expect(relationOf("noneAssignable")).toEqual({ k: "residual", kind: "iterable-like type whose argument supplies unknown elements", typeText: "Iterable<Len>" })
      })
    })

    it.each([
      ["R4", "mixedElements"],
      ["R5", "mixedSlot"],
      ["R6", "mixedResult"],
      ["R4", "mixedEntries"],
      ["R7", "mixedFields"],
      ["R4", "mixedChars"],
      ["R4", "mixedEnum"],
      ["R7", "mixedIndexedArray"],
      ["R4", "mixedTuple"],
      ["R5", "mixedArrayAtPair"],
    ] as const)("%s relates %s: the nested site's checker type keeps `Iterable<number>` as a candidate beside `Len`, so it is not over-refused", async (rule, name) => {
      await callFlowsFixture(({ relationOf }) => {
        expect(relationOf(name)).toEqual({ k: "related", rule })
      })
    })

    it("arguments the callee passes beyond the function's own parameters reach its rest element", async () => {
      await callFlowsFixture(({ relationOf }) => {
        const v = { k: "prim", name: "void" } as unknown as TsirType
        expect(relationOf("restBeyond", 0, restArgument(LEN, v))).toMatchObject({ k: "flow", path: "(param 2)", kind: "a string" })
        expect(relationOf("restBeyondLate", 0, restArgument(LEN, v))).toMatchObject({ k: "flow", path: "(param 3)", kind: "a string" })
        expect(relationOf("okRestBeyond", 0, restArgument({ k: "str" }, v))).toEqual({ k: "related", rule: "R6" })
      })
    })

    it("a site without a checker type has every constituent as a candidate, and none absorbs the flow", async () => {
      await callFlowsFixture(({ relationOf }) => {
        const shelf = (name: string): TsirType => ({ k: "ref", decl: `t:packages/front/test/fixtures/call-flows/input.ts#${name}` }) as unknown as TsirType
        // `rows` is no field of the argument's checker type (`{ readonly a: Xss }`): its value type has no checker type, so `undefined` must not absorb the flow of `Iterable<Len>`.
        expect(relationOf("valueOfUnion", 0, shelf("Shelf"))).toMatchObject({ k: "flow", path: "rows.[]", kind: "an array" })
        expect(relationOf("valueOfUnion", 0, shelf("Shelves"))).toEqual({ k: "related", rule: "R7" })
      })
    })

    it("an element's checker type comes from the argument's own container type when its TSIR type says nothing", async () => {
      await callFlowsFixture(({ relationOf }) => {
        expect(relationOf("mixedElements", 0, { k: "bool" })).toEqual({ k: "related", rule: "R4" })
      })
    })

    it("a flow and a residual of one union: the residual is reported", async () => {
      await callFlowsFixture(({ relationOf }) => {
        // `Iterable<Len & Tagged>` flows (arrays land at the record), the unresolved `T` is a residual; the array is assignable to neither.
        expect(relationOf("setOrT")).toEqual({ k: "residual", kind: "type parameter", typeText: "T" })
      })
    })

    it("an argument union with a flowing constituent and an unrelatable one: the residual is reported", async () => {
      await callFlowsFixture(({ relationOf }) => {
        // The union itself does not map: the supplied TSIR type is a stand-in, the constituents are mapped one by one.
        expect(relationOf("flowAndResidual", 0, { k: "bool" })).toEqual({ k: "residual", kind: "iterable-like type whose argument supplies unknown elements", typeText: "Iterable<Len>" })
      })
    })

    it("the relation stays total: every F2 probe gets one", async () => {
      await callFlowsFixture(({ relationOf }) => {
        for (const name of ["optionalArgument", "okOptionalArgument", "absentArgument", "elementOfUnion", "okElementOfUnion", "optionalElement", "slotOfUnion", "okSlotOfUnion", "resultOfUnion", "okResultOfUnion", "valueOfUnion", "okValueOfUnion", "noneAssignable"]) {
          expect(["related", "flow", "residual"], name).toContain(relationOf(name).k)
        }
      })
    })
  })

  describe("F3 and F4: the paths the first review found untested", () => {
    it("an optional argument at a parameter the relation cannot take apart is not vacuous: its payload is a non-record value (R9 b)", async () => {
      await callFlowsFixture(({ relationOf }) => {
        expect(relationOf("optionalNumber")).toEqual({ k: "residual", kind: "mapped type", typeText: "{ readonly [K in keyof T]: Len; }" })
      })
    })

    it("an optional tuple position is related by the element supplied at it (R5)", async () => {
      await callFlowsFixture(({ relationOf }) => {
        expect(relationOf("optionalSlotFlow")).toMatchObject({ k: "flow", path: "[]", kind: "an array" })
        expect(relationOf("okOptionalSlot")).toEqual({ k: "related", rule: "R5" })
      })
    })

    it("a numeric index signature receives the argument's index fields only (R7)", async () => {
      await callFlowsFixture(({ relationOf }) => {
        // `a` holds an array but is no index field: only `0` reaches `Len`.
        expect(relationOf("numberIndexed")).toEqual({ k: "related", rule: "R7" })
        expect(relationOf("numberIndexedFlow")).toMatchObject({ k: "flow", path: "0", kind: "an array" })
      })
    })

    it("a library value inside an object parameter the mapper does not take may hold a record: not vacuous (R8)", async () => {
      await callFlowsFixture(({ relationOf }) => {
        expect(relationOf("objectWithDate")).toMatchObject({ k: "residual", kind: "object type the mapper refuses" })
        // `Handle<Len>` maps to a library value (`lib:Handle`), which could hold a `Len`.
        expect(relationOf("objectWithHandle")).toMatchObject({ k: "residual", kind: "object type the mapper refuses" })
      })
    })

    // A template literal type maps to `str` (T-P0-74), so its parameter is related as a mapped scalar (R1); a
    // string-mapped type is still refused by the mapper and holds no record (R8).
    it.each([
      ["templateParam", "R1"],
      ["mappingParam", "R8"],
    ] as const)("%s: a template-literal or string-mapping parameter holds no record and is related by %s", async (name, rule) => {
      await callFlowsFixture(({ ctx, callOf, relationOf }) => {
        expect(relationOf(name)).toEqual({ k: "related", rule })
        expect(libraryCallFlowRefusal(ctx, callOf(name), "takes")).toBeUndefined()
      })
    })

    it("Promise.all<Len>: records are related, arrays are a flow (the `PromiseLike<Len>` member of the element union does not absorb it)", async () => {
      await callFlowsFixture(({ ctx, callOf, relationOf }) => {
        expect(relationOf("okPromiseAll")).toEqual({ k: "related", rule: "R4" })
        expect(relationOf("promiseAll")).toMatchObject({ k: "flow", path: "[]", kind: "an array" })
        expect(libraryCallFlowRefusal(ctx, callOf("okPromiseAll"), "Promise.all")).toBeUndefined()
        expect(libraryCallFlowRefusal(ctx, callOf("promiseAll"), "Promise.all")?.code).toBe("TSL-E305")
      })
    })
  })
})

describe("review round 2 of T-FLOW-11", () => {
  const callback = "callback argument type the mapper refuses"
  const unknownElements: TsirType = { k: "bool" }

  describe("F5: the characters of a string-like argument are plain strings, not the argument's literal or enum type", () => {
    it.each([
      ["charsAbsorbedByEnum"],
      ["charsAbsorbedByMember"],
      ["charsAbsorbedByLiteral"],
      ["charsAbsorbedByLiterals"],
      ["arrayLikeAbsorbedByLiteral"],
      ["fromAbsorbedByLiteral"],
      ["setAbsorbedByLiteral"],
    ])("%s: a constituent equal to the argument's own type does not absorb the flow of a string into `Len`", async (name) => {
      await callFlowsFixture(({ ctx, callOf, relationOf }) => {
        expect(relationOf(name)).toMatchObject({ k: "flow", path: "[]", kind: "a string" })
        expect(libraryCallFlowRefusal(ctx, callOf(name), "takes")?.code).toBe("TSL-E305")
      })
    })

    it.each(["okCharsOfEnum", "okCharsOfLiteral", "okCharsOfLiterals", "okCharsOfString", "okCharsOfMember", "okArrayLikeOfLiteral"])(
      "%s: a `string` constituent relates the characters whatever the argument's literal or enum type",
      async (name) => {
        await callFlowsFixture(({ ctx, callOf, relationOf }) => {
          expect(relationOf(name)).toEqual({ k: "related", rule: "R4" })
          expect(libraryCallFlowRefusal(ctx, callOf(name), "takes")).toBeUndefined()
        })
      },
    )
  })

  describe("F6: an argument that names its elements is related by them", () => {
    it.each([
      ["setOfNumbers"],
      ["mutableSetOfNumbers"],
      ["setOfStrings"],
      ["arrayOfStrings"],
      ["setOfStringArrays"],
      ["mapOfStrings"],
      ["mutableMapOfStrings"],
      ["okMapOfRecords"],
    ])("%s is related, not over-refused", async (name) => {
      await callFlowsFixture(({ ctx, callOf, relationOf }) => {
        expect(relationOf(name)).toEqual({ k: "related", rule: "R4" })
        expect(libraryCallFlowRefusal(ctx, callOf(name), "takes")).toBeUndefined()
      })
    })

    it.each([
      ["setOfArrays", "[]", "an array"],
      ["arraysOfArrays", "[]", "an array"],
      ["mapOfArrays", "[]", "an array"],
      ["mapOfArraysAtRecord", "[].[]", "an array"],
    ])("%s still refuses a non-record value that lands at `Len`: arrays never land there", async (name, path, kind) => {
      await callFlowsFixture(({ ctx, callOf, relationOf }) => {
        expect(relationOf(name)).toMatchObject({ k: "flow", path, kind })
        expect(libraryCallFlowRefusal(ctx, callOf(name), "takes")?.code).toBe("TSL-E305")
      })
    })

    it("a Map's entries and a generator's elements come from the checker types of the argument when its TSIR type names none", async () => {
      await callFlowsFixture(({ relationOf }) => {
        expect(relationOf("entriesOfStrings", 0, unknownElements)).toEqual({ k: "related", rule: "R4" })
        expect(relationOf("okGenerated", 0, unknownElements)).toEqual({ k: "related", rule: "R4" })
        expect(relationOf("generatedArrays", 0, unknownElements)).toMatchObject({ k: "flow", path: "[]", kind: "an array" })
      })
    })
  })

  describe("F7: containers of different kinds are not related by their element types", () => {
    it.each([
      ["mapAsSet"],
      ["recordMapAsSet"],
    ])("%s is a residual (R9b): a Map iterates entries, a Set's elements are `Len`s", async (name) => {
      await callFlowsFixture(({ ctx, callOf, relationOf }) => {
        expect(relationOf(name)).toEqual({ k: "residual", kind: "set type whose argument is a map", typeText: "ReadonlySet<Len>" })
        const found = libraryCallFlowRefusal(ctx, callOf(name), "takesSetOfLen")
        expect(found?.code).toBe("TSL-E305")
        expect(found?.message).toContain("the parameter type `ReadonlySet<Len>` of takesSetOfLen (a set type whose argument is a map) cannot be related to argument 1")
      })
    })

    it("is a residual through an option on both sides", async () => {
      await callFlowsFixture(({ relationOf }) => {
        expect(relationOf("optionalMapAsSet")).toEqual({ k: "residual", kind: "set type whose argument is a map", typeText: "ReadonlySet<Len> | undefined" })
        expect(relationOf("okOptionalSetAsSet")).toEqual({ k: "related", rule: "R1" })
      })
    })

    it("a tuple at an array parameter is the same kind of container (R1)", async () => {
      await callFlowsFixture(({ relationOf }) => {
        expect(relationOf("tupleAtArray")).toEqual({ k: "related", rule: "R1" })
        expect(relationOf("tupleOfArraysAtArray")).toMatchObject({ k: "flow", path: "[]", kind: "an array" })
      })
    })

    it("an array at `Record<number, Len>` is related by the index rule (R7), not refused as a container of another kind", async () => {
      await callFlowsFixture(({ relationOf }) => {
        expect(relationOf("okArrayAtNumberRecord")).toEqual({ k: "related", rule: "R7" })
        expect(relationOf("arrayAtNumberRecord")).toMatchObject({ k: "flow", path: "[]", kind: "an array" })
      })
    })

    it.each(["okSetAsSet", "okMutableSetAsSet"])("%s, a Set at a Set, is related by R1", async (name) => {
      await callFlowsFixture(({ relationOf }) => {
        expect(relationOf(name)).toEqual({ k: "related", rule: "R1" })
      })
    })
  })

  describe("F8: the survivors of round 2", () => {
    it("a callee passes a value of a numeric enum the project does not declare (the mapper has no declaration for it) (facts: a union and inert enum facts): it is not inert and may land at a record", async () => {
      await callFlowsFixture(({ ctx, callOf, relationOf }) => {
        // The lambda `(_l: any) => undefined` does not map (its `any` parameter): the supplied type is the function taking a `Len`.
        const len = { k: "ref", decl: "t:packages/front/test/fixtures/call-flows/input.ts#Len" }
        const takesLen = { k: "fn", params: [len], result: { k: "prim", name: "unit" }, throws: null } as unknown as TsirType
        expect(relationOf("flagsAtRecord", 0, takesLen)).toEqual({ k: "residual", kind: callback, typeText: "ElementFlags" })
        expect(relationOf("okFlagsAtNumber")).toEqual({ k: "related", rule: "R6" })
        expect(libraryCallFlowRefusal(ctx, callOf("okFlagsAtNumber"), "takesFlagsCallable")).toBeUndefined()
      })
    })

    it("a record argument whose checker type is a union has no single type for a field: the field is related by every constituent", async () => {
      await callFlowsFixture(({ relationOf }) => {
        // `a` is an array in one record and a `Len` in the other: an array lands at `Len` (conservatively refused).
        expect(relationOf("recordUnionAtIndex")).toMatchObject({ k: "flow", path: "a", kind: "an array" })
      })
    })
  })

  describe("F9: a rest function type reaches the relation end to end", () => {
    it("`s.replace(\"a\", h)` with `h: (m: string, ...rest: ReadonlyArray<Len>) => string` is refused TSL-E305 at the function", async () => {
      await callFlowsFixture(({ ctx, callOf, relationOf }) => {
        expect(relationOf("restFunctionType", 1, restArgument(LEN))).toEqual({ k: "residual", kind: "callback argument type the mapper refuses", typeText: "any" })
        // T-CHK-25: the mapper takes the rest function type (flagged), so the opaque-call relation reads its rest element `Len` against the
        // `any` the callback is called with, and refuses the call TSL-E305 (`rest-function-types.test.ts` pins the program outcome).
        expect(libraryCallFlowRefusal(ctx, callOf("restFunctionType"), "replace")?.code).toBe("TSL-E305")
      })
    })
  })

  describe("a generic constraint (reviewer gap 3, closed by T-FLOW-22)", () => {
    it("`relateArgument` relates what it is given: the instantiated parameter is the argument's own type (the limit the opaque call no longer has)", async () => {
      await callFlowsFixture(({ relationOf }) => {
        // `T extends Iterable<Len>` instantiated at `Xss` is `Xss`: against itself there is nothing to find. The opaque call
        // reads the DECLARED parameter instead (the rows below); `relateArgument` itself is unchanged.
        expect(relationOf("constrainedParam")).toEqual({ k: "related", rule: "R1" })
      })
    })
  })
})

/** T-FLOW-22 (C01.16): the opaque-site relation reads a parameter whose declared type is a type parameter of the callee's own through
 * the base constraint of that type parameter, not through the instantiated type (which is the argument's own type).
 *
 * Every row has a Node witness: the callee's view of the argument is what its constraint says (`Iterable<Len>`: each element is read
 * as a `Len`), and a callee that spreads an element (`{ ...l }`, the translation of an object record's copy) loses `length` when the
 * element is an array or a string and keeps it when it is a record. A refused row is the row where Node loses it. */
describe("a parameter that is a type parameter is related through its constraint (T-FLOW-22, C01.16)", () => {
  /** What `(l: Len) => ({ ...l }).length` returns for each element the callee reads out of `value`. */
  const spreadLengths = (value: Iterable<unknown>): unknown[] => [...value].map((element) => ({ ...(element as object) } as { length?: number }).length)
  const lens = [{ length: 1 }, { length: 2 }]
  const xss = [[1, 2], [3]]
  const lost = (value: Iterable<unknown>): boolean => spreadLengths(value).some((length) => length === undefined)

  // [declaration, callee, argument text, argument number, flow fragment (undefined: accepted), the value Node hands the callee]
  const rows: ReadonlyArray<readonly [string, string, string, number, string | undefined, Iterable<unknown>]> = [
    // The instantiated reading related these to themselves (R1): all of them were accepted on main.
    ["constrainedParam", "takesConstrained", "xss", 1, "(number[][]) into its parameter type Len (the constraint of its type parameter `T`) at `[]`: the value there is an array", xss],
    ["constrainedExplicit", "takesConstrained", "xss", 1, "(number[][]) into its parameter type Len (the constraint of its type parameter `T`) at `[]`: the value there is an array", xss],
    ["constrainedSetArrays", "takesConstrained", "s", 1, "(Set<number[]>) into its parameter type Len (the constraint of its type parameter `T`) at `[]`: the value there is an array", new Set(xss)],
    ["constrainedTupleArray", "takesConstrained", "t", 1, "([Len, number[]]) into its parameter type Len (the constraint of its type parameter `T`) at `[]`: the value there is an array", [lens[0], [1]]],
    ["constrainedString", "takesConstrained", "[s]", 1, "(string[]) into its parameter type Len (the constraint of its type parameter `T`) at `[]`: the value there is a string", ["ab"]],
    ["boundedArray", "takesBounded", "xs", 1, "(number[]) into its parameter type Len (the constraint of its type parameter `T`): the value there is an array", [[1, 2]]],
    ["boundedString", "takesBounded", "s", 1, "(string) into its parameter type Len (the constraint of its type parameter `T`): the value there is a string", ["ab"]],
    ["chainedParam", "takesChained", "xss", 1, "(number[][]) into its parameter type Len (the constraint of its type parameter `T`) at `[]`: the value there is an array", xss],
    ["intersectedParam", "takesIntersected", "xss", 1, "(number[][]) into its parameter type Len (the constraint of its type parameter `T`) at `[]`: the value there is an array", xss],
    ["weakIntersected", "takesWeak", "ls", 1, "(Len[]) into its parameter type RecordExtra-<digest> (the constraint of its type parameter `T`): the value there is an array", [[1]]],
    ["secondConstrained", "takesSecond", "xss", 2, "(number[][]) into its parameter type Len (the constraint of its type parameter `B`) at `[]`: the value there is an array", xss],
    ["manyConstrained", "takesMany", "xss", 1, "(number[][]) into its parameter type Len (the constraint of its type parameter `T`) at `[]`: the value there is an array", xss],
    ["holderOfArrays", "GenericHolder", "xss", 1, "(number[][]) into its parameter type Len (the constraint of its type parameter `T`) at `[]`: the value there is an array", xss],
    // The same callees with arguments the constraint already holds: accepted, and Node keeps `length`.
    ["constrainedLens", "takesConstrained", "ls", 1, undefined, lens],
    ["constrainedMutableLens", "takesConstrained", "ls", 1, undefined, lens],
    ["constrainedSetLens", "takesConstrained", "s", 1, undefined, new Set(lens)],
    ["constrainedTupleLens", "takesConstrained", "t", 1, undefined, lens],
    ["boundedLen", "takesBounded", "l", 1, undefined, [lens[0]]],
    ["intersectedLens", "takesIntersected", "ls", 1, undefined, lens],
    ["chainedLens", "takesChained", "ls", 1, undefined, lens],
    ["manyLens", "takesMany", "ls", 1, undefined, lens],
    ["holderOfLens", "GenericHolder", "ls", 1, undefined, lens],
    // An unconstrained parameter has no constraint to relate through, and the callee cannot read anything from it: unchanged (R1).
    ["unconstrainedParam", "takesUnconstrained", "xss", 1, undefined, []],
    // Only the signature's own type parameters count: the first argument of `takesSecond<A, B>` is an unconstrained `A`, and a
    // class's type parameter (`ReadonlyArray<Len>#includes`) is the instantiated `Len`.
    ["firstFree", "takesSecond", "xss", 1, undefined, lens],
    ["classParam", "includes", "l", 1, undefined, lens],
    // A class's constrained type parameter is fixed by the receiver's type (`Pile<Xss>`), not a parameter of the method's own signature.
    ["classConstrained", "add", "xss", 1, undefined, []],
    // A parameter that merely mentions the type parameter (`ReadonlyArray<T>`) is related through it below its top: T-FLOW-29 (the block below).
    // A constraint the relation cannot take apart is a residual, not a finding: related as instantiated (T-FLOW-11), never newly refused.
    ["undecomposableBound", "takesObjectBound", "w", 1, undefined, []],
    // A recursive constraint answers (its base constraint mentions the parameter): the argument holds only records.
    ["linkedRecord", "takesLinked", "l", 1, undefined, []],
    ["boxedRecord", "takesBox", "b", 1, undefined, []],
    // A recursive constraint that is a record shape (`T extends Sized<T>`): the mapper cannot map `Sized<T>`, but a non-record value
    // there is a flow (T-FLOW-34, C01.28); a record that has the shape stays accepted.
    ["chainTopArray", "takesChainTop", "xs", 1, "(number[]) into its parameter type Sized<T> (the constraint of its type parameter `T`): the value there is an array", [[1, 2]]],
    ["chainTopString", "takesChainTop", "s", 1, "(string) into its parameter type Sized<T> (the constraint of its type parameter `T`): the value there is a string", ["ab"]],
    ["chainTopRecord", "takesChainTop", "s", 1, undefined, [{ length: 1, next: { length: 2 } }]],
    // A value of no runtime kind (`never`) is no non-record value: no flow.
    ["chainTopNever", "takesChainTop", "x", 1, undefined, []],
    // A record shape with a method is a record shape too, as the mapper makes a record of it once bound (`sliceableFixed`, R1).
    ["sliceableTop", "takesSliceableTop", "xs", 1, "(number[]) into its parameter type Sliceable<T> (the constraint of its type parameter `T`): the value there is an array", [[1, 2]]],
    ["sliceableFixed", "takesSliceableFixed", "xs", 1, "(number[]) into its parameter type Sliceable__arr(num): the value there is an array", [[1, 2]]],
    // A property-less shape (`Empty<T>`, a phantom type parameter): no record shape, so an array there is no flow, as in the non-generic
    // `Empty<number>` (the callee reads nothing from the value; T-FLOW-34 review F1 pins `recordShape`'s property guard).
    ["emptyTop", "takesEmpty", "xs", 1, undefined, []],
    ["emptyFixed", "takesEmptyFixed", "xs", 1, undefined, []],
  ]

  it.each(rows)("%s: Node and the relation agree", async (name, callee, argument, number, flow, value) => {
    await callFlowsFixture(({ ctx, callOf }) => {
      const found = libraryCallFlowRefusal(ctx, callOf(name), callee)
      if (flow === undefined) {
        expect(found, name).toBeUndefined()
        expect(ctx.diagnostics).toEqual([])
        expect(lost(value), `Node: ${name} keeps length`).toBe(false)
        return
      }
      expect(found?.code, name).toBe("TSL-E305")
      const expected = `structural flow of argument ${number} of ${callee} ${flow}`.replaceAll(/[.*+?^${}()|[\]\\]/g, "\\$&").replace("<digest>", "[0-9a-f]{12}")
      expect(found?.message).toMatch(new RegExp(expected))
      // Located at the argument, not at the call.
      expect(found === undefined ? undefined : ctx.sf.text.slice(found.span.start, found.span.end)).toBe(argument)
      expect(ctx.diagnostics.filter((d) => d.code === "TSL-E305")).toHaveLength(1)
      expect(lost(value), `Node: ${name} loses length`).toBe(true)
    })
  })

  it("a circular constraint (declared, and the checker answers none) is related by the type parameter itself: a residual, never the instantiated type", async () => {
    await callFlowsFixture(({ ctx, callOf }) => {
      for (const name of ["circularArray", "circularScalar"]) {
        const found = libraryCallFlowRefusal(ctx, callOf(name), "takesCircular")
        expect(found?.code, name).toBe("TSL-E305")
        expect(found?.message, name).toContain("the parameter type `T` of takesCircular (a type parameter whose constraint the checker cannot answer) cannot be related to argument 1")
      }
      // Records alone (R9a) hold no non-record value at any depth: nothing can land at a declared record.
      expect(libraryCallFlowRefusal(ctx, callOf("circularLink"), "takesCircular")).toBeUndefined()
    })
  })

  it.each([
    ["assignParam", "Object.assign"],
    ["assignArray", "Object.assign"],
    ["freezeRecord", "Object.freeze"],
    ["freezeArray", "Object.freeze"],
    ["freezeFields", "Object.freeze"],
    ["allArray", "Promise.all"],
    ["allTuple", "Promise.all"],
    ["raceArray", "Promise.race"],
    ["createParam", "Object.create"],
  ])("%s: a library callee with a constrained type parameter (`%s`) is not newly refused (its constraint holds no declared record)", async (name, callee) => {
    await callFlowsFixture(({ ctx, callOf }) => {
      expect(libraryCallFlowRefusal(ctx, callOf(name), callee), name).toBeUndefined()
      expect(ctx.diagnostics).toEqual([])
    })
  })

  it("the refusal of an unconstrained or non-own parameter is exactly what T-FLOW-11 gave (no constraint message)", async () => {
    await callFlowsFixture(({ ctx, callOf }) => {
      const found = libraryCallFlowRefusal(ctx, callOf("mapSet"), "set")
      expect(found?.message).not.toContain("the constraint of its type parameter")
    })
  })
})

/** T-P6-406: `object` in the constraint of a type parameter names no property, so nothing the value holds there is lost, whatever the
 * value is; what the constraint says beside it is asked as before, and the instantiated parameter type decides last. `object-in-a-constraint` in
 * `packages/translate/test` runs the programs that are admitted. */
describe("`object` in the constraint of a type parameter finds nothing (T-P6-406)", () => {
  it.each([
    "boundFieldList", "boundFieldMap", "boundFieldDate", "boundFieldFunction", "boundDeepList", "boundIndexList", "boundListList", "boundPairList", "boundMapList", "boundBelowList",
    "boundResultList", "boundOptionList", "boundEitherLen", "boundChainList", "boundNumberedLists", "boundNumberedBelowLists", "boundNumberedLensLens",
    "boundTextOrList", "boundTaggedList", "boundAnyTagList", "boundFunctionItself", "boundListedNumbered", "boundFieldDateOr",
  ])("%s is accepted", async (name) => {
    await callFlowsFixture(({ ctx, callOf }) => {
      expect(libraryCallFlowRefusal(ctx, callOf(name), "callee")).toBeUndefined()
      expect(ctx.diagnostics).toEqual([])
    })
  })

  it("a parameter type that the mapper refuses is taken apart field by field only in a constraint: elsewhere it stays a residual", async () => {
    await callFlowsFixture(({ ctx, callOf }) => {
      expect(libraryCallFlowRefusal(ctx, callOf("unboundRefusedShapeList"), "callee")?.message).toContain("(a object type the mapper refuses) cannot be related to argument 1")
    })
  })

  const through = " (the constraint of its type parameter `T`)"
  it.each([
    // A record shape beside `object`.
    ["boundEitherList", `argument 1 of callee (number[]) into its parameter type Len${through}: `],
    ["boundFieldEitherList", `argument 1 of callee (RecordA) into its parameter type Len${through} at \`a\`: `],
    ["boundIndexEitherList", `argument 1 of callee (RecordA) into its parameter type Len${through} at \`a\`: `],
    ["boundChainEitherList", `argument 1 of callee (RecordA) into its parameter type Len${through} at \`a\`: `],
    ["boundShapesList", `argument 1 of callee (RecordA) into its parameter type RecordA${through} at \`a\`: `],
    ["boundBothList", `argument 1 of callee (RecordAB) into its parameter type RecordAB${through} at \`b\`: `],
    ["boundNumberedEitherLists", `argument 1 of callee (Readonly<Record<number, Nums>>) into its parameter type Len${through} at \`(value)\`: `],
    ["boundNumberedShapesLists", `argument 1 of callee (Readonly<Record<number, Nums>>) into its parameter type Len${through} at \`(value)\`: `],
    // The function of the argument takes `object`: the list the callee passes is converted to it.
    ["boundTakenObject", `argument 1 of callee (RecordF) into its parameter type RecordF${through} at \`f.(param 1)\`: `],
    ["boundBothWaysList", `argument 1 of callee (RecordAF) into its parameter type RecordAF${through} at \`f.(param 1)\`: `],
    // What the call gives for another type parameter is no knowledge of a constraint.
    ["boundGivenObject", `argument 1 of callee (RecordA) into its parameter type Record${through} at \`a\`: `],
    // `object` is the type of the parameter.
    ["unboundFieldList", "argument 1 of callee (RecordA) into its parameter type RecordA at `a`: "],
    ["unboundBesideList", "argument 2 of callee (RecordA) into its parameter type RecordA at `a`: "],
  ])("%s is refused TSL-E305", async (name, flow) => {
    await callFlowsFixture(({ ctx, callOf }) => {
      const found = libraryCallFlowRefusal(ctx, callOf(name), "callee")
      expect(found?.code).toBe("TSL-E305")
      expect(found?.message.replaceAll(/-[0-9a-f]{12}/g, "")).toContain(`structural flow of ${flow}the value there is an array, not an object record`)
    })
  })
})

/** T-FLOW-29 (C01.23): a callee parameter that MENTIONS a constrained type parameter of the callee's own below its top
 * (`ReadonlyArray<T>`, `T[]`, `ReadonlySet<T>`, `readonly [T, T]`, `T | undefined`, `() => T`, `Box<T>`) is related through the declared
 * parameter with a substitution: a constrained type parameter becomes its base constraint, an unconstrained one its instantiation. As at
 * the top (T-FLOW-22) the substituted reading only ADDS flows: unless it finds one, the instantiated reading decides.
 *
 * Every row has a Node witness, as above: `value` is what the callee reads at the places the type parameter occurs (the elements, the
 * pair's members, the option's payload, the maker's result, the box's value), and a callee that spreads one as its constraint (`{ ...l }`)
 * loses `length` exactly in the refused rows. */
describe("a parameter that mentions a constrained type parameter is related through its constraint where it occurs (T-FLOW-29, C01.23)", () => {
  const spreadLengths = (value: Iterable<unknown>): unknown[] => [...value].map((element) => ({ ...(element as object) } as { length?: number }).length)
  const lens = [{ length: 1 }, { length: 2 }]
  const xss = [[1, 2], [3]]
  const lost = (value: Iterable<unknown>): boolean => spreadLengths(value).some((length) => length === undefined)
  const through = (typeParameter: string): string => ` (the constraint of its type parameter \`${typeParameter}\`)`

  // [declaration, callee, argument text, argument number, flow fragment (undefined: accepted), what the callee reads where `T` occurs]
  const rows: ReadonlyArray<readonly [string, string, string, number, string | undefined, Iterable<unknown>]> = [
    // Related to themselves (R1) as instantiated, so accepted before T-FLOW-29.
    ["nestedBound", "takesNestedBound", "xss", 1, `(number[][]) into its parameter type Len${through("T")} at \`[]\`: the value there is an array`, xss],
    ["nestedMutable", "takesNestedMutable", "xss", 1, `(number[][]) into its parameter type Len${through("T")} at \`[]\`: the value there is an array`, xss],
    ["nestedSet", "takesNestedSet", "s", 1, `(Set<number[]>) into its parameter type Len${through("T")} at \`[]\`: the value there is an array`, new Set(xss)],
    ["nestedPair", "takesNestedPair", "pair", 1, `([Len, number[]]) into its parameter type Len${through("T")} at \`[]\`: the value there is an array`, [lens[0], [1]]],
    ["nestedOption", "takesNestedOption", "xs", 1, `(number[] | undefined) into its parameter type Len${through("T")}: the value there is an array`, [[1, 2]]],
    ["nestedMaker", "takesNestedMaker", "() => xs", 1, `(() => number[]) into its parameter type Len${through("T")} at \`(result)\`: the value there is an array`, [[1, 2]]],
    ["nestedBox", "takesNestedBox", "b", 1, `(Box__roarr(num)) into its parameter type Len${through("T")} at \`value\`: the value there is an array`, [[1, 2]]],
    ["eitherArray", "takesEither", "xs", 1, `(number[]) into its parameter type Len${through("T")}: the value there is an array`, [[1, 2]]],
    ["lenOrHolderArray", "takesLenOrHolder", "xs", 1, `(number[]) into its parameter type Len${through("T")}: the value there is an array`, [[1, 2]]],
    // A Map's values and keys, an index signature's values (`m.values()`, `m.keys()`, `x[k]`): R1's Map comparison in the declared reading.
    ["nestedMap", "takesNestedMap", "m", 1, `(Map<string, number[]>) into its parameter type Len${through("T")} at \`(value)\`: the value there is an array`, xss],
    ["nestedMutableMap", "takesNestedMutableMap", "m", 1, `(Map<string, number[]>) into its parameter type Len${through("T")} at \`(value)\`: the value there is an array`, xss],
    ["nestedMapStringKeys", "takesNestedMapKey", "m", 1, `(Map<string, string>) into its parameter type Len${through("T")} at \`(key)\`: the value there is a string`, ["ab"]],
    ["nestedIndex", "takesNestedIndex", "x", 1, `({ [key: string]: number[] }) into its parameter type Len${through("T")} at \`(value)\`: the value there is an array`, xss],
    // The same parameters with no type parameter: refused by R1 as T-FLOW-11 relates them (no constraint is named).
    ["lenMapArrays", "takesLenMap", "m", 1, "(Map<string, number[]>) into its parameter type Map<string, Len> at `(value)`: the value there is an array", xss],
    ["lenIndexArrays", "takesLenIndex", "x", 1, "({ [key: string]: number[] }) into its parameter type { [key: string]: Len } at `(value)`: the value there is an array", xss],
    // The argument's own key and value types filter a union at a Map key or value (R2, a bare `T` read as its constraint): the record
    // beside an `any` field (which the relation cannot take apart, R9b) is no candidate, so it does not mask the flow at `T`. Without them
    // every member is a candidate, the residual decides the declared reading, and the instantiated residual is reported instead.
    ["mapOrHolderArrays", "takesMapOrHolder", "m", 1, `(Map<string, number[]>) into its parameter type Len${through("T")} at \`(value)\`: the value there is an array`, xss],
    ["indexOrHolderArrays", "takesIndexOrHolder", "x", 1, `({ [key: string]: number[] }) into its parameter type Len${through("T")} at \`(value)\`: the value there is an array`, xss],
    ["keyOrHolderStrings", "takesKeyOrHolder", "m", 1, `(Map<string, string>) into its parameter type Len${through("T")} at \`(key)\`: the value there is a string`, ["ab"]],
    // Key and value types differ: the key side is filtered by the argument's KEY type (`string`), not its value type (`number`, which
    // no member takes, so every member would be a candidate and the residual would decide: the instantiated residual reported instead).
    ["keyOrHolderNumbers", "takesKeyOrHolderNumbers", "m", 1, `(Map<string, number>) into its parameter type Len${through("T")} at \`(key)\`: the value there is a string`, ["ab"]],
    // A number index signature with no string one is the one related (reading only a string one, the parameter has no keyed side at all).
    ["numberIndexArrays", "takesNumberIndex", "x", 1, `({ [key: string]: number[] }) into its parameter type Len${through("T")} at \`(value)\`: the value there is an array`, xss],
    // A residual key beside a value with a flow: the flow decides (a residual-first choice reports the instantiated residual).
    ["opaqueKeyArrays", "takesOpaqueKeyMap", "m", 1, `(Map<string, number[]>) into its parameter type Len${through("T")} at \`(value)\`: the value there is an array`, xss],
    // A string and a number index signature: the string one (`Len`, no type parameter) is related, so no constraint is named.
    ["twoIndexArrays", "takesTwoIndex", "x", 1, "({ [key: string]: number[] }) into its parameter type Len at `(value)`: the value there is an array", xss],
    // A callback type parameter only where the callee passes it: the Map comparison runs before R8 (which would relate the type vacuously
    // and leave the flow to the instantiated reading, reported into `Map<string, (Len, number[]) => void>`). Node: the callee passes `[1, 2]`.
    ["indexOfCallbacksLens", "takesIndexOfCallbacks", "x", 1, "({ [key: string]: (Len, Len) => void }) into its parameter type Len at `(value).(param 2)`: the value there is an array", [[1, 2]]],
    // The constrained `T` still bites beside an unconstrained `U` that stands for a `Len`.
    ["eitherOnlyLen", "takesEitherOnly", "xs", 1, `(number[]) into its parameter type Len${through("T")}: the value there is an array`, [[1, 2]]],
    // The same callees with arguments the constraint already holds: accepted, and Node keeps `length`.
    ["nestedLens", "takesNestedBound", "ls", 1, undefined, lens],
    ["nestedMutableLens", "takesNestedMutable", "ls", 1, undefined, lens],
    ["nestedSetLens", "takesNestedSet", "s", 1, undefined, new Set(lens)],
    ["nestedPairLens", "takesNestedPair", "pair", 1, undefined, lens],
    ["nestedOptionLen", "takesNestedOption", "l", 1, undefined, [lens[0]]],
    ["nestedMakerLen", "takesNestedMaker", "() => l", 1, undefined, [lens[0]]],
    ["nestedBoxLen", "takesNestedBox", "b", 1, undefined, [lens[0]]],
    ["nestedVisitorLens", "takesNestedVisitor", "ls", 1, undefined, lens],
    ["eitherLen", "takesEither", "l", 1, undefined, [lens[0]]],
    ["lenOrHolderLen", "takesLenOrHolder", "l", 1, undefined, [lens[0]]],
    ["nestedMapLens", "takesNestedMap", "m", 1, undefined, lens],
    ["nestedMutableMapLens", "takesNestedMutableMap", "m", 1, undefined, lens],
    ["nestedMapKeyLens", "takesNestedMapKey", "m", 1, undefined, lens],
    ["nestedIndexLens", "takesNestedIndex", "x", 1, undefined, lens],
    ["indexOfCallbacksArrays", "takesIndexOfCallbacks", "x", 1, undefined, []],
    // An unconstrained `U` stands for its instantiation (`readonly number[]`, inferred or explicit): `x: T | U` may be a `U`, which the
    // callee cannot take for a `Len`, so the array is related to that member (R2). Left as declared, `U` would take no argument and the
    // array would be related to the `T` member only (refused): these two rows are what the instantiation decides.
    ["eitherOnlyArrays", "takesEitherOnly", "xs", 1, undefined, []],
    ["eitherOnlyExplicit", "takesEitherOnly", "xs", 1, undefined, []],
    // A constraint that holds no declared record (`{}`) finds nothing: inferred, the instantiated reading accepts; explicit (`<Len>`), it
    // refuses as T-FLOW-11 did (no constraint is named).
    ["nestedLooseInferred", "takesNestedLoose", "xss", 1, undefined, []],
    ["nestedLooseExplicit", "takesNestedLoose", "xss", 1, "(number[][]) into its parameter type Len[] at `[]`: the value there is an array", xss],
    // Only an unconstrained type parameter: the instantiated reading, unchanged (T-FLOW-11).
    ["nestedFree", "takesNestedFree", "xss", 1, undefined, []],
    ["nestedFreeExplicit", "takesNestedFree", "xss", 1, "(number[][]) into its parameter type Len[] at `[]`: the value there is an array", xss],
    // A recursive constraint below the top (`ReadonlyArray<T>`, `T extends Sized<T>`): `T` is its constraint with the substitution kept
    // below it, and an array where `Sized<T>` declares a record is a flow (T-FLOW-34, C01.28); records of the shape stay accepted.
    ["nestedChain", "takesNestedChain", "xss", 1, "(number[][]) into its parameter type Sized<T> (the constraint of its type parameter `T`) at `[]`: the value there is an array", xss],
    ["nestedChainRecords", "takesNestedChain", "ss", 1, undefined, [{ length: 1 }, { length: 2, next: { length: 1 } }]],
    // An object type with no property (a number index signature): no record shape at its top; its values are the record shape.
    ["indexedChain", "takesIndexedChain", "xss", 1, "(number[][]) into its parameter type Sized<T> (the constraint of its type parameter `T`) at `[]`: the value there is an array", xss],
    // A property-less shape that mentions a constrained `T` (`Empty<T>`, a phantom type parameter): no record shape, so the array is no
    // flow (the callee reads nothing where `T` occurs), as in the non-generic `Empty<number>` (T-FLOW-34 review F1).
    ["emptyBox", "takesEmptyBox", "xs", 1, undefined, []],
    // A constant of a type is a key of its value as a field is (EL-COMP-018).
    ["constantInBox", "takesNestedBox", "x", 1, `(RecordAb-<digest>) into its parameter type Len${through("T")} at \`value\`: the value there is a string`, ["ab"]],
  ]

  it.each(rows)("%s: Node and the relation agree", async (name, callee, argument, number, flow, value) => {
    await callFlowsFixture(({ ctx, callOf }) => {
      const found = libraryCallFlowRefusal(ctx, callOf(name), callee)
      if (flow === undefined) {
        expect(found, name).toBeUndefined()
        expect(ctx.diagnostics).toEqual([])
        expect(lost(value), `Node: ${name} keeps length`).toBe(false)
        return
      }
      expect(found?.code, name).toBe("TSL-E305")
      // An anonymous record's name ends in the digest of its structural identity (T-CHK-11).
      const expected = `structural flow of argument ${number} of ${callee} ${flow}`.replaceAll(/[.*+?^${}()|[\]\\]/g, "\\$&").replace("<digest>", "[0-9a-f]{12}")
      expect(found?.message).toMatch(new RegExp(expected))
      if (!flow.includes("the constraint of")) expect(found?.message).not.toContain("the constraint of its type parameter")
      // Located at the argument, not at the call.
      expect(found === undefined ? undefined : ctx.sf.text.slice(found.span.start, found.span.end)).toBe(argument)
      expect(ctx.diagnostics.filter((d) => d.code === "TSL-E305")).toHaveLength(1)
      expect(lost(value), `Node: ${name} loses length`).toBe(true)
    })
  })

  // (`Readonly<Record<string, T>>` and a union of two Maps were pinned as gaps here until T-FLOW-33 related an argument the mapper does
  // not map; a recursive constraint `T extends Sized<T>` until T-FLOW-34 related a record shape whatever its type arguments.)
  // A recursive constraint the relation does not take apart as a record shape (T-FLOW-34): an argument the mapper does not map (a
  // `Promise`, related by its checker type, T-FLOW-33),, a mapped type (`Readonly<Sized<T>>`) and a conditional one (both residual by
  // design: out of scope): the instantiated reading decides.
  it.each([
    ["thenableTop", "takesThenableTop"],
    ["readonlyChainTop", "takesReadonlyChain"],
    ["conditionalChain", "takesConditionalChain"],
  ] as const)("%s: a recursive constraint that is no record shape is accepted as instantiated", async (name, callee) => {
    await callFlowsFixture(({ ctx, callOf }) => {
      expect(libraryCallFlowRefusal(ctx, callOf(name), callee), name).toBeUndefined()
      expect(ctx.diagnostics).toEqual([])
    })
  })

  // The `Len` controls of the union and index rows above, and the non-generic forms: the mapper refuses each parameter type as
  // instantiated (a union of a record with another member; two index signatures; a number index signature alone), so the instantiated
  // reading reports that residual (R9b) and no accepted control exists for these shapes. The declared reading finds no flow (Node keeps `length`) and leaves it. With
  // no type parameter the Map comparison of the declared reading does not run (`lenOrHolderMapLens`, `lenOrHolderIndexLens`): relating
  // the values alone would accept them, but T-FLOW-11's outcome stands.
  it.each([
    ["mapOrHolderLens", "takesMapOrHolder", "ReadonlyMap<string, Len | { readonly inner: Len; readonly tag?: any; }>"],
    ["indexOrHolderLens", "takesIndexOrHolder", "{ readonly [k: string]: Len | { readonly inner: Len; readonly tag?: any; }; }"],
    ["opaqueKeyLens", "takesOpaqueKeyMap", "ReadonlyMap<{ readonly length: number; readonly tag?: Len; readonly meta?: any; }, Len>"],
    ["twoIndexLens", "takesTwoIndex", "{ readonly [k: string]: Len; readonly [n: number]: Len; }"],
    // The control of `numberIndexArrays`: the mapper refuses a number index signature alone as instantiated.
    ["numberIndexLens", "takesNumberIndex", "{ readonly [n: number]: Len; }"],
    ["lenOrHolderMapLens", "takesLenOrHolderMap", "ReadonlyMap<string, Len | { readonly inner: Len; readonly tag?: any; }>"],
    ["lenOrHolderIndexLens", "takesLenOrHolderIndex", "{ readonly [k: string]: Len | { readonly inner: Len; readonly tag?: any; }; }"],
  ] as const)("%s is refused by the instantiated residual, not by a flow (no accepted control exists)", async (name, callee, typeText) => {
    await callFlowsFixture(({ ctx, callOf }) => {
      const found = libraryCallFlowRefusal(ctx, callOf(name), callee)
      expect(found?.code, name).toBe("TSL-E305")
      expect(found?.message).toContain(`the parameter type \`${typeText}\` of ${callee} (a object type the mapper refuses) cannot be related to argument 1`)
      expect(found?.message).not.toContain("structural flow")
      expect(lost(lens), `Node: ${name} keeps length`).toBe(false)
    })
  })

  it("a nested occurrence of a type parameter whose constraint the checker cannot answer is related by the type parameter itself (R9b)", async () => {
    await callFlowsFixture(({ ctx, callOf }) => {
      const found = libraryCallFlowRefusal(ctx, callOf("nestedCircular"), "takesNestedCircular")
      expect(found?.code).toBe("TSL-E305")
      expect(found?.message).toContain("the parameter type `T` of takesNestedCircular (a type parameter whose constraint the checker cannot answer) cannot be related to argument 1")
    })
  })

  it("the unconstrained type parameter beside a constrained one is its instantiation, not `unknown`: the `U` member of `T | U` does not absorb the flow", async () => {
    await callFlowsFixture(({ ctx, callOf }) => {
      // As instantiated, `x` is `readonly number[] | Len` and the array is related to its own member (R2): only the substituted reading
      // (`Len | Len`) refuses. A `U` read as `unknown` would relate it vacuously (R8) and accept the call.
      expect(libraryCallFlowRefusal(ctx, callOf("eitherArray"), "takesEither")?.message).toContain("the constraint of its type parameter `T`")
    })
  })
})

/** T-FLOW-33 (C01.27): an argument the detached mapper does not map (`Readonly<Record<number, X>>`, a numeric index signature, TSL-E104;
 * `Readonly<Record<string, X>>` was the unmapped spelling here until T-P2-25 mapped it to a `map`; a Map whose keys are
 * records; a union of two Maps) is related by its checker type, never skipped: a union by each member, a Map or an object whose only
 * member is one index signature by its keys and values against the parameter's (as R1 compares two Maps), and anything else is a residual
 * (R9b) unless the parameter holds no declared record (R8). A member the mapper maps is related as any mapped argument is (R1 to R9).
 *
 * Every row has a Node witness: `value` is what the callee reads at the record-typed place (the record's values, the Map's keys), and a
 * callee that spreads one as a `Len` loses `length` exactly in the refused rows. */
describe("an argument the mapper does not map is related by its checker type, not skipped (T-FLOW-33, C01.27)", () => {
  const spreadLengths = (value: Iterable<unknown>): unknown[] => [...value].map((element) => ({ ...(element as object) } as { length?: number }).length)
  const lens = [{ length: 1 }, { length: 2 }]
  const xss = [[1, 2], [3]]
  const lost = (value: Iterable<unknown>): boolean => spreadLengths(value).some((length) => length === undefined)
  const through = (typeParameter: string): string => ` (the constraint of its type parameter \`${typeParameter}\`)`

  // [declaration, callee, argument text, flow fragment (undefined: accepted), what the callee reads at the record-typed place]
  const rows: ReadonlyArray<readonly [string, string, string, string | undefined, Iterable<unknown>]> = [
    ["lenRecordArrays", "takesLenRecord", "r", "(Readonly<Record<number, readonly number[]>>) into its parameter type Len at `(value)`: the value there is an array", xss],
    ["nestedRecord", "takesNestedRecord", "r", `(Readonly<Record<number, readonly number[]>>) into its parameter type Len${through("T")} at \`(value)\`: the value there is an array`, xss],
    ["lenKeyMapArrays", "takesLenKeyMap", "m", "(ReadonlyMap<readonly number[], string>) into its parameter type Len at `(key)`: the value there is an array", xss],
    // A union of two Maps: each member maps and is related as a mapped argument is (R1, or the Map comparison of the declared reading).
    ["unionMapArrays", "takesNestedMap", "m", `(Map<string, readonly number[]> | ReadonlyMap<string, number[]>) into its parameter type Len${through("T")} at \`(value)\`: the value there is an array`, xss],
    ["unionLenMapArrays", "takesLenMap", "m", "(Map<string, readonly number[]> | ReadonlyMap<string, number[]>) into its parameter type Map<string, Len> at `(value)`: the value there is an array", xss],
    // A callback the mapper does not map: what the callee passes (the record's values, arrays) against the callback's own parameter (R6).
    ["visitsArrays", "visitsArrayRecord", "(r: Readonly<Record<number, Len>>) => Object.keys(r).length", "((r: Readonly<Record<number, Len>>) => number) into its parameter type Len at `(param 1).(value)`: the value there is an array", xss],
    ["visitsArraysOrNone", "visitsArrayRecordOrNone", "(r: Readonly<Record<number, Len>> | undefined) => (r === undefined ? 0 : 1)", "((r: Readonly<Record<number, Len>> | undefined) => 0 | 1) into its parameter type Len at `(param 1).(value)`: the value there is an array", xss],
    ["visitsArrayPair", "visitsArrayRecordPair", "(p: readonly [Readonly<Record<number, Len>>, number]) => p[1]", "((p: readonly [Readonly<Record<number, Len>>, number]) => number) into its parameter type Len at `(param 1).[].(value)`: the value there is an array", xss],
    ["visitsArrayList", "visitsArrayRecordList", "(rs: ReadonlyArray<Readonly<Record<number, Len>>>) => rs.length", "((rs: ReadonlyArray<Readonly<Record<number, Len>>>) => number) into its parameter type Len at `(param 1).(type argument 1).(value)`: the value there is an array", xss],
    // A type argument the callee writes: the array it hands `accept` lands at the caller's `Len` (the reverse direction of the type argument).
    ["sinkOfLens", "feedsArrays", "sink", "(Sink<Len>) into its parameter type Len at `(type argument 1)`: the value there is an array", xss],
    // A callback's result the mapper does not map: the record of arrays it returns is read as a record of `Len`s (R6 at `(result)`).
    ["makesArrayRecord", "makesLenRecord", "() => r", "(() => Readonly<Record<number, readonly number[]>>) into its parameter type Len at `(result).(value)`: the value there is an array", xss],
    // A union with a member the mapper maps and one it does not: the flow of either member refuses (the checker lists the record member
    // first in both, so the flow is in the second member, then in the first).
    ["mapMemberFlows", "takesLenMapOrRecord", "m", "(Readonly<Record<number, Len>> | ReadonlyMap<string, readonly number[]>) into its parameter type Map<string, Len> at `(value)`: the value there is an array", xss],
    ["recordMemberFlows", "takesLenMapOrRecord", "m", "(Readonly<Record<number, readonly number[]>> | ReadonlyMap<string, Len>) into its parameter type Len at `(value)`: the value there is an array", xss],
    // The controls: the same callees with `Len` values (and keys), accepted.
    ["sameTagged", "takesTagged", "", undefined, lens],
    ["logsRecord", "logsAnything", "", undefined, []],
    ["sinkOfArrays", "feedsArrays", "", undefined, lens],
    ["lenRecordLens", "takesLenRecord", "r", undefined, lens],
    ["nestedRecordLens", "takesNestedRecord", "r", undefined, lens],
    ["lenKeyMapLens", "takesLenKeyMap", "m", undefined, lens],
    ["visitsLens", "visitsLenRecord", "", undefined, lens],
    ["visitsLensOrNone", "visitsLenRecordOrNone", "", undefined, lens],
    ["visitsLenPair", "visitsLenRecordPair", "", undefined, lens],
    ["visitsLenList", "visitsLenRecordList", "", undefined, lens],
  ]

  it.each(rows)("%s: Node and the relation agree", async (name, callee, argument, flow, value) => {
    await callFlowsFixture(({ ctx, callOf }) => {
      const found = libraryCallFlowRefusal(ctx, callOf(name), callee)
      if (flow === undefined) {
        expect(found, name).toBeUndefined()
        expect(ctx.diagnostics).toEqual([])
        expect(lost(value), `Node: ${name} keeps length`).toBe(false)
        return
      }
      expect(found?.code, name).toBe("TSL-E305")
      expect(found?.message).toContain(`structural flow of argument 1 of ${callee} ${flow}`)
      if (!flow.includes("the constraint of")) expect(found?.message).not.toContain("the constraint of its type parameter")
      // Located at the argument, not at the call.
      expect(found === undefined ? undefined : ctx.sf.text.slice(found.span.start, found.span.end)).toBe(argument)
      expect(ctx.diagnostics.filter((d) => d.code === "TSL-E305")).toHaveLength(1)
      expect(lost(value), `Node: ${name} loses length`).toBe(true)
    })
  })

  it("an index signature beside a property is not read by its index values alone: a residual (R9b), and Node loses `length` at the property", async () => {
    await callFlowsFixture(({ ctx, callOf, relationOf }) => {
      expect(relationOf("lenIndexWithArrayField")).toEqual({ k: "residual", kind: "type an argument the mapper does not map cannot be related to", typeText: "Readonly<Record<number, Len>>" })
      const found = libraryCallFlowRefusal(ctx, callOf("lenIndexWithArrayField"), "takesLenRecord")
      expect(found?.code).toBe("TSL-E305")
      expect(found?.message).toContain("the parameter type `Readonly<Record<number, Len>>` of takesLenRecord (a type an argument the mapper does not map cannot be related to) cannot be related to argument 1")
      expect(lost(Object.values({ a: { length: 1 }, extra: [1, 2] })), "Node: the callee reads `extra` as a Len").toBe(true)
    })
  })

  it("a lost read of the parts of a union or an intersection relates nothing that was not related (T-P6-663)", async () => {
    await callFlowsFixture(({ relationOf, ctx }) => {
      const names = [...ctx.sf.text.matchAll(/^export (?:const|function) (\w+)/gm)].map((match) => match[1]!)
      const whole = (type: Parameters<LowerContext["adapter"]["unionParts"]>[0]) => [type]
      const wrong: string[] = []
      const met = { unionParts: 0, intersectionParts: 0 }
      for (const name of names) {
        let relation: Relation
        try {
          relation = relationOf(name)
        } catch {
          continue // no call with an argument
        }
        if (relation.k === "related") continue
        for (const read of ["unionParts", "intersectionParts"] as const) {
          let asked = false
          const lost = relationOf(name, 0, undefined, { [read]: (type: Parameters<typeof whole>[0]) => ((asked = true), whole(type)) })
          if (asked) met[read] += 1
          if (lost.k === "related") wrong.push(`${name}: ${read}, ${lost.rule}`)
        }
      }
      expect(wrong).toEqual([])
      expect(Math.min(met.unionParts, met.intersectionParts), JSON.stringify(met)).toBeGreaterThan(2)
    })
  })

  it("relateArgument relates an argument it is given unmapped: a flow, or the rule that relates it", async () => {
    await callFlowsFixture(({ relationOf }) => {
      expect(relationOf("lenRecordArrays")).toMatchObject({ k: "flow", path: "(value)", kind: "an array" })
      expect(relationOf("lenKeyMapArrays")).toMatchObject({ k: "flow", path: "(key)", kind: "an array" })
      expect(relationOf("lenRecordLens")).toEqual({ k: "related", rule: "R1" })
      expect(relationOf("lenKeyMapLens")).toEqual({ k: "related", rule: "R1" })
      expect(relationOf("unionLenMapArrays")).toMatchObject({ k: "flow", path: "(value)", kind: "an array" })
    })
  })
})

/** Review round 1 of T-FLOW-33. F1: an argument whose only member is one index signature, against a parameter with a property or a
 * second index signature beside its string index, has its values related at EVERY member of the parameter (they land under any key:
 * `x.a`, `x[0]`), not at the string index alone. F2: rows for the mutation survivors of `relateUnmapped` (RA to RG, named per row). */
describe("review round 1 of T-FLOW-33", () => {
  const spreadLength = (value: unknown): number | undefined => ({ ...(value as object) } as { length?: number }).length
  const UNMAPPED_KIND = "type an argument the mapper does not map cannot be related to"

  describe("F1: an index-signature argument against a parameter with other members beside its string index", () => {
    const rows: ReadonlyArray<readonly [string, string, string | undefined]> = [
      ["optLenIdxArrays", "takesOptLenIdx", "(Readonly<Record<number, readonly number[]>>) into its parameter type Len | undefined at `a`: the value there is an array"],
      ["numIdxArrays", "takesNumIdx", "(Readonly<Record<number, readonly number[]>>) into its parameter type Len at `(value)`: the value there is an array"],
      ["optLenIdxLens", "takesOptLenIdx", undefined],
      ["numIdxLens", "takesNumIdx", undefined],
    ]
    it.each(rows)("%s: refused exactly when a value lands at a `Len` as an array", async (name, callee, flow) => {
      await callFlowsFixture(({ ctx, callOf }) => {
        const found = libraryCallFlowRefusal(ctx, callOf(name), callee)
        if (flow === undefined) {
          expect(found, name).toBeUndefined()
          expect(ctx.diagnostics).toEqual([])
          return
        }
        expect(found?.code, name).toBe("TSL-E305")
        expect(found?.message).toContain(`structural flow of argument 1 of ${callee} ${flow}`)
        expect(found === undefined ? undefined : ctx.sf.text.slice(found.span.start, found.span.end)).toBe("r")
      })
    })
    it("Node: the callee reads the record's values at `a` and at `0` as a `Len`, and a spread of one loses `length`", () => {
      const arrays: Readonly<Record<string, ReadonlyArray<number>>> = { a: [1, 2], 0: [3] }
      const lens: Readonly<Record<string, { readonly length: number }>> = { a: { length: 2 }, 0: { length: 1 } }
      expect(spreadLength(arrays.a)).toBeUndefined()
      expect(spreadLength(arrays[0])).toBeUndefined()
      expect(spreadLength(lens.a)).toBe(2)
      expect(spreadLength(lens[0])).toBe(1)
    })
  })

  describe("F2: the survivors of the first review's mutations of relateUnmapped", () => {
    it("RA: an argument assignable to no member of a union parameter is not related by a member that would relate it (`number`, R8)", async () => {
      await callFlowsFixture(({ ctx, callOf, relationOf }) => {
        // `Phantom` never reads its type argument, so the checker accepts the pair; the record is assignable to neither `Len` nor
        // `number`, so every member is related and the residual of `Len` is reported (R2 relates only through an assignable member).
        expect(relationOf("phantomRecord")).toEqual({ k: "residual", kind: UNMAPPED_KIND, typeText: "Len" })
        expect(libraryCallFlowRefusal(ctx, callOf("phantomRecord"), "takesPhantomLenOrNumber")?.code).toBe("TSL-E305")
      })
    })

    it("RB: two generic declarations with the same arity are not paired type argument by type argument", async () => {
      await callFlowsFixture(({ ctx, callOf, relationOf }) => {
        // `BoxA<Len>` and `BoxB<Len>` have equal type arguments, but `BoxA`'s `item` is an array that lands at `BoxB`'s `Len`.
        expect(relationOf("boxAIntoB")).toEqual({ k: "residual", kind: UNMAPPED_KIND, typeText: "BoxB<Len>" })
        expect(libraryCallFlowRefusal(ctx, callOf("boxAIntoB"), "takesBoxB")?.code).toBe("TSL-E305")
        // The control: one declaration, its type arguments related (R1).
        expect(relationOf("boxBIntoB")).toEqual({ k: "related", rule: "R1" })
        expect(libraryCallFlowRefusal(ctx, callOf("boxBIntoB"), "takesBoxB")).toBeUndefined()
        expect(spreadLength([1, 2]), "Node: `item` spread as a Len loses length").toBeUndefined()
      })
    })

    it("RG: tuples of one length whose slots differ in kind (required against optional or rest) are not related slot by slot", async () => {
      await callFlowsFixture(({ relationOf }) => {
        // Conservative: the slot pairing holds only for slots of one kind; anything else is a residual (R9b).
        expect(relationOf("requiredIntoOptPair")).toEqual({ k: "residual", kind: UNMAPPED_KIND, typeText: "readonly [Readonly<Record<number, Len>>, Readonly<Record<number, Len>>?]" })
        expect(relationOf("pairIntoRestPair")).toEqual({ k: "residual", kind: UNMAPPED_KIND, typeText: "readonly [Readonly<Record<number, Len>>, ...Readonly<Record<number, Len>>[]]" })
      })
    })

    it("RF: what was related only as long as an open pair could be is asked again when that pair is a flow (T-P6-663)", async () => {
      await callFlowsFixture(({ relationOf }) => {
        for (const name of ["keptBehindR", "keptBehindQ"]) expect(relationOf(name), name).toMatchObject({ k: "flow", kind: "an array" })
        expect(relationOf("keptLen")).toEqual({ k: "related", rule: "R2" })
      })
    })

    it("RF: a recursive type the mapper does not map is related, each pair of types once (T-P6-663)", async () => {
      await callFlowsFixture(({ ctx, callOf, relationOf }) => {
        // `Fb` is `Fa` under another name: what the callee hands to the function, and what it gets back, is what `Fa` says.
        expect(relationOf("faIntoFb")).toEqual({ k: "related", rule: "R6" })
        expect(libraryCallFlowRefusal(ctx, callOf("faIntoFb"), "takesFb")).toBeUndefined()
        // `Loop` holds nothing but a `Loop`, so no declared record.
        expect(relationOf("loopParam")).toEqual({ k: "related", rule: "R8" })
      })
    })

    it("RC: a union parameter whose assignable members give a flow and a residual reports the residual", async () => {
      await callFlowsFixture(({ ctx, callOf, relationOf }) => {
        expect(relationOf("recordOrWeakArrays")).toEqual({ k: "residual", kind: UNMAPPED_KIND, typeText: "{ readonly a?: Len; }" })
        expect(libraryCallFlowRefusal(ctx, callOf("recordOrWeakArrays"), "takesRecordOrWeak")?.message).toContain("the parameter type `{ readonly a?: Len; }` of takesRecordOrWeak")
      })
    })

    it("RD: an unmapped argument that meets a constrained type parameter below the top names the constraint in its flow", async () => {
      await callFlowsFixture(({ ctx, callOf }) => {
        const found = libraryCallFlowRefusal(ctx, callOf("recordListArrays"), "takesRecordList")
        expect(found?.code).toBe("TSL-E305")
        expect(found?.message).toContain("structural flow of argument 1 of takesRecordList (readonly Readonly<Record<number, readonly number[]>>[]) into its parameter type Len (the constraint of its type parameter `T`) at `(type argument 1).(value)`: the value there is an array")
        expect(libraryCallFlowRefusal(ctx, callOf("recordListLens"), "takesRecordList")).toBeUndefined()
        expect(spreadLength([1, 2]), "Node: a record value spread as a Len loses length").toBeUndefined()
      })
    })

    it("RE: a Map is not read as an object of one index signature (kinds differ: a residual, not the Map's values)", async () => {
      await callFlowsFixture(({ relationOf }) => {
        // At the top the checker refuses a Map for an index-signature object (an interface has no implicit index signature), so the
        // kinds can differ only below a type argument it does not compare (`Phantom`).
        expect(relationOf("phantomKeyMap")).toEqual({ k: "residual", kind: UNMAPPED_KIND, typeText: "{ readonly [k: string]: Len; }" })
      })
    })
  })
})

/** T-P2-25: a checker-typed `Readonly<Record<string, X>>` maps to a `map` (it was the unresolved mapped type TSL-E106 the T-FLOW-33 rows
 * above used as their unmapped argument; they now spell it with `number` keys, still refused TSL-E104). The string spelling takes the
 * mapped path: R1 compares two maps at `(value)`, as for `{ readonly [k: string]: X }` (`lenIndexArrays`). Against a parameter with a
 * property beside its string index (`takesOptLenIdx`) the mapper refuses the parameter type, so even the `Len` control is a residual:
 * conservative (T-FLOW-36's R7 relates a mapped RECORD argument there, not a map). */
describe("a Readonly<Record<string, X>> argument takes the mapped path (T-P2-25)", () => {
  const xss = [[1, 2], [3]]
  const lost = (value: Iterable<unknown>): boolean => [...value].some((element) => ({ ...(element as object) } as { length?: number }).length === undefined)

  it("an array value is a flow at `(value)`, R1 of two maps, and Node loses `length`", async () => {
    await callFlowsFixture(({ ctx, callOf, relationOf }) => {
      expect(relationOf("lenStringRecordArrays")).toMatchObject({ k: "flow", path: "(value)", kind: "an array" })
      const found = libraryCallFlowRefusal(ctx, callOf("lenStringRecordArrays"), "takesLenStringRecord")
      expect(found?.code).toBe("TSL-E305")
      expect(found?.message).toContain("structural flow of argument 1 of takesLenStringRecord ({ [key: string]: number[] }) into its parameter type { [key: string]: Len } at `(value)`: the value there is an array")
      expect(lost(xss), "Node: an array spread as a Len loses length").toBe(true)
    })
  })

  it("a `Len` value is related (R1) and the call is accepted", async () => {
    await callFlowsFixture(({ ctx, callOf, relationOf }) => {
      expect(relationOf("lenStringRecordLens")).toEqual({ k: "related", rule: "R1" })
      expect(libraryCallFlowRefusal(ctx, callOf("lenStringRecordLens"), "takesLenStringRecord")).toBeUndefined()
    })
  })

  it("against a property beside a string index the parameter type is refused by the mapper: the `Len` control is refused, conservatively", async () => {
    await callFlowsFixture(({ ctx, callOf }) => {
      const found = libraryCallFlowRefusal(ctx, callOf("optLenIdxStringLens"), "takesOptLenIdx")
      expect(found?.code).toBe("TSL-E305")
      expect(found?.message).toContain("the parameter type `{ readonly [k: string]: unknown; readonly a?: Len; }` of takesOptLenIdx (a object type the mapper refuses) cannot be related to argument 1")
    })
  })
})

/** T-FLOW-36 (C01.30): R7 relates a MAPPED record argument against the parameter's property of each field's name as well as against
 * its index signatures. `takesOptLenIdx`'s `unknown` index relates every field vacuously, while the callee reads `x.a` as a `Len`. */
describe("a mapped record argument against a parameter with a property beside its index signatures (T-FLOW-36)", () => {
  const spreadLength = (value: unknown): number | undefined => ({ ...(value as object) } as { length?: number }).length
  const rows: ReadonlyArray<readonly [string, string, string, string | undefined, unknown]> = [
    ["optLenIdxLiteral", "takesOptLenIdx", "{ a: [1, 2] }", "into its parameter type Len | undefined at `a`: the value there is an array", [1, 2]],
    ["optLenIdxRecord", "takesOptLenIdx", "o", "into its parameter type Len | undefined at `a`: the value there is an array", [1, 2]],
    ["lenBesideNumIdxArray", "takesLenBesideNumIdx", "{ a: [1, 2] }", "into its parameter type Len at `a`: the value there is an array", [1, 2]],
    // The controls: a `Len` at `a`, and an array under a key the parameter has no property for (only the `unknown` index reads it).
    ["optLenIdxLenLiteral", "takesOptLenIdx", "", undefined, { length: 2 }],
    ["optLenIdxOtherKey", "takesOptLenIdx", "", undefined, { length: 2 }],
    ["lenBesideNumIdxLen", "takesLenBesideNumIdx", "", undefined, { length: 2 }],
    // An array at `a` typed `Len | ReadonlyArray<number>`: the field's checker type (`number[]`) is assignable to the array member, which
    // relates it (R2); Node: the callee must narrow before it reads a `Len`, and the array it narrows to keeps `length` unspread.
    ["lenOrArrayBesideIdx", "takesLenOrArrayBesideIdx", "", undefined, { length: 2 }],
  ]
  it.each(rows)("%s: refused TSL-E305 at the argument exactly when an array lands at the property's `Len`", async (name, callee, argument, flow, atA) => {
    await callFlowsFixture(({ ctx, callOf }) => {
      const found = libraryCallFlowRefusal(ctx, callOf(name), callee)
      if (flow === undefined) {
        expect(found, name).toBeUndefined()
        expect(ctx.diagnostics).toEqual([])
        expect(spreadLength(atA), `Node: ${name} keeps length at \`a\``).toBe(2)
        return
      }
      expect(found?.code, name).toBe("TSL-E305")
      expect(found?.message).toContain(`structural flow of argument 1 of ${callee} (`)
      expect(found?.message).toContain(flow)
      expect(found === undefined ? undefined : ctx.sf.text.slice(found.span.start, found.span.end)).toBe(argument)
      expect(ctx.diagnostics.filter((d) => d.code === "TSL-E305")).toHaveLength(1)
      expect(spreadLength(atA), `Node: ${name} loses length at \`a\``).toBeUndefined()
    })
  })

  it("relates the mapped argument at the property: a flow at `a`, and R7 for the controls", async () => {
    await callFlowsFixture(({ relationOf }) => {
      expect(relationOf("optLenIdxLiteral")).toMatchObject({ k: "flow", path: "a", kind: "an array" })
      expect(relationOf("optLenIdxRecord")).toMatchObject({ k: "flow", path: "a", kind: "an array" })
      expect(relationOf("optLenIdxLenLiteral")).toEqual({ k: "related", rule: "R7" })
      expect(relationOf("optLenIdxOtherKey")).toEqual({ k: "related", rule: "R7" })
      expect(relationOf("lenOrArrayBesideIdx")).toEqual({ k: "related", rule: "R7" })
      // A property the relation cannot relate is a residual (R9b), not related by the `unknown` index.
      expect(relationOf("handledBesideIdx")).toMatchObject({ k: "residual", kind: "object type the mapper refuses" })
    })
  })
})

describe("a package callee whose parameter is a constrained type parameter, end to end (T-FLOW-22)", () => {
  const source = `${repositoryRoot()}/packages/front/test/fixtures/generic-constraint/package`

  /** The outcome of every declaration of the fixture's `input.ts`, with the package installed as `node_modules/tsl-shapes`. */
  async function outcomes(): Promise<Readonly<Record<string, string>>> {
    const dir = mkdtempSync(join(tmpdir(), "tsl-constraint-"))
    try {
      mkdirSync(join(dir, "node_modules/tsl-shapes"), { recursive: true })
      writeFileSync(join(dir, "node_modules/tsl-shapes/package.json"), JSON.stringify({ name: "tsl-shapes", version: "1.0.0", types: "index.d.ts", main: "index.js" }))
      writeFileSync(join(dir, "node_modules/tsl-shapes/index.d.ts"), readFileSync(`${source}/index.d.ts`, "utf8"))
      for (const file of ["input.ts", "tsconfig.json"]) writeFileSync(join(dir, file), readFileSync(`${source}/${file}`, "utf8"))
      const { outcomes: found } = await extractProgram(join(dir, "tsconfig.json"), { repoRoot: dir })
      return Object.fromEntries(found.map((o) => [o.decl.split("#")[1], `${o.status}:${o.codes.join("+")}`]))
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }

  it("is refused TSL-E305 where the constraint would hand the callee a non-record value as a record, and accepted by the relation where it holds records", async () => {
    const found = await outcomes()
    const refused = ["iterArrays", "iterTupleArray", "boundArray", "boundString", "chainedArrays", "secondArrays", "manyArrays", "circularArray", "explicitEmpty", "explicitUnknown",
      // T-FLOW-29: through the constraint where the declared parameter mentions the type parameter.
      "nestedArrays", "nestedBoxArray", "nestedMakerArray", "eitherArray", "nestedCircular", "nestedMapArrays", "nestedIndexArrays",
      // T-FLOW-33: a callback the detached mapper does not map is related by its checker type, not skipped.
      "visitsArrayRecord", "visitsArrayRecordOrNone", "visitsArrayRecordPair", "visitsArrayRecordList",
      // T-FLOW-33 review F1: an index-signature value lands at the callback parameter's property beside its string index.
      "visitsArrayRecordAtProperty",
      // T-FLOW-36: a mapped record argument's field lands at the parameter's property beside its `unknown` string index.
      "optLenIdxLiteral", "optLenIdxRecord"]
    // The relation accepts these (no TSL-E305); each then hands its parameter (a value another name holds) to the package
    // callee, an external with no `modifies` clause, which R-External refuses (T-P3-10, spec 007 §9, TSL-E309).
    const acceptedThenExternal = ["iterLens", "iterTupleLens", "boundLen", "chainedLens", "freeArrays", "secondFree", "manyLens", "nestedLens", "nestedBoxLen", "nestedVisitorLens", "eitherLen", "nestedMapLens", "nestedIndexLens"]
    // T-FLOW-36's control: a `Len` at `a`. The relation and R-External accept it; nothing fixes the package function's result (T-P6-89).
    const accepted = ["optLenIdxLen"]
    // T-FLOW-33's controls: the relation accepts them (`call-flows.test.ts` rows above), and the external's signature is then refused by the
    // mapper (its callback parameter is a numeric index signature, TSL-E104; the fixture spelled it `Readonly<Record<string, …>>`, an
    // unresolved mapped type TSL-E106, until T-P2-25 mapped that spelling), so no control of these shapes is extracted end to end.
    const unmappedSignature = ["visitsLenRecord", "visitsLenRecordOrNone", "visitsLenRecordPair", "visitsLenRecordList"]
    // T-FLOW-33 review F1's control: the relation accepts it; the callback's own parameter (an index signature beside a property) is
    // then refused by the type mapper (TSL-E104).
    const indexBesideProperty = ["visitsLenRecordAtProperty"]
    expect(Object.fromEntries(refused.map((name) => [name, found[name]]))).toEqual(Object.fromEntries(refused.map((name) => [name, "refused:TSL-E305"])))
    expect(Object.fromEntries(accepted.map((name) => [name, found[name]]))).toEqual(Object.fromEntries(accepted.map((name) => [name, "refused:TSL-E214"])))
    expect(Object.fromEntries(acceptedThenExternal.map((name) => [name, found[name]]))).toEqual(Object.fromEntries(acceptedThenExternal.map((name) => [name, "refused:TSL-E309"])))
    expect(Object.fromEntries(unmappedSignature.map((name) => [name, found[name]]))).toEqual(Object.fromEntries(unmappedSignature.map((name) => [name, "refused:TSL-E104"])))
    expect(Object.fromEntries(indexBesideProperty.map((name) => [name, found[name]]))).toEqual(Object.fromEntries(indexBesideProperty.map((name) => [name, "refused:TSL-E104"])))
    expect(Object.keys(found).filter((name) => name !== "Len" && name !== "Xss").sort()).toEqual([...refused, ...accepted, ...acceptedThenExternal, ...unmappedSignature, ...indexBesideProperty].sort())
  })
})
