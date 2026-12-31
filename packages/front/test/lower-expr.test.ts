import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import type { ArrayItem, Assumption, Diagnostic, TsirExpr, TsirType } from "@ts-lean/tsir"
import { SyntaxKind } from "../src/tsapi.ts"
import type { Node } from "../src/tsapi.ts"
import { collectTypeDecls, createTypeMapContext } from "../src/types.ts"
import { beginDeclaration, bindLocal, withLocalScope, type LowerContext } from "../src/lower/context.ts"
import { makeLowerContext } from "../src/lower/lowerers.ts"
import { lowerExpr } from "../src/lower/expr.ts"
import { libraryRegistry } from "../src/registry/index.ts"
import { withProject } from "../src/project.ts"
import { extractProgram, type ExtractResult } from "../src/extract.ts"
import { wholeStack } from "./support/whole-stack.ts"
import { closeKeptChecker, onKeptChecker } from "./support/kept-checker.ts"

afterAll(closeKeptChecker)

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

interface Fixture {
  ctx: LowerContext
  lowerByName: (name: string, opts?: { clearDecls?: boolean }) => TsirExpr | Diagnostic
  findNode: (text: string, kind: SyntaxKind) => Node
  lowerNode: (node: Node) => TsirExpr | Diagnostic
  diagnostics: readonly Diagnostic[]
  assumptions: readonly Assumption[]
}

async function exprFixture<A>(use: (fixture: Fixture) => A): Promise<A> {
  // The registry loads asynchronously, before the checker session opens: the
  // RPC channel closes when the synchronous withProject callback returns.
  const registry = await libraryRegistry
  return onKeptChecker(() => withProject(
    { repoRoot: repositoryRoot(), tsconfig: "packages/front/test/fixtures/expr/tsconfig.json" },
    ({ adapter, program, sourceFiles }) => {
      const sourceFile = sourceFiles.find((file) => file.fileName.endsWith("/fixtures/expr/input.ts"))
      if (sourceFile === undefined) throw new Error("fixture input.ts not found")
      const typesCtx = createTypeMapContext({ adapter, sourceFile, sourceFiles, repoRoot: repositoryRoot() })
      collectTypeDecls(typesCtx, sourceFiles)
      const declIds = new Set<`v:${string}#${string}`>()
      const ctx = makeLowerContext({
        adapter,
        program,
        sf: sourceFile,
        sourceFiles,
        repoRoot: repositoryRoot(),
        declIds,
        diagnostics: [],
        assumptions: [],
        registry,
        types: typesCtx,
      })
      const findNode = (text: string, kind: SyntaxKind): Node => {
        let hit: Node | undefined
        sourceFile.forEachChild(function visit(node: Node) {
          if (hit !== undefined) return
          if (node.kind !== kind) {
            node.forEachChild(visit)
            return
          }
          // Identifier-style nodes carry `.text`; compound expressions only
          // expose getText().
          const direct = (node as unknown as { text?: string }).text
          if (text === "" ? direct === undefined || direct === text : direct === text) hit = node
          if (hit === undefined) {
            const rendered = node.getText()
            if (text !== "" && rendered === text) hit = node
          }
          if (hit === undefined) node.forEachChild(visit)
        })
        if (hit === undefined) throw new Error(`node ${text} (kind ${kind}) not found`)
        return hit
      }
      const lowerByName = (name: string, opts?: { clearDecls?: boolean }): TsirExpr | Diagnostic => {
        // Each fixture constant is its own declaration: local ids are numbered
        // afresh (T-P0-58).
        beginDeclaration(ctx)
        let hit: Node | undefined
        sourceFile.forEachChild(function visit(node: Node) {
          if (hit !== undefined) return
          if (node.kind !== SyntaxKind.VariableStatement) {
            node.forEachChild(visit)
            return
          }
          const statement = node as unknown as {
            declarationList?: { declarations?: readonly { name?: { text?: string }; initializer?: Node }[] }
          }
          const declaration = statement.declarationList?.declarations?.[0]
          if (declaration?.name?.text !== name) {
            node.forEachChild(visit)
            return
          }
          if (declaration.initializer === undefined) {
            node.forEachChild(visit)
            return
          }
          hit = declaration.initializer
        })
        if (hit === undefined) throw new Error(`fixture const ${name} not found`)
        if (opts?.clearDecls === true) declIds.clear()
        // Arrow initializers lower at BODY level with parameters bound in
        // the scope, mirroring how the statement lowering introduces them.
        if (hit.kind === SyntaxKind.ArrowFunction) {
          const view = hit as unknown as {
            parameters: readonly { name: Node }[]
            body: Node
          }
          return withLocalScope(ctx, () => {
            for (const parameter of view.parameters) {
              bindLocal(ctx, parameter.name, (parameter.name as unknown as { text: string }).text)
            }
            return lowerExpr(ctx, view.body)
          })
        }
        return lowerExpr(ctx, hit)
      }
      return use({
        ctx,
        lowerByName,
        findNode,
        lowerNode: (node) => lowerExpr(ctx, node),
        diagnostics: ctx.diagnostics,
        assumptions: ctx.assumptions,
      })
    },
  ))
}

