import { afterAll, describe, expect, it } from "vitest"
import type { Diagnostic, TsirStmt } from "@ts-lean/tsir"
import type { Node } from "../src/tsapi.ts"
import { createTypeMapContext } from "../src/types.ts"
import { beginDeclaration, bindLocal, type LowerContext } from "../src/lower/context.ts"
import { makeLowerContext } from "../src/lower/lowerers.ts"
import { lowerFunctionBody } from "../src/lower/stmt.ts"
import { libraryRegistry } from "../src/registry/index.ts"
import { withProject } from "../src/project.ts"
import { closeKeptChecker, onKeptChecker } from "./support/kept-checker.ts"

afterAll(closeKeptChecker)

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

interface Fixture {
  ctx: LowerContext
  lowerBodyOf: (fnName: string) => readonly TsirStmt[] | Diagnostic
}

async function stmtFixture<A>(use: (fixture: Fixture) => A): Promise<A> {
  // The registry loads asynchronously, before the checker session opens: the
  // RPC channel closes when the synchronous withProject callback returns.
  const registry = await libraryRegistry
  return onKeptChecker(() => withProject(
    { repoRoot: repositoryRoot(), tsconfig: "packages/front/test/fixtures/stmt/tsconfig.json" },
    ({ adapter, program, sourceFiles }) => {
      const sourceFile = sourceFiles.find((file) => file.fileName.endsWith("/fixtures/stmt/input.ts"))
      if (sourceFile === undefined) throw new Error("fixture input.ts not found")
      const typesCtx = createTypeMapContext({ adapter, sourceFile, sourceFiles, repoRoot: repositoryRoot() })
      const ctx = makeLowerContext({
        adapter,
        program,
        sf: sourceFile,
        sourceFiles,
        repoRoot: repositoryRoot(),
        declIds: new Set(),
        diagnostics: [],
        assumptions: [],
        registry,
        types: typesCtx,
      })
      const lowerBodyOf = (fnName: string): readonly TsirStmt[] | Diagnostic => {
        // Each fixture function is its own declaration: its parameters do not
        // outlive it, and its local ids are numbered afresh (T-P0-58).
        ctx.locals.clear()
        beginDeclaration(ctx)
        let body: Node | undefined
        sourceFile.forEachChild(function visit(node: Node) {
          if (body !== undefined) return
          const text = (node as unknown as { getText(): string }).getText()
          if (!text.startsWith(`export const ${fnName} =`)) {
            node.forEachChild(visit)
            return
          }
          const view = node as unknown as {
            declarationList?: { declarations?: readonly { initializer?: Node }[] }
          }
          const initializer = view.declarationList?.declarations?.[0]?.initializer
          body = initializer
          // Function-like initializers: bind the parameters into the scope
          // and lower the BODY block, not the function node itself (T-P0-08
          // wraps functions around this).
          if (body !== undefined) {
            const fnView = body as unknown as { parameters?: readonly { name: Node }[]; body?: Node }
            for (const parameter of fnView.parameters ?? []) {
              const parameterName = (parameter.name as unknown as { text: string }).text
              if (parameterName !== undefined) bindLocal(ctx, parameter.name, parameterName)
            }
            if (fnView.body !== undefined) body = fnView.body
          }
          if (body === undefined) node.forEachChild(visit)
        })
        if (body === undefined) throw new Error(`fixture function ${fnName} not found`)
        return lowerFunctionBody(ctx, body)
      }
      return use({ ctx, lowerBodyOf })
    },
  ))
}

function asStmts(value: readonly TsirStmt[] | Diagnostic): readonly TsirStmt[] {
  if ("code" in value) throw new Error(`unexpected refusal: ${value.code} ${value.message}`)
  return value
}

function asRefusal(value: readonly TsirStmt[] | Diagnostic): Diagnostic {
  expect(value).toHaveProperty("code")
  return value as Diagnostic
}

function findKind<T extends TsirStmt["k"]>(stmts: readonly TsirStmt[], kind: T): Extract<TsirStmt, { k: T }> {
  const hit = stmts.find((s) => s.k === kind)
  if (hit === undefined) throw new Error(`expected a ${kind} statement`)
  return hit as Extract<TsirStmt, { k: T }>
}

async function refusalFixture<A>(use: (refusal: Diagnostic) => A, fnName: string): Promise<A> {
  return stmtFixture(({ lowerBodyOf }) => use(asRefusal(lowerBodyOf(fnName))))
}

