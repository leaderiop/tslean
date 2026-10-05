import { Checker } from "typescript/unstable/sync"
import { afterEach, describe, expect, it } from "vitest"
import { SyntaxKind } from "../src/tsapi.ts"
import type { Node } from "../src/tsapi.ts"
import { collectTypeDecls, createTypeMapContext, withDetachedMapper } from "../src/types.ts"
import { makeLowerContext, type LowerContext } from "../src/lower/context.ts"
import type { Diagnostic, TsirType } from "@ts-lean/tsir"
import { lowerOpaqueCall, relateArgument, type Relation } from "../src/lower/call-flows.ts"
import { libraryRegistry } from "../src/registry/index.ts"
import { withProject } from "../src/project.ts"

/** The relation, through its one entry point (T-FLOW-08): the refusal of an opaque call over `node`, or undefined. */
function libraryCallFlowRefusal(ctx: LowerContext, node: Node, callee: string): Diagnostic | undefined {
  const built = lowerOpaqueCall(ctx, { call: node }, { libCall: { model: "pkg:test/probe#call" as never, receiver: null, args: [], type: { k: "prim", name: "number" } as never } }, node, callee)
  return "code" in built ? built : undefined
}

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

interface Fixture {
  readonly ctx: LowerContext
  /** The first call or `new` below the declaration `name` of input.ts. */
  readonly callOf: (name: string) => Node
  /** The relation of argument `index` of the first call below `name` to the parameter type of its resolved signature. */
  readonly relationOf: (name: string, index?: number, argMapped?: TsirType) => Relation
}

async function callFlowsFixture<A>(use: (fixture: Fixture) => A): Promise<A> {
  const registry = await libraryRegistry
  return withProject(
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
      const relationOf = (name: string, index = 0, supplied?: TsirType): Relation => {
        const call = callOf(name)
        const argument = (call as unknown as { arguments: readonly Node[] }).arguments[index] as Node
        const signature = adapter.resolvedSignature(call)
        return withDetachedMapper(types, (scratch) => {
          const arg = adapter.typeAt(argument)
          const param = signature === undefined ? undefined : adapter.parameterType(signature, index)
          if (arg === undefined || param === undefined) throw new Error(`${name}: argument ${index + 1} has no checker type`)
          const argMapped = supplied ?? scratch.map(arg, argument)
          if (argMapped === undefined) throw new Error(`${name}: argument ${index + 1} does not map`)
          return relateArgument(adapter, types, scratch, arg, argMapped, param, argument)
        })
      }
      return use({ ctx, callOf, relationOf })
    },
  )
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
    ["values", "Object.values", "{ field: xs }", "argument 1 of Object.values (RecordField) into its parameter type Len at `field`: the value there is an array"],
    ["replaceCallback", "replace", "(m: Len) => `${({ ...m }).length}`", "argument 2 of replace ((Len) => string) into its parameter type Len at `(param 1)`: the value there is a string"],
  ])("%s is refused with TSL-E305, located at the argument", async (name, callee, argument, flow) => {
    await callFlowsFixture(({ ctx, callOf }) => {
      const found = libraryCallFlowRefusal(ctx, callOf(name), callee)
      expect(found, name).toBeDefined()
      expect(found?.code).toBe("TSL-E305")
      expect(found?.message).toContain(`structural flow of ${flow}, not an object record`)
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
    ["R4", "fromLiteral", 0, "[]", "a string"],
    ["R4", "arrayLikeArgument", 0, "[]", "an array"],
    ["R4", "enumArgument", 0, "[]", "a string"],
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
    ["deepTuple", "type nested deeper than 8 levels", "any"],
    ["objectWithRecord", "object type the mapper refuses", "{ readonly inner: Len; readonly meta?: any; }"],
    ["objectWithUnion", "object type the mapper refuses", "{ readonly a: string | Len; readonly meta?: any; }"],
    ["objectWithCallable", "object type the mapper refuses", "{ readonly f: () => Len; readonly meta?: any; }"],
    ["nestedIndexed", "object type the mapper refuses", "{ readonly q: { readonly [k: string]: Len; readonly meta?: any; }; readonly meta?: any; }"],
    ["intersectionRecord", "object type the mapper refuses", "{ readonly p: ReadonlyArray<Len> & { readonly meta?: any; }; readonly meta?: any; }"],
    ["callableObject", "object type the mapper refuses", "(n: number, ...rest: any[]) => Len"],
    ["loopParam", "object type the mapper refuses", "Loop"],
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
      ["okReplaceRest", 1, "R6"],
    ] as const)("%s, whose parameters reach no declared record, is related by %s", async (name, index, rule) => {
      await callFlowsFixture(({ relationOf }) => {
        expect(relationOf(name, index)).toEqual({ k: "related", rule })
      })
    })

    it("a rest parameter of the argument function receives every remaining argument, each of the element type", async () => {
      await callFlowsFixture(({ ctx, callOf, relationOf }) => {
        // `String#replace`'s callback passes `...args: any[]`: a rest parameter of records is reached.
        expect(relationOf("replaceRest", 1)).toEqual({ k: "residual", kind: callback, typeText: "any" })
        expect(libraryCallFlowRefusal(ctx, callOf("replaceRest"), "replace")?.code).toBe("TSL-E305")
        ctx.diagnostics.length = 0
        // Numbers reach no record.
        expect(libraryCallFlowRefusal(ctx, callOf("okReplaceRest"), "replace")).toBeUndefined()
        // A callee that passes strings through a mapped rest parameter: a string lands at the element `Len`.
        expect(relationOf("restOfStrings")).toMatchObject({ k: "flow", path: "(param 2).[]", kind: "a string" })
        expect(relationOf("okRestOfStrings")).toEqual({ k: "related", rule: "R1" })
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
        expect(relationOf("restBeyond")).toMatchObject({ k: "flow", path: "(param 2)", kind: "a string" })
        expect(relationOf("restBeyondLate")).toMatchObject({ k: "flow", path: "(param 3)", kind: "a string" })
        expect(relationOf("okRestBeyond")).toEqual({ k: "related", rule: "R6" })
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

    it.each([
      ["templateParam", "R8"],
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