function asExpr(value: TsirExpr | Diagnostic): TsirExpr {
  if ("code" in value) {
    writeFileSync("/tmp/expr-diags.log", JSON.stringify(value) + "\n")
  }
  expect(value).not.toHaveProperty("code")
  return value as TsirExpr
}

describe("lowerExpr literals and constants", () => {
  it("lowers primitive literals", async () => {
    await exprFixture(({ lowerByName }) => {
      expect(asExpr(lowerByName("numLit"))).toMatchObject({ k: "lit", value: 42, type: { k: "lit", value: 42 } })
      expect(asExpr(lowerByName("strLit"))).toMatchObject({ k: "lit", value: "hello", type: { k: "lit", value: "hello" } })
      expect(asExpr(lowerByName("boolLit"))).toMatchObject({ k: "lit", value: true, type: { k: "lit", value: true } })
      expect(asExpr(lowerByName("nullLit"))).toMatchObject({ k: "lit", value: null })
      expect(asExpr(lowerByName("bigintLit"))).toMatchObject({ k: "lit", value: { bigint: "1" } })
    })
  })

  it("lowers library constants to libConst nodes", async () => {
    await exprFixture(({ lowerByName }) => {
      expect(asExpr(lowerByName("nanConst"))).toMatchObject({ k: "libConst", model: "lib:es/NaN#value" })
      expect(asExpr(lowerByName("piConst"))).toMatchObject({ k: "libConst", model: "lib:es/Math#PI" })
      expect(asExpr(lowerByName("maxSafeConst"))).toMatchObject({
        k: "libConst",
        model: "lib:es/Number#MAX_SAFE_INTEGER",
      })
      expect(asExpr(lowerByName("undefConst"))).toMatchObject({ k: "libConst", model: "lib:es/undefined#value" })
    })
  })

  it("attaches spans and types to every node", async () => {
    await exprFixture(({ lowerByName }) => {
      const expr = asExpr(lowerByName("numLit"))
      expect(expr.span.file.endsWith("input.ts")).toBe(true)
      expect(expr.span.line).toBeGreaterThan(0)
      expect(expr.type).toEqual({ k: "lit", value: 42 })
    })
  })
})

describe("lowerExpr operators", () => {
  it("lowers numeric + to num add", async () => {
    await exprFixture(({ lowerByName }) => {
      const expr = asExpr(lowerByName("numAdd"))
      expect(expr).toMatchObject({ k: "num", op: "add" })
      const args = (expr as unknown as { args: TsirExpr[] }).args
      expect(args[0]).toMatchObject({ k: "var", ref: "l:x" })
      expect(args[1]).toMatchObject({ k: "var", ref: "l:y" })
    })
  })

  it("lowers string + to strConcat", async () => {
    await exprFixture(({ lowerByName }) => {
      const expr = asExpr(lowerByName("strConcat"))
      expect(expr).toMatchObject({ k: "strConcat", parts: [{ k: "var", ref: "l:s" }, { k: "lit", value: "!" }] })
    })
  })

  it("refuses boolean + boolean (TSL-E212)", async () => {
    await exprFixture(({ lowerByName, diagnostics }) => {
      expect(lowerByName("badPlus")).toHaveProperty("code", "TSL-E212")
      expect(diagnostics.map((d) => d.code)).toContain("TSL-E212")
    })
  })

  it("lowers arithmetic, comparisons and numeric equality", async () => {
    await exprFixture(({ lowerByName }) => {
      expect(asExpr(lowerByName("subMul"))).toMatchObject({
        k: "num",
        op: "sub",
        args: [{ k: "var" }, { k: "num", op: "mul" }],
      })
      expect(asExpr(lowerByName("divMod"))).toMatchObject({
        k: "num",
        op: "mod",
        args: [{ k: "num", op: "div" }, { k: "lit", value: 3 }],
      })
      expect(asExpr(lowerByName("cmp"))).toMatchObject({ k: "num", op: "le" })
      expect(asExpr(lowerByName("numEq"))).toMatchObject({ k: "num", op: "eq" })
      expect(asExpr(lowerByName("numNe"))).toMatchObject({ k: "num", op: "ne" })
    })
  })

  it("lowers strict string equality to eq", async () => {
    await exprFixture(({ lowerByName }) => {
      expect(asExpr(lowerByName("strEq"))).toMatchObject({ k: "eq", strict: true, negate: false })
    })
  })

  it("lowers logic operators with distinct nullish", async () => {
    await exprFixture(({ lowerByName }) => {
      expect(asExpr(lowerByName("nullishExpr"))).toMatchObject({ k: "logic", op: "nullish" })
      expect(asExpr(lowerByName("logicAnd"))).toMatchObject({ k: "logic", op: "and" })
    })
  })
})

