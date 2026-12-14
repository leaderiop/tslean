import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { beginDeclaration, bug, reserveLocalId, type LowerContext } from "../src/lower/context.ts"
import { extractProgram } from "../src/lower/module.ts"
import type { LocalId } from "@ts-lean/tsir"

/** T-P2-128 (front mutation area `stmt`: lower/stmt.ts, lower/context.ts, lower/gen.ts). The statement and Effect.gen
 * forms below are ones no other front test reaches (the area's enumeration counted them as covered by no test). Each is
 * pinned at `extractProgram`, the interface every consumer reads: the declaration's outcome, its refusal code, and the
 * located message's explanation (the refusal says what the subset excludes and why, EL-COMP-005). The two Effect.gen
 * blocks that lower are pinned by the captures of their block lambda (the locals the block reads but does not bind). */

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const STMT_DIR = "packages/front/test/fixtures/mutation-stmt"
const GEN_DIR = "packages/front/test/fixtures/mutation-stmt-gen"

type Extraction = Awaited<ReturnType<typeof extractProgram>>

// Each test extracts its fixture itself (no cache shared between tests): the mutation run attributes the lowering's
// coverage per test and re-runs only the covering tests, so a test that read another test's cached extraction would cover
// nothing and kill nothing. One test per fixture keeps that to one extraction per mutant.
const stmtFixture = (): Promise<Extraction> => extractProgram(`${STMT_DIR}/tsconfig.json`, { repoRoot: repositoryRoot() })
const genFixture = (): Promise<Extraction> => extractProgram(`${GEN_DIR}/tsconfig.json`, { repoRoot: repositoryRoot(), keepEffectComputations: true })

function outcomeOf(x: Extraction, name: string): { readonly status: string; readonly codes: readonly string[] } {
  const found = x.outcomes.find((o) => o.decl.endsWith(`#${name}`))
  if (found === undefined) throw new Error(`no outcome for ${name}`)
  return { status: found.status, codes: found.codes.map(String) }
}

/** The 1-based line of the first line of `dir/input.ts`, from the declaration `name` on, that contains `marker`. */
function lineOf(dir: string, name: string, marker: string): number {
  const lines = readFileSync(join(repositoryRoot(), dir, "input.ts"), "utf8").split("\n")
  const start = lines.findIndex((line) => new RegExp(`\\b(?:function|const) ${name}\\b`).test(line))
  if (start < 0) throw new Error(`no declaration ${name}`)
  const at = lines.findIndex((line, index) => index >= start && line.includes(marker))
  if (at < 0) throw new Error(`no ${marker} after ${name}`)
  return at + 1
}

/** The messages of the diagnostics with `code` located at `line` of `dir/input.ts`. */
function messagesAt(x: Extraction, dir: string, code: string, line: number): string[] {
  return x.program.diagnostics.filter((d) => d.code === code && d.span.file.endsWith(`${dir}/input.ts`) && d.span.line === line).map((d) => d.message)
}

