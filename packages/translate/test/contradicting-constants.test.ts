import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { claimsTag } from "../src/expr/type-relations.ts"
import { DEFAULT_LEAN_ROOT, leanNames } from "../src/lean-names.ts"
import { indexProgram } from "../src/program.ts"
import type { DeclarationScope } from "../src/scope.ts"
import { REPO } from "./support/lean-probe.ts"
import { unionPairs, unionProgram } from "./support/random-unions.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { answers, unionVerdict } from "./support/union-answers.ts"
import type { Answer } from "./support/union-answers.ts"

/** T-P6-572: a value of a tagged union goes to the member that all its constants fit. The translator looked at the one property that
 * tells the target apart, and took unions of one Lean type for one another, so a value whose claim was false read as a constant that it does
 * not have: `"2"` for a `code` of `"3"`. Such a program is refused or the model fails; a claim that is true gives Node's value. */

const recorded = recordings(import.meta.url)
const DIR = "packages/translate/test/fixtures/contradicting-constants"

/** The programs whose claim is false of the value, so the model fails; `onlyTagE` reads what is true of it. */
const MODEL = ["armsD", "assertedD", "assignD", "boolCastD", "boolSaidD", "dfltD", "equalD", "genD", "listPredD", "loopD", "onlyTagE", "pushD", "resultD", "sameCastD", "sameFieldD", "sameListD", "sameMapD", "sameOptD", "sameTupleD", "spreadInD", "toOtherD", "wideRecordD"]
/** The programs with a claim that has no check: one of a function, of a union inside a member, or of a property that the value may not have. Two of them
 * hold a constant whose value the model does not reach. */
const REFUSED = ["const2D", "constD", "eitherCastD", "eitherD", "givenD", "lessCastD", "memD", "methodD", "nestedD", "nestedMemberD", "nestedPredD", "optCastD", "optMemberD", "paramD", "recurD", "sameFnD", "setD", "wideCastD", "wideCastE", "wideMemberD", "widePred1D", "widePredD", "wideRecordUnionD", "widerD"]

const closed = (path: string, pattern: RegExp): readonly string[] =>
  [...readFileSync(join(REPO, path), "utf8").matchAll(/^export function (\w+)\(\): /gm)].map((m) => m[1]!).filter((name) => pattern.test(name))

describe("a member of a union goes to the member that all its constants fit (T-P6-572)", () => {
  it("by hand: a false claim is refused or fails in the model, a true one gives Node's value", { timeout: 600000 }, async () => {
    const path = `${DIR}/input.ts`
    const { program } = await recorded(`${DIR}/tsconfig.json`)
    const names = closed(path, /[DE]$/)
    const found = await answers([program.modules.find((m) => m.path === path)!], new Map([[path, names]]), REPO, "ContradictingByHand")
    const of = (answer: Answer): readonly string[] => [...found].filter(([, a]) => a === answer).map(([name]) => name.slice("input.".length)).sort()
    expect({ model: of("model"), "=": of("=") }).toEqual({
      model: MODEL,
      "=": ["const3E", "rightE"],
    })
    expect(of("refused")).toEqual(REFUSED)
    expect(MODEL.length + REFUSED.length + 2).toBe(names.length)
  })

  it("a target without a record says no constant, so nothing contradicts it", async () => {
    const { program } = await recorded(`${DIR}/tsconfig.json`)
    const { params } = program.modules.find((m) => m.path === `${DIR}/input.ts`)!.functions.find((f) => f.name === "sameCast")!
    const types = new Map(program.modules.flatMap((m) => m.types).map((d) => [String(d.id), d]))
    const ctx = { program: { facts: { types } } } as unknown as DeclarationScope
    expect(claimsTag(params[0]!.type, { k: "str" }, ctx)).toBe(false)
  })

  it("the functions that were accepted since T-P6-398 without a comparison answer as Node does", { timeout: 600000 }, async () => {
    const path = `${DIR}/compared.ts`
    const { program } = await recorded(`${DIR}/tsconfig.json`)
    const names = closed(path, /\d$/)
    // The record that holds a `Pair` has no name of its own.
    const module = program.modules.find((m) => m.path === path)!
    const held = leanNames(indexProgram([module]), DEFAULT_LEAN_ROOT).ref((module.functions.find((f) => f.name === "narrowedApart")!.result as { readonly decl: string }).decl, "record")
    const found = await answers([module], new Map([[path, names]]), REPO, "ContradictingCompared", ["Union_Pair", "Union_Outcome", held])
    expect(found.size).toBe(29)
    expect([...found].filter(([, answer]) => answer !== "=")).toEqual([])
  })
})

/** `scripts/random-unions.mjs` runs as many as it is asked for, from any seed. */
const SEED = 7
const PAIRS = 12
describe("generated unions of two to four members with two or three constants (T-P6-572)", () => {
  let root = ""
  beforeAll(() => {
    root = mkdtempSync(join(tmpdir(), "random-unions-"))
    mkdirSync(join(root, "gen"))
  })
  afterAll(() => rmSync(root, { recursive: true, force: true }))

  it("no way from one union to another gives a text that Node does not give, and no true claim fails", { timeout: 900000 }, async () => {
    const programs = unionPairs(SEED, PAIRS).map((pair, i) => unionProgram(pair, `u${i}`))
    expect(new Set(programs.map((p) => p.lines.join())).size).toBe(PAIRS)
    const options = JSON.parse(readFileSync(join(REPO, DIR, "tsconfig.json"), "utf8")) as object
    writeFileSync(join(root, "gen/tsconfig.json"), JSON.stringify({ ...options, files: programs.map((p) => `${p.name}.ts`) }))
    const { found, runs, wrong, lost, count } = await unionVerdict(programs, root, () => recorded("gen/tsconfig.json", { root }), "ContradictingGenerated")
    expect(wrong).toEqual([])
    expect(lost).toEqual([])
    expect({ ran: found.size, "=": count("="), model: count("model"), refused: count("refused") }).toEqual({ ran: 1122, "=": 507, model: 158, refused: 457 })
    // Every way is one that some value took to Node's text, but for those of a claim that needs no check.
    const ways = (answer: Answer): ReadonlySet<string> => new Set([...found].filter(([, a]) => a === answer).map(([name]) => runs.get(name)!.way.replace(/_.*/, "")))
    expect([...new Set([...runs.values()].map((run) => run.way.replace(/_.*/, "")))].filter((way) => !ways("=").has(way))).toEqual([])
  })
})