describe("lowerExpr conditionals, unary, type tests", () => {
  it("lowers the conditional expression", async () => {
    await exprFixture(({ lowerByName }) => {
      const expr = asExpr(lowerByName("condExpr"))
      expect(expr).toMatchObject({ k: "cond", then: { k: "lit", value: "pos" }, else: { k: "lit", value: "neg" } })
    })
  })

  it("lowers ! to not and unary - to num neg", async () => {
    await exprFixture(({ lowerByName }) => {
      expect(asExpr(lowerByName("notIt"))).toMatchObject({ k: "not" })
      expect(asExpr(lowerByName("negIt"))).toMatchObject({ k: "num", op: "neg" })
    })
  })

  it("lowers typeof comparisons to typeTest, including negation", async () => {
    await exprFixture(({ lowerByName }) => {
      const test = asExpr(lowerByName("typeofTest"))
      expect(test).toMatchObject({ k: "typeTest", op: "typeof", value: "string" })
      const negated = asExpr(lowerByName("typeofNegTest"))
      expect(negated.k).toBe("not")
      expect((negated as unknown as { arg: TsirExpr }).arg).toMatchObject({ k: "typeTest", op: "typeof", value: "number" })
    })
  })

  it("lowers tag comparisons and Array.isArray to typeTest", async () => {
    await exprFixture(({ lowerByName }) => {
      expect(asExpr(lowerByName("tagTest"))).toMatchObject({ k: "typeTest", op: "tagEq", value: "A" })
      expect(asExpr(lowerByName("isArrayTest"))).toMatchObject({ k: "typeTest", op: "isArray" })
    })
  })
})