/** name, the statement's marker text, the refusal code, the explanation the located message carries. */
const REFUSED: readonly (readonly [name: string, marker: string, code: string, text: string])[] = [
  ["debuggerInBody", "  debugger", "TSL-E230", ": this statement form is outside the verified subset"],
  ["classInBody", "class Local", "TSL-E230", ": this statement form is outside the verified subset"],
  ["nonNullIncrement", "o.n!++", "TSL-E215", "`++`/`--` of something other than a local, or a field or element path rooted at one"],
  ["callResultIncrement", "f().n++", "TSL-E215", "`++`/`--` of something other than a local, or a field or element path rooted at one"],
  ["recordLogical", "??=", "TSL-E215", "a logical assignment to an element: JavaScript reads the element with its read type"],
  ["defaultAfterCase", "default:", "TSL-E235", "this case falls through into default — every non-empty case ends with break/return"],
  ["lastCaseFallsOut", "switch (x)", "TSL-E235", "the last case falls out of the switch — give it a body with break/return"],
  ["caseFallsThrough", "case 1:", "TSL-E235", "this case falls through — end every non-empty case with break, continue, return or throw"],
  ["forOfExpressionHead", "for (a of xs)", "TSL-E230", "for…of needs exactly one `const <name>` or `let <name>` binding"],
  ["forOfDestructure", "for (const [a] of xs)", "TSL-E230", "destructuring for…of bindings are outside the verified subset — bind the element, then pick fields"],
  ["forOfVar", "for (var a of xs)", "TSL-E231", "`var` hoists across blocks — use `let`, or `const` when never reassigned"],
  ["catchDestructure", "catch ({ message })", "TSL-E230", "a destructuring catch binding binds several names — catch the value, then read its fields"],
  ["breakOutside", "  break", "TSL-E230", "`break` outside a loop or switch"],
  ["breakUnknownLabel", "break nowhere", "TSL-E236", "break nowhere has no such labeled loop in scope"],
  ["continueOutside", "  continue", "TSL-E230", "`continue` outside a loop"],
  ["continueUnknownLabel", "continue nowhere", "TSL-E236", "continue nowhere has no such labeled loop in scope"],
  ["letPattern", "function letPattern", "TSL-E241", "ts-lean internal error: a destructuring declaration without an initializer"],
  ["tupleRest", "...xs: [number, string]", "TSL-E230", "tuple-typed rest parameter `...xs`: the call passes its members as separate arguments"],
  ["callsTupleRest", "tupleRest(1", "TSL-E230", "call of `tupleRest`, whose signature has a tuple-typed rest parameter: the call passes the members as separate arguments"],
  ["powAssign", "**=", "TSL-E215", "`**=` is not lowered: write the assignment `x = x ** e`"],
]

/** Declarations that lower (the form is admitted). */
const EXTRACTED = ["parenAssign", "continueOuter"]

/** An update hoisted out of an assignment's right side is refused (TSL-E215) only when it replaces an object the target is
 * reached through. `o.m++` and `xs[0]++` update a sibling place, so the lowering keeps them; the declaration is refused
 * later, by the interior-assignment rule (TSL-E314, located at the assignment), never by the hoisting rule. */
const SIBLING_UPDATES: readonly (readonly [name: string, text: string])[] = [
  ["fieldThenCounter", "`o.m` is assigned in place"],
  ["elementCounter", "`xs[…]` is assigned in place"],
]

/** What a declaration of the fixture came to: its outcome, and whether its located diagnostic carries `text`. */
function observed(x: Extraction, dir: string, name: string, code: string, marker: string, text: string) {
  return { name, ...outcomeOf(x, name), located: messagesAt(x, dir, code, lineOf(dir, name, marker)).some((message) => message.includes(text)) }
}

describe("T-P2-128 statement forms (lower/stmt.ts)", () => {
  it("each form is refused at its statement with its code and explanation, or lowers", async () => {
    const x = await stmtFixture()
    expect(REFUSED.map(([name, marker, code, text]) => observed(x, STMT_DIR, name, code, marker, text))).toEqual(
      REFUSED.map(([name, , code]) => ({ name, status: "refused", codes: [code], located: true })),
    )
    expect(EXTRACTED.map((name) => ({ name, ...outcomeOf(x, name) }))).toEqual(EXTRACTED.map((name) => ({ name, status: "extracted", codes: [] })))
    expect(SIBLING_UPDATES.map(([name, text]) => observed(x, STMT_DIR, name, "TSL-E314", "o.p.x =", text))).toEqual(
      SIBLING_UPDATES.map(([name]) => ({ name, status: "refused", codes: ["TSL-E314"], located: true })),
    )
    const updateLines = SIBLING_UPDATES.map(([name]) => lineOf(STMT_DIR, name, "o.p.x ="))
    expect(x.program.diagnostics.filter((d) => d.code === "TSL-E215" && updateLines.includes(d.span.line) && d.span.file.endsWith(`${STMT_DIR}/input.ts`))).toEqual([])
  })
})