describe("lowerFunctionBody declarations", () => {
  it("lowers const as immutable and assignment as a place assign", async () => {
    await stmtFixture(({ lowerBodyOf }) => {
      const stmts = asStmts(lowerBodyOf("constThenAssign"))
      expect(stmts).toHaveLength(4)
      const [base, n, assign] = stmts
      expect(base).toMatchObject({ k: "let", name: "base", mutable: false })
      expect(n).toMatchObject({ k: "let", name: "n", mutable: true })
      expect(assign).toMatchObject({ k: "assign", target: { k: "local", local: "l:n" } })
    })
  })

  it("lowers let without initializer to init null", async () => {
    await stmtFixture(({ lowerBodyOf }) => {
      const stmts = asStmts(lowerBodyOf("letNoInit"))
      expect(stmts[0]).toMatchObject({ k: "let", name: "u", mutable: true, init: null })
      expect(stmts[1]).toMatchObject({ k: "assign", target: { k: "local", local: "l:u" } })
    })
  })

  it("lowers multi-declarator statements to one let per name", async () => {
    await stmtFixture(({ lowerBodyOf }) => {
      const stmts = asStmts(lowerBodyOf("multiDecl"))
      expect(stmts).toHaveLength(4)
      expect(stmts[0]).toMatchObject({ k: "let", name: "a", mutable: false })
      expect(stmts[1]).toMatchObject({ k: "let", name: "b", mutable: true })
    })
  })

  it("lowers field and index assignment targets as Places", async () => {
    await stmtFixture(({ lowerBodyOf }) => {
      const field = asStmts(lowerBodyOf("assignField"))
      const fieldAssign = field.find((s) => s.k === "assign")
      expect(fieldAssign).toMatchObject({ target: { k: "field", name: "name", base: { k: "local" } } })
      const index = asStmts(lowerBodyOf("assignIndex"))
      const indexAssign = index.find((s) => s.k === "assign")
      expect(indexAssign).toMatchObject({ target: { k: "index", base: { k: "local" } } })
    })
  })
})