describe("lowerExpr collections, fields, lambdas, casts", () => {
  it("lowers array literals with spread", async () => {
    await exprFixture(({ lowerByName }) => {
      const expr = asExpr(lowerByName("arrLit"))
      expect(expr).toMatchObject({
        k: "array",
        items: [
          { k: "item", value: { k: "var", ref: "l:x" } },
          { k: "item", value: { k: "var", ref: "l:y" } },
        ],
      })
      const spread = asExpr(lowerByName("spreadArr"))
      const spreadShape = spread as unknown as { items?: ArrayItem[] }
      expect(spreadShape.items?.[0]).toMatchObject({ k: "spread" })
    })
  })

  it("lowers object literals to a record ref and spread to spreadUpdate", async () => {
    await exprFixture(({ lowerByName }) => {
      const expr = asExpr(lowerByName("objLit"))
      expect(expr.k).toBe("object")
      expect(asExpr(lowerByName("spreadObj")).k).toBe("spreadUpdate")
    })
  })

  it("lowers shorthand properties as { name, value: var } in source order (T-P0-24)", async () => {
    await exprFixture(({ lowerByName }) => {
      const both = asExpr(lowerByName("shortA")) as unknown as { k: string; fields: { name: string; value: TsirExpr }[] }
      expect(both.k).toBe("object")
      expect(both.fields.map((f) => f.name)).toEqual(["a", "b"])
      expect(both.fields[0]?.value).toMatchObject({ k: "var", ref: "l:a" })
      expect(both.fields[1]?.value).toMatchObject({ k: "var", ref: "l:b" })
      const mixed = asExpr(lowerByName("shortMixed")) as unknown as { fields: { name: string; value: TsirExpr }[] }
      expect(mixed.fields.map((f) => f.name)).toEqual(["a", "b"])
      expect(mixed.fields[0]?.value).toMatchObject({ k: "var", ref: "l:a" })
      expect(mixed.fields[1]?.value).toMatchObject({ k: "lit", value: 1 })
      const spread = asExpr(lowerByName("shortSpread")) as unknown as { k: string; fields: { name: string; value: TsirExpr }[] }
      expect(spread.k).toBe("spreadUpdate")
      expect(spread.fields.map((f) => f.name)).toEqual(["a"])
      expect(spread.fields[0]?.value).toMatchObject({ k: "var", ref: "l:a" })
    })
  })

  it("refuses object-literal members it cannot lower instead of dropping them (T-P0-24)", async () => {
    await exprFixture(({ lowerByName, diagnostics }) => {
      const accessor = lowerByName("withMethod")
      expect(accessor).toMatchObject({ code: "TSL-E214" })
      expect((accessor as Diagnostic).message).toContain("a `get` accessor in an object literal")
      expect(diagnostics.filter((d) => d.code === "TSL-E214")).toHaveLength(1)
    })
  })

  it("keeps the receiver of a member-call extCall; static members have none (T-P0-23)", async () => {
    await exprFixture(({ lowerByName }) => {
      // `find` on a read-only array lowers to the facade libCall in every
      // function (T-P2-22 lifted the recursion gate); the receiver is kept.
      const find = asExpr(lowerByName("findFirst")) as unknown as { k: string; model: string; receiver?: TsirExpr; args: TsirExpr[] }
      expect(find.k).toBe("libCall")
      expect(find.model).toBe("lib:es/ReadonlyArray#prototype.find")
      expect(find.receiver).toMatchObject({ k: "var", ref: "l:xs" })
      expect(find.args).toHaveLength(1)
      expect(find.args[0]).toMatchObject({ k: "var", ref: "l:f" })

      // T-P2-30: an index callback is the index-passing facade form; a callback
      // that reads the array argument stays the opaque external, receiver kept.
      const indexed = asExpr(lowerByName("everyWithIndex")) as unknown as { k: string; model: string; receiver?: TsirExpr; args: TsirExpr[] }
      expect(indexed.k).toBe("libCall")
      expect(indexed.model).toBe("lib:es/ReadonlyArray#prototype.every")
      expect(indexed.receiver).toMatchObject({ k: "var", ref: "l:xs" })
      expect(indexed.args).toHaveLength(1)

      const withArray = asExpr(lowerByName("everyWithArray")) as unknown as { k: string; ext: string; receiver?: TsirExpr; args: TsirExpr[] }
      expect(withArray.k).toBe("extCall")
      expect(withArray.ext).toBe("x:es/ReadonlyArray#prototype.every")
      expect(withArray.receiver).toMatchObject({ k: "var", ref: "l:xs" })
      expect(withArray.args).toHaveLength(1)

      // The read-only `slice` is a facade row too (T-P2-30); its receiver is kept.
      const chained = asExpr(lowerByName("chainedFind")) as unknown as { k: string; receiver?: { k: string; model: string; receiver?: TsirExpr } }
      expect(chained.receiver).toMatchObject({ k: "libCall", model: "lib:es/ReadonlyArray#prototype.slice", receiver: { k: "var", ref: "l:xs" } })

      const isSafeInteger = asExpr(lowerByName("staticIsSafeInteger")) as unknown as { k: string; ext: string; receiver?: TsirExpr }
      expect(isSafeInteger.k).toBe("extCall")
      expect(isSafeInteger.ext).toBe("x:es/NumberConstructor#isSafeInteger")
      expect("receiver" in isSafeInteger).toBe(false)
    })
  })

  it("a rest-parameter callback lambda lowers as a closure of one flagged list parameter (T-CHK-25; T-CHK-21 refused it TSL-E230); the translator refuses its flow into `every`'s three-argument slot by TSL-E512", async () => {
    await exprFixture(({ lowerByName }) => {
      const lowered = lowerByName("everyWithRest")
      expect(lowered).toMatchObject({ k: "extCall" })
      const lambda = (lowered as unknown as { args: ReadonlyArray<{ k: string; params: ReadonlyArray<{ rest?: boolean }> }> }).args[0]
      expect(lambda?.k).toBe("lambda")
      expect(lambda?.params).toMatchObject([{ rest: true }])
    })
  })

  it("an optional key typed by an enum is not an explicit undefined; one typed `number | undefined` is (TSL-E216, T-CHK-04)", async () => {
    await exprFixture(({ lowerByName }) => {
      // Pinned: the enum's members are read from the type, none of them is `undefined`.
      expect(asExpr(lowerByName("enumOptMerge"))).toMatchObject({ k: "spreadMerge" })
      expect(lowerByName("undefSpread")).toMatchObject({ code: "TSL-E216" })
    })
  })

  it("an alias that hides `undefined` in an optional key is refused, and a panic reading its members fails loudly (TSL-E216, T-CHK-04)", async () => {
    await exprFixture(({ ctx, lowerByName, findNode }) => {
      expect(lowerByName("aliasOptMerge")).toMatchObject({ code: "TSL-E216" })
      // A native panic in the union's `isUnionType` while the written type of the key is read: the
      // adapter contains it as `[type]`, which would read as "no member is undefined".
      // (Not in its `getTypes`: the adapter keeps the members of a union that it has read, T-P6-484.)
      const union = ctx.adapter.typeAt(findNode("MaybeNum", SyntaxKind.Identifier))
      const prototype = Object.getPrototypeOf(union) as { isUnionType: (this: unknown) => unknown }
      const original = prototype.isUnionType
      prototype.isUnionType = function (this: unknown) {
        if (wholeStack().includes("typeNodeMayBeUndefined")) throw new Error("injected checker panic")
        return original.call(this)
      }
      try {
        expect(() => lowerByName("aliasOptMerge")).toThrow(/checker panicked/)
      } finally {
        prototype.isUnionType = original
      }
      expect(lowerByName("aliasOptMerge")).toMatchObject({ code: "TSL-E216" })
    })
  })

  it("a computed key is a program constant when it is a `const` and refused when it is a `let` (T-CHK-04)", async () => {
    await exprFixture(({ lowerByName }) => {
      // At an index signature the literal is the map of its entries (T-P6-185): the pair's key is the constant's value.
      expect(asExpr(lowerByName("constKeyed"))).toMatchObject({ k: "libCall", form: "Object.fromEntries:record", args: [{ items: [{ value: { items: [{ value: { value: "k" } }, { value: { value: 1 } }] } }] }] })
      const refused = lowerByName("letKeyed")
      expect(refused).toMatchObject({ code: "TSL-E214" })
      expect((refused as Diagnostic).message).toContain("not a `const`")
    })
  })

  it("lowers Math.max / Math.min / Math.floor member calls to receiver-less libCalls (T-P2-18)", async () => {
    await exprFixture(({ lowerByName }) => {
      const max = asExpr(lowerByName("mathMax")) as unknown as { k: string; model: string; receiver: unknown; args: TsirExpr[] }
      expect(max).toMatchObject({ k: "libCall", model: "lib:es/Math#max", receiver: null })
      expect(max.args).toHaveLength(2)
      const min3 = asExpr(lowerByName("mathMin3")) as unknown as { k: string; model: string; receiver: unknown; args: TsirExpr[] }
      expect(min3).toMatchObject({ k: "libCall", model: "lib:es/Math#min", receiver: null })
      expect(min3.args).toHaveLength(3)
      expect(asExpr(lowerByName("mathMaxNone"))).toMatchObject({ k: "libCall", model: "lib:es/Math#max", receiver: null, args: [] })
      expect(asExpr(lowerByName("mathFloor"))).toMatchObject({ k: "libCall", model: "lib:es/Math#floor", receiver: null })
    })
  })

  it("lowers Math.ceil / trunc / round / sign / pow to receiver-less libCalls, one argument per parameter (T-P2-20)", async () => {
    await exprFixture(({ lowerByName }) => {
      for (const [name, member, arity] of [["mathCeil", "ceil", 1], ["mathTrunc", "trunc", 1], ["mathRound", "round", 1], ["mathSign", "sign", 1], ["mathPow", "pow", 2]] as const) {
        const call = asExpr(lowerByName(name)) as unknown as { k: string; model: string; receiver: unknown; args: TsirExpr[] }
        expect(call).toMatchObject({ k: "libCall", model: `lib:es/Math#${member}`, receiver: null })
        expect(call.args).toHaveLength(arity)
      }
    })
  })

  it("refuses a spread argument of Math.pow instead of dropping it (TSL-E214)", async () => {
    await exprFixture(({ lowerByName }) => {
      expect(lowerByName("mathPowSpread")).toHaveProperty("code", "TSL-E214")
    })
  })

  it("refuses a spread argument of Math.max instead of dropping it (TSL-E214)", async () => {
    await exprFixture(({ lowerByName }) => {
      expect(lowerByName("mathMaxSpread")).toHaveProperty("code", "TSL-E214")
    })
  })

  it("lowers element access, field access and optional chains", async () => {
    await exprFixture(({ lowerByName }) => {
      expect(asExpr(lowerByName("elemAccess"))).toMatchObject({ k: "index" })
      expect(asExpr(lowerByName("fieldAccess"))).toMatchObject({
        k: "field",
        obj: { k: "field", name: "a" },
        name: "b",
        optionalChain: false,
      })
      expect(asExpr(lowerByName("optChain"))).toMatchObject({ k: "field", optionalChain: true })
    })
  })

  it("lowers lambdas with captures", async () => {
    await exprFixture(({ lowerByName }) => {
      const expr = asExpr(lowerByName("outerLambda"))
      expect(expr).toMatchObject({ k: "lambda" })
      const lambda = expr as unknown as {
        params: { id: string; name: string }[]
        body: TsirExpr
        captures: string[]
      }
      expect(lambda.params.map((p) => p.name)).toEqual(["y"])
      const add = lambda.body as unknown as { args?: { k: string; ref: string }[] }
      expect(add.args?.[0]?.ref).toBe("l:x")
      expect(lambda.captures).toContain("l:x")
    })
  })

  it("records as and ! as assumptions and erases satisfies", async () => {
    await exprFixture(({ lowerByName, assumptions }) => {
      const cast = asExpr(lowerByName("asCast"))
      expect(cast).toMatchObject({ k: "assumeCast", to: { k: "num" } })
      expect(assumptions.some((a) => a.k === "cast")).toBe(true)
      const nonNull = asExpr(lowerByName("nonNullCast"))
      expect(nonNull).toMatchObject({ k: "assumeCast" })
      expect(assumptions.some((a) => a.k === "nonNull")).toBe(true)
      const erased = asExpr(lowerByName("satisfied"))
      expect(erased).toMatchObject({ k: "var", ref: "l:o" })
      expect(assumptions.filter((a) => a.k === "cast").length).toBe(1)
    })
  })

  it("lowers template literals to strConcat", async () => {
    await exprFixture(({ lowerByName }) => {
      const expr = asExpr(lowerByName("tplUse"))
      expect(expr).toMatchObject({ k: "strConcat" })
      const parts = (expr as unknown as { parts: TsirExpr[] }).parts
      expect(parts[0]).toMatchObject({ k: "lit", value: "s=" })
      expect(parts[1]).toMatchObject({ k: "var", ref: "l:s" })
    })
  })

  it("lowers calls to collected declarations and library calls through the registry", async () => {
    await exprFixture(({ lowerByName }) => {
      const inner = asExpr(lowerByName("outerLambda")) as unknown as { body: TsirExpr }
      const body = inner.body as unknown as { args?: TsirExpr[] }
      if (body.args === undefined) throw new Error("outerLambda body is not a numeric add")
      expect(body.args[0]).toMatchObject({ k: "var", ref: "l:x" })
    })
  })
})

