import { describe, expect, it } from "vitest"
import type { Diagnostic, TsirStmt } from "@ts-lean/tsir"
import { checkerAdapter } from "../src/tsapi.ts"
import type { Node } from "../src/tsapi.ts"
import { beginDeclaration, bindLocal, type LowerContext } from "../src/lower/context.ts"
import { lowerFunctionBody } from "../src/lower/stmt.ts"
import { libraryRegistry } from "../src/registry/index.ts"
import { withProject } from "../src/project.ts"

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
  return withProject(
    { repoRoot: repositoryRoot(), tsconfig: "packages/front/test/fixtures/stmt/tsconfig.json" },
    ({ checker, program, sourceFiles }) => {
      const sourceFile = sourceFiles.find((file) => file.fileName.endsWith("/fixtures/stmt/input.ts"))
      if (sourceFile === undefined) throw new Error("fixture input.ts not found")
      const typesCtx = {
        checker,
        sourceFile,
        sourceFiles,
        repoRoot: repositoryRoot(),
        decls: new Map(),
        ids: new Map(),
        aliases: new Map(),
        refusedEnums: new Set<string>(),
        diagnostics: [],
      }
      const ctx: LowerContext = {
        checker,
        adapter: checkerAdapter(checker),
        program,
        sf: sourceFile,
        sourceFiles,
        repoRoot: repositoryRoot(),
        locals: new Map(),
        declIds: new Set(),
        diagnostics: [],
        assumptions: [],
        registry,
        types: typesCtx,
        assumeCounter: { n: 0 },
        genDepth: { value: 0 },
      }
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
  )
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

  it("refuses `++` of a non-number (ToNumeric), an update at a value position, and `**` (it lowered to floorDiv)", async () => {
    await refusalFixture((r) => {
      expect(r.code).toBe("TSL-E215")
      expect(r.message).toMatch(/ToNumeric/)
    }, "bigintInc")
    await refusalFixture((r) => expect(r.code).toBe("TSL-E215"), "valueUpdate")
    await refusalFixture((r) => {
      expect(r.code).toBe("TSL-E214")
      expect(r.message).toMatch(/exponentiation/)
    }, "power")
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