describe("lowerFunctionBody control flow", () => {
  it("lowers if/else and else-if chains", async () => {
    await stmtFixture(({ lowerBodyOf }) => {
      const [stmt] = asStmts(lowerBodyOf("ifElse"))
      expect(stmt).toMatchObject({ k: "if", then: [{ k: "return" }], else: [{ k: "return" }] })
      const chain = asStmts(lowerBodyOf("elseIfChain"))[0]
      if (chain === undefined || chain.k !== "if") throw new Error("expected if")
      expect(chain.else).toHaveLength(1)
      const nested = chain.else[0]
      if (nested === undefined || nested.k !== "if") throw new Error("expected nested if (else-if chain)")
      expect(nested.then[0]).toMatchObject({ k: "return" })
    })
  })

  it("lowers non-block branches as single-statement bodies", async () => {
    await stmtFixture(({ lowerBodyOf }) => {
      const [stmt] = asStmts(lowerBodyOf("nonBlockBranch"))
      expect(stmt).toMatchObject({ k: "if", then: [{ k: "return" }] })
    })
  })

  it("lowers a tag switch to literal cases plus default", async () => {
    await stmtFixture(({ lowerBodyOf }) => {
      const stmt = findKind(asStmts(lowerBodyOf("switchTag")), "switch")
      expect(stmt.cases.map((c) => c.match.values)).toEqual([["A"], ["B"]])
      expect(stmt.default).not.toBeNull()
      expect(stmt.cases.every((c) => c.fallsThrough === false)).toBe(true)
    })
  })

  it("groups empty fall-through cases into one multi-match", async () => {
    await stmtFixture(({ lowerBodyOf }) => {
      const stmt = findKind(asStmts(lowerBodyOf("switchGrouping")), "switch")
      expect(stmt.cases.map((c) => c.match.values)).toEqual([["A", "B"]])
    })
  })

  it("lowers for…of with a binding and no label", async () => {
    await stmtFixture(({ lowerBodyOf }) => {
      const stmt = findKind(asStmts(lowerBodyOf("forOfSum")), "forOf")
      expect(stmt).toMatchObject({
        k: "forOf",
        binding: "l:x",
        label: null,
        body: [{ k: "assign", target: { k: "local", local: "l:sum" } }],
      })
    })
  })

  it("lowers while, do…while and for loops with their shapes", async () => {
    await stmtFixture(({ lowerBodyOf }) => {
      const wh = findKind(asStmts(lowerBodyOf("whileCount")), "loop")
      expect(wh).toMatchObject({ kind: "while", init: [], update: [] })
      const dw = findKind(asStmts(lowerBodyOf("doWhileCount")), "loop")
      expect(dw).toMatchObject({ kind: "doWhile" })
      const fo = findKind(asStmts(lowerBodyOf("forLoop")), "loop")
      if (fo.k !== "loop" || fo.kind !== "for") throw new Error("expected for loop")
      expect(fo.init).toMatchObject([{ k: "let", name: "i", mutable: true }])
      expect(fo.update[0]).toMatchObject({ k: "assign", target: { k: "local", local: "l:i" } })
    })
  })

  it("lowers a for without condition to cond null", async () => {
    await stmtFixture(({ lowerBodyOf }) => {
      const stmts = asStmts(lowerBodyOf("forNoCond"))
      const stmt = findKind(stmts, "loop")
      expect(stmt.cond).toBeNull()
      // The break lives inside the body's own `if` — nested, not flattened.
      const guard = stmt.body.find((s) => s.k === "if")
      expect(guard !== undefined && guard.then.some((s) => s.k === "break")).toBe(true)
    })
  })

  it("keeps nested break and continue local to their loop", async () => {
    await stmtFixture(({ lowerBodyOf }) => {
      const breakStmts = asStmts(lowerBodyOf("breakInner"))
      expect(breakStmts.some((s) => s.k === "forOf")).toBe(true)
      const continueStmts = asStmts(lowerBodyOf("continueEven"))
      const loop = continueStmts.find((s) => s.k === "forOf")
      if (loop === undefined || loop.k !== "forOf") throw new Error("expected forOf")
      // The continue fires from the body's guard `if` — nested.
      const skipGuard = loop.body.find((s) => s.k === "if")
      expect(skipGuard !== undefined && skipGuard.then.some((s) => s.k === "continue" && s.label === null)).toBe(true)
      const nested = asStmts(lowerBodyOf("nestedLoopsBreak"))
      const outerLoop = nested.find((s) => s.k === "loop")
      if (outerLoop === undefined || outerLoop.k !== "loop") throw new Error("expected outer loop")
      const inner = outerLoop.body.find((s) => s.k === "loop")
      if (inner === undefined || inner.k !== "loop") throw new Error("expected inner loop")
      // The inner break sits inside its own guard `if` — nested, not flat.
      const guard = inner.body.find((s) => s.k === "if")
      expect(guard !== undefined && guard.then.some((s) => s.k === "break" && s.label === null)).toBe(true)
    })
  })

  it("attaches the label to a labeled loop and keeps break <label>", async () => {
    await stmtFixture(({ lowerBodyOf }) => {
      const stmt = findKind(asStmts(lowerBodyOf("labeledBreak")), "loop")
      expect(stmt.label).toBe("outer")
      const inner = stmt.body.find((s) => s.k === "loop")
      if (inner === undefined || inner.k !== "loop") throw new Error("expected inner loop")
      // break outer fires from the inner loop's guard `if` — nested.
      const guard = inner.body.find((s) => s.k === "if")
      expect(guard !== undefined && guard.then.some((s) => s.k === "break" && s.label === "outer")).toBe(true)
    })
  })

  it("lowers try/catch/finally with binding and finalizer", async () => {
    await stmtFixture(({ lowerBodyOf }) => {
      const stmt = findKind(asStmts(lowerBodyOf("tryCatchFinally")), "try")
      expect(stmt.catchBinding).toBe("l:message")
      expect(stmt.handler !== null && stmt.handler.length > 0).toBe(true)
      expect(stmt.finalizer !== null && stmt.finalizer.length > 0).toBe(true)
      // The throw fires from the try body's own guard `if` — nested.
      const guard = stmt.body.find((s) => s.k === "if")
      expect(guard !== undefined && guard.then.some((s) => s.k === "throw")).toBe(true)
    })
  })

  it("lowers try/finally with no catch binding", async () => {
    await stmtFixture(({ lowerBodyOf }) => {
      const stmt = findKind(asStmts(lowerBodyOf("tryFinally")), "try")
      expect(stmt.catchBinding).toBeNull()
      expect(stmt.handler).toBeNull()
      expect(stmt.finalizer !== null && stmt.finalizer.length > 0).toBe(true)
    })
  })

  it("lowers expression statements and empty statements", async () => {
    await stmtFixture(({ lowerBodyOf }) => {
      const exprStmts = asStmts(lowerBodyOf("expressionStatement"))
      const forOf = exprStmts.find((s) => s.k === "forOf")
      if (forOf === undefined || forOf.k !== "forOf") throw new Error("expected forOf")
      // `seen = x` lowers as an ASSIGNMENT statement inside the for…of body.
      expect(forOf.body.some((s) => s.k === "assign")).toBe(true)
      expect(asStmts(lowerBodyOf("emptyStatementBody"))).toEqual([])
    })
  })
})

