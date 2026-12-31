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
const MODEL = ["armsD", "assertedD", "assignD", "boolCastD", "boolSaidD", "dfltD", "eitherCastD", "equalD", "genD", "listPredD", "loopD", "nestedD", "nestedMemberD", "onlyTagE", "optCastD", "optMemberD", "pushD", "resultD", "sameCastD", "sameFieldD", "sameListD", "sameMapD", "sameOptD", "sameTupleD", "spreadInD", "toOtherD", "wideCastD", "wideMemberD", "wideRecordD", "wideRecordUnionD"]
/** The programs with a claim that has no check: one of a function, of a union inside a member, or of a predicate that claims a constant of a wider property. Two of them
 * hold a constant whose value the model does not reach. */
const REFUSED = ["const2D", "constD", "eitherD", "givenD", "lessCastD", "memD", "methodD", "nestedPredD", "paramD", "recurD", "sameFnD", "setD", "widePred1D", "widePredD", "widerD"]

/** The functions of `casts.ts` that end another way than their claim says: nothing checks a cast of a function; a constant with a false claim is not
 * translated; a variant that can be two of the target, or a record that lacks a property of it, has no step (a record whose tag says which one it is has one, T-P6-338); and an optional property keeps its own text in the model, which is Node's. */
const CASTS_REFUSED = ["constAbsentD", "constDeepD", "constFalseD", "constMapD", "constNilD", "constNumbersD", "constRecordD", "constTupD", "constWideTagD", "constWiderD", "fnE", "lacksD", "lacksOneD", "levelsE", "splitE"]
const CASTS_APART: ReadonlyMap<string, Answer> = new Map([...CASTS_REFUSED.map((name): [string, Answer] => [name, "refused"]), ["optND", "="]])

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
      "=": ["const3E", "rightE", "wideCastE"],
    })
    expect(of("refused")).toEqual(REFUSED)
    expect(MODEL.length + REFUSED.length + 3).toBe(names.length)
  })

  it("a cast to a part of a union, and one that claims a constant of a wider property, are checked on the value (T-P6-576)", { timeout: 600000 }, async () => {
    const path = `${DIR}/casts.ts`
    const { program } = await recorded(`${DIR}/tsconfig.json`)
    const names = closed(path, /[DE]$/)
    const found = await answers([program.modules.find((m) => m.path === path)!], new Map([[path, names]]), REPO, "ContradictingCasts")
    const expected = (name: string): Answer => CASTS_APART.get(name) ?? (name.endsWith("E") ? "=" : "model")
    expect(Object.fromEntries([...found].map(([key, answer]) => [key.slice("casts.".length), answer]))).toEqual(Object.fromEntries(names.map((name) => [name, expected(name)])))
    expect(names.length).toBeGreaterThan(50)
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
    expect({ ran: found.size, "=": count("="), model: count("model"), refused: count("refused") }).toEqual({ ran: 1122, "=": 607, model: 226, refused: 289 })
    // Every way is one that some value took to Node's text, but for those of a claim that needs no check.
    const ways = (answer: Answer): ReadonlySet<string> => new Set([...found].filter(([, a]) => a === answer).map(([name]) => runs.get(name)!.way.replace(/_.*/, "")))
    expect([...new Set([...runs.values()].map((run) => run.way.replace(/_.*/, "")))].filter((way) => !ways("=").has(way))).toEqual([])
  })
})