/** The block lambda of the one `Effect.gen` call in function `name`: the lambda whose body is the `genBlock`. */
function genLambdaOf(x: Extraction, name: string): { readonly captures: readonly string[] } {
  const fn = x.program.modules.flatMap((m) => m.functions).find((f) => f.id.endsWith(`#${name}`))
  if (fn === undefined) throw new Error(`no function ${name}`)
  const found: { captures: readonly string[] }[] = []
  const visit = (value: unknown): void => {
    if (Array.isArray(value)) {
      for (const item of value) visit(item)
      return
    }
    if (value === null || typeof value !== "object") return
    const node = value as { k?: unknown; body?: unknown; captures?: unknown }
    if (node.k === "lambda" && Array.isArray(node.body) && (node.body[0] as { k?: unknown } | undefined)?.k === "genBlock") found.push(node as { captures: readonly string[] })
    for (const child of Object.values(value)) visit(child)
  }
  visit(fn.body)
  if (found.length !== 1) throw new Error(`${name}: ${found.length} Effect.gen block lambdas`)
  return found[0]!
}

/** name, the call's marker text, the explanation of its located TSL-E401. */
const GEN_REFUSED: readonly (readonly [name: string, marker: string, text: string])[] = [
  ["plainFunction", "Effect.gen(function ()", "Effect.gen takes an inline `function*` in v0 (a generator value or a non-generator function is outside the block form)"],
  ["withParameter", "Effect.gen(function* (n", "the Effect.gen generator takes no parameters"],
]

describe("T-P2-128 Effect.gen blocks (lower/gen.ts)", () => {
  it("the refused block forms are located TSL-E401s; the lowered blocks capture exactly the outer locals they use", async () => {
    const x = await genFixture()
    expect(GEN_REFUSED.map(([name, marker, text]) => observed(x, GEN_DIR, name, "TSL-E401", marker, text))).toEqual(
      GEN_REFUSED.map(([name]) => ({ name, status: "refused", codes: ["TSL-E401"], located: true })),
    )
    // A block that only assigns an outer local captures it (the assigned place's root); a for…of binding and a `let`
    // inside the block are bound by it, not captured.
    expect(["assignsOuter", "loopInGen"].map((name) => ({ name, ...outcomeOf(x, name), captures: genLambdaOf(x, name).captures }))).toEqual([
      { name: "assignsOuter", status: "extracted", codes: [], captures: ["l:n"] },
      { name: "loopInGen", status: "extracted", codes: [], captures: ["l:xs"] },
    ])
    // A field assignment inside the block reaches its root local: refused by the interior-assignment rule only.
    expect(outcomeOf(x, "fieldInGen")).toEqual({ status: "refused", codes: ["TSL-E314"] })
  })
})

describe("T-P2-128 lowering invariants (lower/context.ts)", () => {
  it("bug throws the internal-error message it is given", () => {
    expect(() => bug("an invariant")).toThrowError(new Error("ts-lean internal error: an invariant"))
  })

  it("a local id reserved twice in one declaration is an internal error that names it", () => {
    const ctx = {} as LowerContext
    reserveLocalId(ctx, "l:x" as LocalId)
    expect(() => reserveLocalId(ctx, "l:x" as LocalId)).toThrowError(new Error("ts-lean internal error: local id l:x reserved twice in one declaration"))
  })

  it("a declaration that starts with a local in scope is an internal error that counts them", () => {
    const ctx = { locals: new Map([["x", "l:x"], ["y", "l:y"]]) } as unknown as LowerContext
    expect(() => beginDeclaration(ctx)).toThrowError(new Error("ts-lean internal error: 2 local binding(s) in scope at the start of a declaration"))
  })

  it("beginDeclaration restarts the issued ids, so an id may be reserved again in the next declaration", () => {
    const ctx = { locals: new Map() } as unknown as LowerContext
    reserveLocalId(ctx, "l:x" as LocalId)
    beginDeclaration(ctx)
    expect(() => reserveLocalId(ctx, "l:x" as LocalId)).not.toThrow()
  })
})