describe("lowerFunctionBody statement refusals", () => {
  it("refuses var declarations (TSL-E231)", async () => {
    await refusalFixture((r) => expect(r.code).toBe("TSL-E231"), "hasVar")
  })

  it("refuses function declarations inside blocks (TSL-E232)", async () => {
    await refusalFixture((r) => expect(r.code).toBe("TSL-E232"), "hasFunctionDecl")
  })

  it("refuses for…in (TSL-E233)", async () => {
    await refusalFixture((r) => expect(r.code).toBe("TSL-E233"), "hasForIn")
  })

  it("refuses with statements (TSL-E234)", async () => {
    await refusalFixture((r) => expect(r.code).toBe("TSL-E234"), "hasWith")
  })

  it("refuses fall-through with a non-empty case body (TSL-E235)", async () => {
    await refusalFixture((r) => expect(r.code).toBe("TSL-E235"), "hasFallThrough")
  })

  it("refuses labels on non-loop statements (TSL-E236)", async () => {
    await refusalFixture((r) => expect(r.code).toBe("TSL-E236"), "hasLabeledBlock")
  })

  it("lowers continue to an outer labeled loop (TSL-E237 is no longer produced, T-P0-52)", async () => {
    await stmtFixture(({ lowerBodyOf }) => {
      const loop = asStmts(lowerBodyOf("hasContinueOuter")).find((s) => s.k === "loop")
      expect(loop).toMatchObject({ k: "loop", label: "outer", body: [{ k: "loop", label: null, body: [{ k: "if", then: [{ k: "continue", label: "outer" }] }, { k: "assign" }] }] })
    })
  })

  it("refuses yield outside a registered generator block (TSL-E238)", async () => {
    await refusalFixture((r) => expect(r.code).toBe("TSL-E238"), "hasYield")
  })
})

/** T-P0-52: `for` updates, `++`/`--`, compound assignment, labels, switch
 * terminators. */
