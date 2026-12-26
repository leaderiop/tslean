import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirFunction, TsirModule, TsirStmt } from "@ts-lean/tsir"
import { extractTypeValid } from "../../front/src/extract.ts"
import { admittedLocalBuilders } from "../../front/src/lower/receiver-mutation.ts"
import { localBuilderRebindings } from "../src/builders.ts"
import { DIR, EXTRACTED, REL } from "./support/builder-frames.ts"
import { REPO } from "./support/lean-probe.ts"

/** T-P2-140, the parity of the two sides: a call the front end admits as an update of an owned local builder is one the
 * translator rebinds, and back. A call only one of them takes is an update that is dropped or refused.
 *
 * End-to-end: it calls the front end's `admittedLocalBuilders`, and no TSIR document holds that answer. What the translator
 * makes of the same fixture is in `lambda-builders.test.ts`. */

async function fixture(): Promise<{ mod: TsirModule }> {
  const { program } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
  return { mod: program.modules.find((m) => m.path === REL) as TsirModule }
}

const fn = (mod: TsirModule, name: string): TsirFunction => mod.functions.find((f) => f.id === `v:${REL}#${name}`) as TsirFunction

/** The block body of the first lambda in `stmts` (walk order). */
function firstLambda(stmts: readonly TsirStmt[]): Extract<TsirExpr, { readonly k: "lambda" }> {
  let found: Extract<TsirExpr, { readonly k: "lambda" }> | undefined
  const visit = (node: unknown): void => {
    if (found !== undefined || node === null || typeof node !== "object") return
    if ((node as { k?: unknown }).k === "lambda" && Array.isArray((node as { body?: unknown }).body)) {
      found = node as Extract<TsirExpr, { readonly k: "lambda" }>
      return
    }
    for (const value of Object.values(node)) visit(value)
  }
  visit(stmts)
  if (found === undefined) throw new Error("no block-bodied lambda")
  return found
}

describe("the front end admits and the translator rebinds the same builders of a lambda's frame (T-P2-140)", () => {
  it("a `genBlock` body is no rebinding frame; a lambda inside a `genBlock` still is (front end and translator agree)", async () => {
    const { mod } = await fixture()
    const lambda = firstLambda(fn(mod, "insideLambda").body)
    const lambdaBody = lambda.body as readonly TsirStmt[]
    const push = (lambdaBody[1] as Extract<TsirStmt, { readonly k: "expr" }>).expr
    // The lambda's own statements, as the body of the function itself: admitted (T-P2-31) and rebound.
    expect(admittedLocalBuilders(lambdaBody).has(push)).toBe(true)
    expect(localBuilderRebindings({ body: lambdaBody }).has(push)).toBe(true)
    // The same statements as a `genBlock` body: neither admitted nor rebound.
    const inGen: TsirStmt[] = [{ k: "genBlock", lib: "pkg:effect/Effect#gen" as never, body: lambdaBody }]
    expect(admittedLocalBuilders(inGen).has(push)).toBe(false)
    expect(localBuilderRebindings({ body: inGen }).has(push)).toBe(false)
    // The lambda itself inside a `genBlock`: its block body is its own frame, on both sides.
    const lambdaInGen: TsirStmt[] = [{ k: "genBlock", lib: "pkg:effect/Effect#gen" as never, body: [{ k: "expr", expr: lambda }] }]
    expect(admittedLocalBuilders(lambdaInGen).has(push)).toBe(true)
    expect(localBuilderRebindings({ body: lambdaInGen }).has(push)).toBe(true)
  })

  it("the translator reads the frames the front end admits: every rebinding is an admitted call, and back", async () => {
    const { mod } = await fixture()
    for (const name of EXTRACTED) {
      const body = fn(mod, name).body
      const rebound = [...localBuilderRebindings({ body }).keys()]
      const admitted = admittedLocalBuilders(body)
      expect([name, admitted.size > 0, rebound.length, rebound.every((call) => admitted.has(call))]).toEqual([name, true, admitted.size, true])
    }
  })
})
