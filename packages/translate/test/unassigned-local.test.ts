import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirStmt, TsirType } from "@ts-lean/tsir"
import { translate } from "../src/translation.ts"
import { C, NUM, TYPES, VOID, bumpCounter, fn, ret } from "./support/backward-module.ts"
import { REPO } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { runsAsNode } from "./support/runs-as-node.ts"
import { translateOne } from "./support/translate-one.ts"

/** T-P6-732: a variable that nothing has written yet is `undefined` in JavaScript. A type whose only nil is `null` has no value for it, so a
 * read that no write is proven to precede is refused; one that is, runs as in Node (this process imports the fixture). */

const DIR = "packages/translate/test/fixtures/unassigned-local"
const RUN = ["branches", "allCases", "earlyBreak", "bothOfTry", "handlerLeaves", "numberInTry", "numberInCases", "onlyNull", "neverRead", "eachTurn", "hasUndefined", "hasBoth", "onlyUndefined", "emptyReturnAtBoth", "emptyReturnAtUndefined", "emptyReturnAtUnknown", "endAtBoth", "endOfEmptyBody", "emptyReturnAtVoid", "unknownLocal", "endOfEmptyBodies", "voidLeftOut", "voidLocal"]
const HELPERS = ["code", "nothingAtBoth", "nothingAtUndefined", "nothingAtUnknown", "endOfBoth", "emptyBody", "nothingIn", "emptyVoid", "emptyUndefined", "takesVoid"]
const REFUSED = ["oneBranch", "silenced", "onlyNull", "typeOf", "returned", "noDefault", "breakBeforeWrite", "scrutinee", "handlerForgets", "handlerReads", "finallyReads", "inLoop", "eachTurn"]
/** The other ways to `undefined`, with the code and the reason. */
const NO_UNDEFINED: Readonly<Record<string, RegExp>> = {
  emptyReturn: /"code":"TSL-E512".*a `return` without a value gives `undefined`, and the result type has no `undefined`/,
  emptyReturnAtNull: /"code":"TSL-E512".*a `return` without a value/,
  emptyReturnAtNumber: /"code":"TSL-E512".*a `return` without a value/,
  leftOut: /"code":"TSL-E500".*omits its parameter 1 of 1, which is not optional/,
}

const recorded = recordings(import.meta.url)
const modules = async (): Promise<readonly TsirModule[]> => (await recorded(`${DIR}/tsconfig.json`)).program.modules
const named = (all: readonly TsirModule[], name: string): TsirModule => all.find((m) => m.path === `${DIR}/${name}.ts`)!

describe("a variable that has no value yet (T-P6-732)", () => {
  it("every read that may come first is refused, with the reason", async () => {
    const module = named(await modules(), "refused")
    expect(new Set(module.functions.map((f) => f.name))).toEqual(new Set([...REFUSED, ...Object.keys(NO_UNDEFINED), "isNull"]))
    const { declarations } = translate([module])
    for (const name of REFUSED) expect(JSON.stringify(declarations.get(`v:${DIR}/refused.ts#${name}`)), name).toMatch(/"code":"TSL-E508".*`let a` has no initialiser and its type has no `undefined` to start from \(a read is not proven to follow a write on every path\)/)
    for (const [name, reason] of Object.entries(NO_UNDEFINED)) expect(JSON.stringify(declarations.get(`v:${DIR}/refused.ts#${name}`)), name).toMatch(reason)
  })

  it("the programs differ from `null` in Node", async () => {
    const node = (await import(pathToFileURL(join(REPO, `${DIR}/refused.ts`)).href)) as Record<string, (n: number) => unknown>
    expect(["oneBranch", "silenced", "onlyNull", "typeOf", "returned", "inLoop", "emptyReturn", "emptyReturnAtNull", "leftOut"].map((name) => node[name]!(0))).toEqual([8, 8, 8, 7, undefined, 8, undefined, undefined, 8])
  })

  it("the end of a body at the type `null` is a failure of the model, never `null`", { timeout: 900000 }, async () => {
    const run = await runsAsNode([named(await modules(), "ends")], DIR, ["ends"], { ends: ["atEmptyBody", "atOnePath"] }, undefined, { "ends.atEmptyBody": [0, 1, 2, 30], "ends.atOnePath": [0] })
    expect(run.agrees.output).not.toContain("error")
    expect(run.agrees.status).toBe(0)
  })

  it("a function that writes to a parameter gives `undefined` with the state, or the model fails", () => {
    // The front end admits no such function yet: the TSIR is built by hand, like that of `backward-mode.test.ts`.
    const last = (result: TsirType, body: readonly TsirStmt[]): string =>
      translateOne({ fn: fn("ends", C, result, [bumpCounter("c"), ...body], { mutates: ["c"] }) }, { types: TYPES }).bodyLines.at(-1)!.trim()
    const nil = (none: "undef" | "null" | "both"): TsirType => ({ k: "option", some: NUM, none })
    expect([nil("undef"), nil("both"), { k: "undef" }, VOID].map((type) => last(type as TsirType, []))).toEqual(["pure (none, c)", "pure (TsLean.Nilable.undef, c)", "pure ((), c)", "pure ((), c)"])
    expect([nil("null"), { k: "null" }, NUM].map((type) => last(type as TsirType, []))).toEqual(Array(3).fill("TsLean.failModel TsLean.ModelError.unsupported"))
    expect(last(nil("both"), [ret(null)])).toBe("return (TsLean.Nilable.undef, c)")
  })

  it("a read after a write, or at a type that has `undefined`, gives Node's value in the real Lean compiler", { timeout: 900000 }, async () => {
    const module = named(await modules(), "accepted")
    expect(new Set(module.functions.map((f) => f.name))).toEqual(new Set([...HELPERS, ...RUN]))
    expect(Object.values(translate([module]).files).join("\n")).toMatch(/takesVoid \(?n\)? \(?TsLean\.JsVoid\.dropped/)
    const run = await runsAsNode([module], DIR, ["accepted"], { accepted: RUN })
    expect(run.agrees.output).not.toContain("error")
    expect(run.agrees.status).toBe(0)
    expectRejected(run.wrong, FALSE_GUARD)
  })
})