describe("T-P0-52 updates, labels and case terminators", () => {
  const I = { k: "local", local: "l:i" }
  const plusOne = (id: string) => ({ k: "num", op: "add", args: [{ k: "var", ref: id }, { k: "lit", value: 1 }], type: { k: "num" } })

  it("the crash shape extracts: a `for` update `i += 1` is `assign l:i = l:i + 1`", async () => {
    await stmtFixture(({ lowerBodyOf }) => {
      const loop = asStmts(lowerBodyOf("forPlusEqUpdate"))[0]!
      expect(loop).toMatchObject({ k: "loop", kind: "for", update: [{ k: "assign", target: I, value: plusOne("l:i") }] })
      if (loop.k !== "loop") throw new Error("expected a loop")
      expect(loop.update).toHaveLength(1)
    })
  })

  it("`i++` in the update lowers to the same TSIR as `i += 1` (spans aside)", async () => {
    await stmtFixture(({ lowerBodyOf }) => {
      const strip = (v: unknown): unknown => JSON.parse(JSON.stringify(v, (k, x: unknown) => (k === "span" ? undefined : x)))
      const [inc, plusEq] = [asStmts(lowerBodyOf("forIncUpdate"))[0]!, asStmts(lowerBodyOf("forPlusEqUpdate"))[0]!]
      if (inc.k !== "loop" || plusEq.k !== "loop") throw new Error("expected loops")
      expect(strip(inc.update)).toEqual(strip(plusEq.update))
    })
  })

  it("statement-level `k++`, `k--`, `++k`, `--k`, `*=`, `/=`, `%=` and a comma update lower to assignments in order", async () => {
    await stmtFixture(({ lowerBodyOf }) => {
      const stmts = asStmts(lowerBodyOf("updateForms"))
      const K = { k: "local", local: "l:k" }
      expect(stmts.slice(1, 8).map((s) => (s.k === "assign" && s.value.k === "num" ? [s.target, s.value.op, s.value.args[1]] : s.k))).toEqual([
        [K, "add", expect.objectContaining({ k: "lit", value: 1 })],
        [K, "sub", expect.objectContaining({ k: "lit", value: 1 })],
        [K, "add", expect.objectContaining({ k: "lit", value: 1 })],
        [K, "sub", expect.objectContaining({ k: "lit", value: 1 })],
        [K, "mul", expect.objectContaining({ k: "lit", value: 2 })],
        [K, "div", expect.objectContaining({ k: "lit", value: 4 })],
        [K, "mod", expect.objectContaining({ k: "lit", value: 3 })],
      ])
      const loop = stmts[8]!
      if (loop.k !== "loop") throw new Error("expected a loop")
      expect(loop.init.map((s) => s.k)).toEqual(["let", "let"])
      expect(loop.update).toMatchObject([
        { k: "assign", target: I, value: { k: "num", op: "add" } },
        { k: "assign", target: { k: "local", local: "l:j" }, value: { k: "num", op: "sub" } },
      ])
    })
  })

  it("refuses `++` of a non-number (ToNumeric) and an update at a value position", async () => {
    await refusalFixture((r) => {
      expect(r.code).toBe("TSL-E215")
      expect(r.message).toMatch(/ToNumeric/)
    }, "bigintInc")
    await refusalFixture((r) => expect(r.code).toBe("TSL-E215"), "valueUpdate")
  })

  it("`a ** b` on numbers is the `Math.pow` libCall (T-P0-62; it lowered to floorDiv, then was TSL-E214), right-associative", async () => {
    const pow = (args: unknown[]) => ({ k: "libCall", model: "lib:es/Math#pow", form: "Math.pow", receiver: null, args, type: { k: "num" } })
    await stmtFixture(({ lowerBodyOf }) => {
      const [ret] = asStmts(lowerBodyOf("power"))
      expect(ret).toMatchObject({ k: "return", value: pow([{ k: "var", ref: "l:a" }, { k: "lit", value: 2 }]) })
      expect(ret).not.toMatchObject({ value: { k: "num" } })
      const [chain] = asStmts(lowerBodyOf("powerChain"))
      // `a ** b ** c` is `a ** (b ** c)` (ECMA-262 §13.6: ExponentiationExpression is right-recursive).
      expect(chain).toMatchObject({ k: "return", value: pow([{ k: "var", ref: "l:a" }, pow([{ k: "var", ref: "l:b" }, { k: "var", ref: "l:c" }])]) })
    })
  })

  it("`**` on an operand that is not a number is TSL-E212 (BigInt exponentiation is not modelled)", async () => {
    await refusalFixture((r) => {
      expect(r.code).toBe("TSL-E212")
      expect(r.message).toMatch(/\*\*/)
    }, "powerBigint")
  })

  it("the label stack names the loop at the jump: `continue outer` at the level of a labelled `while` holding a `for`", async () => {
    await stmtFixture(({ lowerBodyOf }) => {
      const loop = asStmts(lowerBodyOf("continueOuterWhile")).find((s) => s.k === "loop")
      if (loop === undefined || loop.k !== "loop") throw new Error("expected a loop")
      expect(loop).toMatchObject({ kind: "while", label: "outer" })
      expect(loop.body).toContainEqual(expect.objectContaining({ k: "if", then: [{ k: "continue", label: "outer" }] }))
    })
  })

  it("a case ending in `continue`, `continue L`, `break L`, or an `if` whose branches return/throw cannot fall through", async () => {
    await stmtFixture(({ lowerBodyOf }) => {
      const loop = asStmts(lowerBodyOf("caseTerminators")).find((s) => s.k === "loop")
      if (loop === undefined || loop.k !== "loop") throw new Error("expected a loop")
      const sw = loop.body[0]
      if (sw === undefined || sw.k !== "switch") throw new Error("expected a switch")
      expect(sw.cases.map((c) => c.body.at(-1)?.k)).toEqual(["continue", "continue", "break", "if"])
    })
  })

  it("a `break` ends a case of a switch that is not inside a loop", async () => {
    await stmtFixture(({ lowerBodyOf }) => {
      const sw = asStmts(lowerBodyOf("switchBreakNoLoop"))[1]
      expect(sw).toMatchObject({ k: "switch", cases: [{ body: [{ k: "assign" }, { k: "break", label: null }] }] })
    })
  })
})

