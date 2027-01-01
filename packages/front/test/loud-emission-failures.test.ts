import { describe, expect, it } from "vitest"

import type { TsirFunction, TsirModule } from "@ts-lean/tsir"
import { extractTypeValid } from "../src/extract.ts"

/**
 * T-P0-36: the four constructs that once extracted and then failed to elaborate in Lean (parameter assignment, a thrown
 * string literal, a zero-parameter callback handed to an opaque external, a return inside a try body), plus the catch
 * handler that assigns (the T-P0-41 review's fifth shape). None is refused: each extracts, in the TSIR shape the
 * translator now emits as Lean that elaborates (packages/translate/test/loud-emission-failures.test.ts type-checks the
 * same fixture with the real Lean compiler and `#guard`-evaluates it against Node).
 */

const REL = "packages/front/test/fixtures/loud-emission-failures/input.ts"

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

async function extracted(): Promise<{ readonly mod: TsirModule; readonly outcomes: ReadonlyMap<string, string> }> {
  const { program, outcomes } = await extractTypeValid("packages/front/test/fixtures/loud-emission-failures/tsconfig.json", { repoRoot: repositoryRoot() })
  const mine = outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`))
  return { mod: program.modules.find((m) => m.path === REL) as TsirModule, outcomes: new Map(mine.map((o) => [o.decl.slice(`v:${REL}#`.length), o.status])) }
}

/** The TSIR of a body without spans and types, for comparing shapes. */
const shape = (value: unknown): unknown =>
  Array.isArray(value)
    ? value.map(shape)
    : typeof value === "object" && value !== null
      ? Object.fromEntries(Object.entries(value).filter(([k]) => k !== "span" && k !== "type").map(([k, v]) => [k, shape(v)]))
      : value

const bodyOf = (mod: TsirModule, name: string): unknown => shape((mod.functions.find((f) => f.name === name) as TsirFunction).body)

describe("the constructs of T-P0-36 extract (none is refused)", () => {
  it("extracts every function of the fixture", { timeout: 120000 }, async () => {
    const { outcomes } = await extracted()
    expect(Object.fromEntries(outcomes)).toEqual({
      incr: "extracted",
      bump: "extracted",
      neg: "extracted",
      ones: "extracted",
      tryRet: "extracted",
      tryRetThrown: "extracted",
      catchOnlyReturns: "extracted",
      catchAssign: "extracted",
    })
  })

  it("lowers each construct to the TSIR the translator emits", { timeout: 120000 }, async () => {
    const { mod } = await extracted()
    // Item 1: an assignment whose target is the parameter's local.
    expect(bodyOf(mod, "incr")).toEqual([
      { k: "assign", target: { k: "local", local: "l:x" }, value: { k: "num", op: "add", args: [{ k: "var", ref: "l:x" }, { k: "lit", value: 1 }] } },
      { k: "return", value: { k: "var", ref: "l:x" } },
    ])
    // Item 2: a throw of the string literal.
    expect(bodyOf(mod, "neg")).toEqual([
      { k: "if", cond: { k: "num", op: "lt", args: [{ k: "var", ref: "l:x" }, { k: "lit", value: 0 }] }, then: [{ k: "throw", value: { k: "lit", value: "neg" } }], else: [] },
      { k: "return", value: { k: "var", ref: "l:x" } },
    ])
    // Item 3: an opaque external call whose argument is a lambda of no parameter, typed as a function of none.
    expect(mod.externals.map((e) => e.id)).toEqual(["x:es/Array#prototype.flatMap"])
    const ones = (mod.functions.find((f) => f.name === "ones") as TsirFunction).body[0] as unknown as { value: { k: string; args: { k: string; params: unknown[]; type: { k: string; params: unknown[] } }[] } }
    expect(ones.value.k).toBe("extCall")
    expect(ones.value.args.map((a) => [a.k, a.params.length, a.type.k, a.type.params.length])).toEqual([["lambda", 0, "fn", 0]])
    // Item 4: returns inside the try body and the handler.
    expect(bodyOf(mod, "tryRet")).toEqual([
      {
        k: "try",
        body: [
          { k: "if", cond: { k: "num", op: "gt", args: [{ k: "var", ref: "l:x" }, { k: "lit", value: 0 }] }, then: [{ k: "return", value: { k: "lit", value: 1 } }], else: [] },
          { k: "return", value: { k: "lit", value: 2 } },
        ],
        catchBinding: null,
        handler: [{ k: "return", value: { k: "lit", value: 3 } }],
        finalizer: null,
      },
    ])
    // The fifth shape: the handler assigns the outer local.
    const tryStmt = (bodyOf(mod, "catchAssign") as { k: string; handler?: unknown }[]).find((s) => s.k === "try")
    expect(tryStmt?.handler).toEqual([{ k: "assign", target: { k: "local", local: "l:r" }, value: { k: "num", op: "neg", args: [{ k: "lit", value: 1 }] } }])
  })
})