describe("lowerExpr refusals", () => {
  it("refuses loose equality (TSL-E200)", async () => {
    await exprFixture(({ lowerByName }) => {
      expect(lowerByName("looseCmp")).toHaveProperty("code", "TSL-E200")
    })
  })

  it("refuses the in operator (TSL-E201)", async () => {
    await exprFixture(({ lowerByName }) => {
      expect(lowerByName("inOp")).toHaveProperty("code", "TSL-E201")
    })
  })

  describe("calls resolved through the catalogue (T-BLT-03)", () => {
    const refusal = (value: TsirExpr | Diagnostic): Diagnostic => {
      expect(value).toHaveProperty("code")
      return value as Diagnostic
    }

    it("(a) `new Map<string, number>(m)` over a Map of the same types lowers to the Map.new:copy libCall (T-BLT-08; T-P2-59)", async () => {
      await exprFixture(({ lowerByName }) => {
        expect(asExpr(lowerByName("newMapFromMap"))).toMatchObject({ k: "libCall", model: "lib:es/Map#constructor", form: "Map.new:copy", args: [{ type: { k: "map" } }] })
      })
    })

    it("(b) `new Set<string>(\"ab\")` refuses TSL-E205 naming the argument kind (a string)", async () => {
      await exprFixture(({ lowerByName }) => {
        const found = refusal(lowerByName("newSetFromString"))
        expect(found.code).toBe("TSL-E205")
        expect(found.message).toContain("new Set: a string argument")
      })
    })

    it("(c) `new Set<number>(xs)` over an array lowers to libCall lib:es/Set#constructor; a no-argument `new Map()` too", async () => {
      await exprFixture(({ lowerByName, findNode, lowerNode }) => {
        expect(asExpr(lowerByName("newSetFromArray"))).toMatchObject({ k: "libCall", model: "lib:es/Set#constructor", receiver: null, args: [{ type: { k: "array" } }] })
        expect(lowerNode(findNode("new Map<string, number>()", SyntaxKind.NewExpression))).toMatchObject({ k: "libCall", model: "lib:es/Map#constructor", args: [] })
      })
    })

    it("`new Date(0)` is the `Date.new:time` form of the catalogued constructor (T-P6-52, realm.7), no longer TSL-E205", async () => {
      await exprFixture(({ lowerByName }) => {
        expect(asExpr(lowerByName("newDate"))).toMatchObject({ k: "libCall", model: "lib:es/Date#constructor", form: "Date.new:time", receiver: null, type: { k: "opaque", origin: { k: "lib", name: "es/Date" } } })
      })
    })

    it("(d) a local named Map or Array is not the ES constructor or namespace (T-P0-54, by origin)", async () => {
      await exprFixture(({ lowerByName }) => {
        const map = refusal(lowerByName("shadowedMap"))
        expect(map.code).toBe("TSL-E205")
        expect(map.message).toContain("new Map")
        expect(map.message).not.toContain("expects")
        const array = lowerByName("shadowedArray")
        expect(array).toHaveProperty("code")
        expect(array).not.toMatchObject({ k: "typeTest" })
      })
    })

    it("(e) `Number.isInteger(x)` is the library call of the canonicalised row's form (T-P2-26); `Number.isSafeInteger(x)` of a `string` has no form and is the opaque external; both ids stay origin-exact", async () => {
      await exprFixture(({ lowerByName }) => {
        expect(asExpr(lowerByName("numberIsInteger"))).toMatchObject({ k: "libCall", model: "lib:es/NumberConstructor#isInteger", form: "Number.isInteger", receiver: null })
        expect(asExpr(lowerByName("staticIsSafeInteger"))).toMatchObject({ k: "extCall", ext: "x:es/NumberConstructor#isSafeInteger" })
        expect(asExpr(lowerByName("staticIsSafeInteger"))).not.toHaveProperty("receiver")
      })
    })

    it("(f) a callback declaring three parameters is the opaque external, receiver kept", async () => {
      await exprFixture(({ lowerByName }) => {
        expect(asExpr(lowerByName("threeParamMap"))).toMatchObject({ k: "extCall", ext: "x:es/ReadonlyArray#prototype.map", receiver: { k: "var" } })
      })
    })

    it("a comparator declaring one parameter is the `sort(cmp)` form: it ignores the other element, as one of two parameters can (T-P6-261)", async () => {
      await exprFixture(({ lowerByName }) => {
        expect(asExpr(lowerByName("sortOneParam"))).toMatchObject({ k: "libCall", model: "lib:es/Array#prototype.sort", form: "Array.sort:cmp", receiver: { k: "var" } })
      })
    })

    it("`Object.is` refuses TSL-E207 by resolved origin", async () => {
      await exprFixture(({ lowerByName }) => {
        expect(refusal(lowerByName("objectIs")).code).toBe("TSL-E207")
      })
    })
  })

  it("refuses void (TSL-E203), comma (TSL-E204) and unregistered new (TSL-E205)", async () => {
    await exprFixture(({ lowerByName, findNode, lowerNode }) => {
      expect(lowerByName("voidOp")).toHaveProperty("code", "TSL-E203")
      expect(lowerByName("commaOp")).toHaveProperty("code", "TSL-E204")
      expect(lowerNode(findNode('new Set<string>("ab")', SyntaxKind.NewExpression))).toHaveProperty("code", "TSL-E205")
      // `new Error("boom")` is registered since T-P6-17: the `Error.new` form builds the modelled error value.
      expect(lowerByName("newError")).toMatchObject({ k: "libCall", model: "lib:es/Error#constructor", form: "Error.new", type: { k: "opaque", origin: { k: "lib", name: "es/Error" } } })
      expect(lowerNode(findNode("new Map<string, number>()", SyntaxKind.NewExpression))).toMatchObject({
        k: "libCall",
        model: "lib:es/Map#constructor",
      })
      void findNode
    })
  })

  it("refuses tagged templates (TSL-E206) and Object.is (TSL-E207)", async () => {
    await exprFixture(({ lowerByName, findNode, lowerNode }) => {
      expect(lowerByName("tagged")).toHaveProperty("code", "TSL-E206")
      const call = lowerNode(findNode("Object.is(1, 1)", SyntaxKind.CallExpression))
      expect(call).toHaveProperty("code", "TSL-E207")
    })
  })

  it("lowers a regex literal to the RegExp.literal form (T-P6-07, where TSL-E208 refused it); refuses eval (TSL-E209) and arguments (TSL-E210)", async () => {
    await exprFixture(({ lowerByName, findNode, lowerNode }) => {
      expect(lowerByName("regexLit")).toMatchObject({ k: "libCall", form: "RegExp.literal", receiver: null, args: [{ k: "lit", value: "ab+c" }, { k: "lit", value: "" }] })
      expect(lowerByName("evalCall")).toHaveProperty("code", "TSL-E209")
      const argsIdentifier = findNode("arguments", SyntaxKind.Identifier)
      expect(lowerNode(argsIdentifier)).toHaveProperty("code", "TSL-E210")
    })
  })

  it("refuses this outside methods (TSL-E211)", async () => {
    await exprFixture(({ findNode, lowerNode }) => {
      const thisNode = findNode("this", SyntaxKind.ThisKeyword)
      expect(lowerNode(thisNode)).toHaveProperty("code", "TSL-E211")
    })
  })

  it("refuses unresolved identifiers (TSL-E213), class expressions and assignments (TSL-E214/E215)", async () => {
    await exprFixture(({ lowerByName }) => {
      expect(lowerByName("usesEnum", { clearDecls: true })).toHaveProperty("code", "TSL-E213")
    })
    await exprFixture(({ lowerByName }) => {
      expect(lowerByName("classExpr")).toHaveProperty("code", "TSL-E214")
      expect(lowerByName("assignExpr")).toHaveProperty("code", "TSL-E215")
    })
  })
})