/** T-P0-61: an assignment, compound or logical assignment, or `++`/`--` that is
 * the WHOLE initializer, returned value (or expression body) or right-hand side
 * of a plain assignment statement is hoisted before its statement: its value is
 * held by a synthesized `let` (`l:upd'`, an id no source binding has), so
 * JavaScript's evaluation order is kept. Any other value position, `**=`, and a
 * target the update could change before it is written stay TSL-E215. */
describe("T-P0-61 updates at a value position", () => {
  const K = { k: "local", local: "l:k" }
  const T = "l:upd'"
  const tmp = { k: "var", ref: T }

  it("postfix: the temp holds the OLD value, the place takes temp + 1, the declaration reads the temp", async () => {
    await stmtFixture(({ lowerBodyOf }) => {
      const stmts = asStmts(lowerBodyOf("valuePost"))
      expect(stmts.slice(1, 4)).toMatchObject([
        { k: "let", id: T, name: "upd'", mutable: false, type: { k: "num" }, init: { k: "var", ref: "l:k" } },
        { k: "assign", target: K, value: { k: "num", op: "add", args: [tmp, { k: "lit", value: 1 }] } },
        { k: "let", id: "l:a", name: "a", init: tmp },
      ])
      expect(stmts).toHaveLength(5)
    })
  })

  it("prefix: the temp holds the NEW value, written to the place and returned", async () => {
    await stmtFixture(({ lowerBodyOf }) => {
      expect(asStmts(lowerBodyOf("valuePre")).slice(1)).toMatchObject([
        { k: "let", id: T, init: { k: "num", op: "add", args: [{ k: "var", ref: "l:k" }, { k: "lit", value: 1 }] } },
        { k: "assign", target: K, value: tmp },
        { k: "return", value: tmp },
      ])
    })
  })

  it("a compound assignment on a field path yields its new value", async () => {
    await stmtFixture(({ lowerBodyOf }) => {
      const field = { k: "field", base: { k: "local", local: "l:o" }, name: "n" }
      expect(asStmts(lowerBodyOf("valueCompound"))).toMatchObject([
        { k: "let", id: T, init: { k: "num", op: "mul", args: [{ k: "field", name: "n" }, { k: "lit", value: 2 }] } },
        { k: "assign", target: field, value: tmp },
        { k: "let", id: "l:a", init: tmp },
        { k: "return" },
      ])
    })
  })

  it("a chain `a = b = n` writes the inner target first, both from one temp (locals and field paths)", async () => {
    await stmtFixture(({ lowerBodyOf }) => {
      expect(asStmts(lowerBodyOf("chainAssign")).slice(2, 5)).toMatchObject([
        { k: "let", id: T, init: { k: "var", ref: "l:n" } },
        { k: "assign", target: { k: "local", local: "l:b" }, value: tmp },
        { k: "assign", target: { k: "local", local: "l:a" }, value: tmp },
      ])
      const o = { k: "local", local: "l:o" }
      expect(asStmts(lowerBodyOf("fieldChain")).slice(0, 3)).toMatchObject([
        { k: "let", id: T, init: { k: "var", ref: "l:n" } },
        { k: "assign", target: { k: "field", base: o, name: "q" }, value: tmp },
        { k: "assign", target: { k: "field", base: o, name: "p" }, value: tmp },
      ])
    })
  })

  it("a longer chain `a = b = c = n` reuses the one temp: every target reads it", async () => {
    await stmtFixture(({ lowerBodyOf }) => {
      const stmts = asStmts(lowerBodyOf("chain3"))
      expect(stmts.slice(3, 7)).toMatchObject([
        { k: "let", id: T, init: { k: "var", ref: "l:n" } },
        { k: "assign", target: { k: "local", local: "l:c" }, value: tmp },
        { k: "assign", target: { k: "local", local: "l:b" }, value: tmp },
        { k: "assign", target: { k: "local", local: "l:a" }, value: tmp },
      ])
      expect(stmts.filter((s) => s.k === "let")).toHaveLength(4)
    })
  })

  it("an expression body that is an assignment returns the assigned value", async () => {
    await stmtFixture(({ lowerBodyOf }) => {
      expect(asStmts(lowerBodyOf("exprBodyAssign"))).toMatchObject([
        { k: "let", id: T, init: { k: "num", op: "mul" } },
        { k: "assign", target: { k: "local", local: "l:n" }, value: tmp },
        { k: "return", value: tmp },
      ])
    })
  })

  it("`??=`, `||=`, `&&=` are `x = x ?? e` / `x || e` / `x && e` (the `logic` node short-circuits), as statements and values", async () => {
    await stmtFixture(({ lowerBodyOf }) => {
      const stmts = asStmts(lowerBodyOf("logicalStmts"))
      const A = { k: "local", local: "l:a" }
      expect(stmts.filter((s) => s.k === "assign").slice(0, 3)).toMatchObject([
        { target: { k: "local", local: "l:v" }, value: { k: "logic", op: "nullish", l: { k: "var", ref: "l:v" }, r: { k: "lit", value: 3 } } },
        { target: A, value: { k: "logic", op: "or", l: { k: "var", ref: "l:a" }, r: { k: "var", ref: "l:q" } } },
        { target: { k: "local", local: "l:b" }, value: { k: "logic", op: "and", l: { k: "var", ref: "l:b" }, r: { k: "var", ref: "l:q" } } },
      ])
      const at = stmts.findIndex((s) => s.k === "let" && s.id === T)
      expect(stmts.slice(at, at + 3)).toMatchObject([
        { k: "let", init: { k: "logic", op: "or", l: { k: "var", ref: "l:a" }, r: { k: "var", ref: "l:b" } } },
        { k: "assign", target: A, value: tmp },
        { k: "let", id: "l:c", init: tmp },
      ])
    })
  })

  it("a logical assignment to an optional property reads it with its READ type (an option), not the target's write type (review F1)", async () => {
    await stmtFixture(({ lowerBodyOf }) => {
      const stmts = asStmts(lowerBodyOf("optionalLogical"))
      const o = { k: "local", local: "l:o" }
      const optNum = { k: "option", some: { k: "num" }, none: "undef" }
      const readN = { k: "field", name: "n", optionalChain: false, type: optNum }
      expect(stmts.slice(1, 4)).toMatchObject([
        { k: "assign", target: { k: "field", base: o, name: "n" }, value: { k: "logic", op: "nullish", l: readN } },
        // `o["n"]`: the key names the optional property.
        { k: "assign", target: { k: "field", base: o, name: "n" }, value: { k: "logic", op: "or", l: readN } },
        // A required property reads and writes as the same type: kept.
        { k: "assign", target: { k: "field", base: o, name: "m" }, value: { k: "logic", op: "or", l: { k: "field", name: "m", type: { k: "num" } } } },
      ])
      // At a value position the hoisted temp's `logic` reads the option too.
      expect(stmts[4]).toMatchObject({ k: "let", id: T, init: { k: "logic", op: "nullish", l: readN } })
    })
  })

  it("through a non-literal element key (`o[k]`, `const k = \"n\"`) the left operand is the property's READ type too (review F2)", async () => {
    await stmtFixture(({ lowerBodyOf }) => {
      const stmts = asStmts(lowerBodyOf("optionalLogicalKey"))
      const o = { k: "local", local: "l:o" }
      const optNum = { k: "option", some: { k: "num" }, none: "undef" }
      const readN = { k: "field", name: "n", optionalChain: false, type: optNum }
      const at = stmts.findIndex((s) => s.k === "assign")
      expect(stmts.slice(at, at + 2)).toMatchObject([
        { k: "assign", target: { k: "field", base: o, name: "n" }, value: { k: "logic", op: "nullish", l: readN } },
        // A required property through a key reads and writes as the same type: kept.
        { k: "assign", target: { k: "field", base: o, name: "m" }, value: { k: "logic", op: "or", l: { k: "field", name: "m", type: { k: "num" } } } },
      ])
      expect(stmts[at + 2]).toMatchObject({ k: "let", id: T, init: { k: "logic", op: "or", l: readN } })
    })
  })

  it("a property declared with a computed name is found by its exact name: `o[SURROGATE] ??= x` reads the option (review F2)", async () => {
    await stmtFixture(({ lowerBodyOf }) => {
      const stmts = asStmts(lowerBodyOf("optionalLogicalComputedKey"))
      const optNum = { k: "option", some: { k: "num" }, none: "undef" }
      expect(stmts.find((s) => s.k === "assign")).toMatchObject({
        k: "assign",
        target: { k: "field", base: { k: "local", local: "l:o" }, name: "\uD800" },
        value: { k: "logic", op: "nullish", l: { k: "field", name: "\uD800", type: optNum } },
      })
    })
  })

  it("refuses a logical assignment to an element: its read type (`noUncheckedIndexedAccess`) is not the target's write type (TSL-E215)", async () => {
    for (const name of ["elementLogical", "elementLogicalValue"]) {
      await refusalFixture((r) => {
        expect(r.code, name).toBe("TSL-E215")
        expect(r.message, name).toMatch(/element/)
      }, name)
    }
  })

  it("refuses an update that is an operand, a loop test, the right side of a compound assignment, or under an operator (TSL-E215)", async () => {
    for (const name of ["operandUpdate", "whileUpdate", "compoundRhsUpdate", "returnUpdateOperand"]) {
      await refusalFixture((r) => expect(r.code, name).toBe("TSL-E215"), name)
    }
  })

  it("refuses a plain assignment whose target JavaScript evaluates before the update could change it: an index, or a path through the written local (TSL-E215)", async () => {
    await refusalFixture((r) => {
      expect(r.code).toBe("TSL-E215")
      expect(r.message).toMatch(/evaluat/)
    }, "indexTargetUpdate")
    await refusalFixture((r) => {
      expect(r.code).toBe("TSL-E215")
      expect(r.message).toMatch(/evaluat/)
    }, "rootOverwrite")
  })

  it("`**=` stays TSL-E215 (its statement form is not lowered; T-P0-62 models `**` itself); ToNumeric of a bigint at a value position stays TSL-E215", async () => {
    await refusalFixture((r) => {
      expect(r.code).toBe("TSL-E215")
      expect(r.message).toMatch(/\*\*=/)
      expect(r.message).toMatch(/x = x \*\* e/)
    }, "powerAssign")
    await refusalFixture((r) => {
      expect(r.code).toBe("TSL-E215")
      expect(r.message).toMatch(/ToNumeric/)
    }, "bigintValue")
  })
})

describe("T-P0-61 updates in a `for` initialiser", () => {
  const T = "l:upd'"

  it("an update in the first declarator (or an expression initialiser) runs just before the loop; the declarators stay in `init`", async () => {
    await stmtFixture(({ lowerBodyOf }) => {
      const stmts = asStmts(lowerBodyOf("forFirstDeclarator"))
      expect(stmts.slice(2, 5)).toMatchObject([
        { k: "let", id: T, init: { k: "var", ref: "l:k" } },
        { k: "assign", target: { k: "local", local: "l:k" } },
        { k: "loop", kind: "for", init: [{ k: "let", id: "l:i", init: { k: "var", ref: T } }, { k: "let", id: "l:j" }] },
      ])
      const expr = asStmts(lowerBodyOf("forExprInit"))
      expect(expr.slice(2, 6)).toMatchObject([
        { k: "let", id: T, init: { k: "var", ref: "l:n" } },
        { k: "assign", target: { k: "local", local: "l:b" } },
        { k: "assign", target: { k: "local", local: "l:a" } },
        { k: "loop", kind: "for", init: [] },
      ])
    })
  })

  it("an initialiser that hoists nothing keeps its assignments in `init`", async () => {
    await stmtFixture(({ lowerBodyOf }) => {
      const stmts = asStmts(lowerBodyOf("forAssignInit"))
      expect(stmts.map((s) => s.k)).toEqual(["let", "loop", "return"])
      expect(stmts[1]).toMatchObject({ k: "loop", init: [{ k: "assign", target: { k: "local", local: "l:i" } }] })
    })
  })

  it("refuses an update in a later declarator: hoisting it would move the earlier binding out of the loop (TSL-E215)", async () => {
    await refusalFixture((r) => {
      expect(r.code).toBe("TSL-E215")
      expect(r.message).toMatch(/later declarator/)
    }, "forLaterDeclarator")
  })
})