/** T-P0-51: implicit ToString of a non-primitive (`${p}`, `"x" + xs`, `s += p`)
 * runs ToPrimitive on an object (ECMA-262 §7.1.17, §7.1.1), its `toString` /
 * `valueOf`, which the model does not run. The front refuses it TSL-E219 at the
 * operand; primitive operands (and options, aliases and enums of them) are kept.
 * Tested at `extractProgram`, the interface every consumer reads. */
describe("implicit ToString of a non-primitive operand is refused (TSL-E219, T-P0-51)", () => {
  const TOSTRING_TSCONFIG = "packages/front/test/fixtures/implicit-tostring/tsconfig.json"
  const TOSTRING_SOURCE = "packages/front/test/fixtures/implicit-tostring/input.ts"
  let extracted: Promise<ExtractResult> | undefined
  const extractToString = (): Promise<ExtractResult> =>
    (extracted ??= extractProgram(TOSTRING_TSCONFIG, { repoRoot: repositoryRoot() }))
  const outcome = (result: ExtractResult, name: string): { readonly status: string; readonly codes: readonly string[] } => {
    const found = result.outcomes.find((o) => o.decl.endsWith(`#${name}`))
    if (found === undefined) throw new Error(`no outcome for ${name}`)
    return { status: found.status, codes: found.codes.map(String) }
  }

  it.each([
    ["tmplRecord", "p", "a record"],
    ["tmplRecordInfix", "p", "a record"],
    ["plusRecord", "p", "a record"],
    ["plusRecordLeft", "p", "a record"],
    ["plusArray", "xs", "an array"],
    ["tmplArray", "xs", "an array"],
    ["tmplTuple", "t", "a tuple"],
    ["tmplMap", "m", "a Map"],
    ["tmplSet", "s", "a Set"],
    ["tmplFn", "f", "a function"],
    ["tmplUnion", "u", "a union"],
    ["tmplOptionRecord", "p", "a record"],
    ["tmplLib", "o", "an object the model cannot see into"],
    ["plusOptionArray", "xs", "an array"],
    ["plusAssignRecord", "p", "a record"],
  ])("%s is refused with TSL-E219 located at the operand `%s` (%s)", async (name, operand, kind) => {
    const result = await extractToString()
    expect(outcome(result, name)).toEqual({ status: "refused", codes: ["TSL-E219"] })
    const source = readFileSync(join(repositoryRoot(), TOSTRING_SOURCE), "utf8")
    // The declaration runs from its name to the next `export` (or the end of the file).
    const start = source.search(new RegExp(`^export (const|function) ${name}\\b`, "m"))
    expect(start).toBeGreaterThan(-1)
    const next = source.indexOf("\nexport", start)
    const end = next === -1 ? source.length : next
    const inDecl = result.program.diagnostics.filter((d) => d.code === "TSL-E219" && d.span.start > start && d.span.end <= end)
    expect(inDecl).toHaveLength(1)
    const diagnostic = inDecl[0]!
    expect(diagnostic.category).toBe("error")
    expect(source.slice(diagnostic.span.start, diagnostic.span.end)).toBe(operand)
    expect(diagnostic.message).toContain(kind)
    expect(diagnostic.message).toContain("ToString")
  })

  it.each([
    "tmplNum", "tmplStr", "tmplBool", "tmplBig", "plusNum", "plusLit", "plusStrs", "tmplOptionNum",
    "plusOptionStr", "tmplAlias", "tmplOptionAlias", "tmplEnum", "tmplField", "plusAssignNum",
    "plusNull", "tmplUndef", "tmplUndefParam",
  ])("%s (a primitive operand) is extracted", async (name) => {
    const result = await extractToString()
    expect(outcome(result, name)).toEqual({ status: "extracted", codes: [] })
  })

  it("every refused declaration is absent from the program and no TSL-E219 lands outside them", async () => {
    const result = await extractToString()
    const names = new Set(result.program.modules.flatMap((m) => [...m.functions.map((f) => f.name), ...m.constants.map((c) => c.name)]))
    for (const refused of ["tmplRecord", "plusArray", "tmplMap", "plusAssignRecord"]) expect(names.has(refused)).toBe(false)
    expect(names.has("tmplNum")).toBe(true)
    expect(result.program.diagnostics.filter((d) => d.code === "TSL-E219")).toHaveLength(15)
  })
})
