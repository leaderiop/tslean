import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { runsAsNode } from "./support/runs-as-node.ts"
import { numberTerm } from "./support/scalar-terms.ts"

/** T-P6-740: under a comment that silences an error of TypeScript, a value can have another type than its place. Lean stops at such a term,
 * and with it every module that needs this one. The declaration is refused before that, and the rest of the program is built. */

const DIR = "packages/translate/test/fixtures/silenced-type-errors"
const TWO_TYPES = /"code":"TSL-E500".*no value is of both types/
const NO_CONVERSION = /"code":"TSL-E512".*has no conversion/
const NO_ITERATION = /"code":"TSL-E500".*the iteration of a dictionary has no emission/
/** The declarations that the translator refuses, with the reason and what Node gives for 0 and for 2. */
const REFUSED: Readonly<Record<string, readonly [why: RegExp, ...node: readonly unknown[]]>> = {
  textIsNumber: [TWO_TYPES, false, false],
  truthIsNumber: [TWO_TYPES, true, true],
  optionalTextIsNumber: [TWO_TYPES, false, false],
  twoOptionals: [TWO_TYPES, false, false],
  textCaseOfNumber: [TWO_TYPES, 2, 2],
  numberCaseOfText: [TWO_TYPES, 2, 2],
  zeroCaseOfText: [TWO_TYPES, 2, 2],
  truthCaseOfOptional: [TWO_TYPES, 2, 2],
  dictionaryAsMap: [NO_CONVERSION, undefined, undefined],
  dictionaryInRecord: [NO_CONVERSION, undefined, undefined],
  mapAsDictionary: [NO_CONVERSION, undefined, undefined],
  numbersAsTexts: [NO_CONVERSION, "0", "2"],
  numberKeysAsTexts: [NO_CONVERSION, 1, 1],
  loopOverDictionary: [NO_ITERATION, "TypeError", "TypeError"],
}
/** Those the front end refuses: a library call that no modelled form takes, or a read through a value that may be absent. Or the call is an
 * external, of which nothing is known. */
const IN_FRONT: Readonly<Record<string, readonly [status: "external" | "refused", ...node: readonly unknown[]]>> = {
  splitAtNumber: ["external", 1, 1],
  splitAtNothing: ["external", 1, 2],
  splitUpToText: ["external", 2, 2],
  mapByText: ["external", "TypeError", "TypeError"],
  sortByTruth: ["refused", 3, 2],
  sortInPlaceByTruth: ["refused", 3, 2],
  lengthOfNull: ["refused", "TypeError", 2],
  lengthOfAbsent: ["refused", "TypeError", 1],
  fieldOfAbsent: ["refused", "TypeError", 2],
  fieldOfElement: ["refused", "TypeError", 2],
  fieldThatMayBeAbsent: ["refused", "TypeError", false],
  elementOfAbsent: ["refused", "TypeError", true],
  spreadOfDictionary: ["refused", "TypeError", "TypeError"],
}
const RUN = ["sameTexts", "twoOptionals", "noSuchText", "noSuchNumber", "cases", "truthCases", "numberCases", "lengthThroughChain", "lengthOfOne", "splitAtWay", "sortedBy", "defaultOfText", "defaultOfTruth", "splitWithLimit", "throughChain", "throughTest", "overMap", "noLabel", "sortedByOrder", "namedKeys", "boxes", "zeroLabel", "zeroTag", "zeroTagLabel"]

const recorded = recordings(import.meta.url)
const modules = async (): Promise<readonly TsirModule[]> => (await recorded(`${DIR}/tsconfig.json`)).program.modules
const named = (all: readonly TsirModule[], name: string): TsirModule => all.find((m) => m.path === `${DIR}/${name}.ts`)!

describe("a value whose type is not that of its place, under a silenced error (T-P6-740)", () => {
  it("only the declaration is refused, with the reason", async () => {
    const { declarations } = translate([named(await modules(), "refused")])
    for (const [name, [why]] of Object.entries(REFUSED)) expect(JSON.stringify(declarations.get(`v:${DIR}/refused.ts#${name}`)), name).toMatch(why)
    for (const [name, [status]] of Object.entries(IN_FRONT)) expect(declarations.get(`v:${DIR}/refused.ts#${name}`)?.status, name).toBe(status === "external" ? "emitted" : undefined)
    expect(declarations.get(`v:${DIR}/refused.ts#absent`)?.status).toBe("emitted")
  })

  it("the rest of the module is built by the real Lean compiler, with the library calls as externals", { timeout: 900000 }, async () => {
    const mod = named(await modules(), "refused")
    const { files, root, modules: byPath } = translate([mod])
    const externals = files[`${root}/External.lean`]!.split("\n").filter((line) => line.startsWith("opaque "))
    expect(externals.map((line) => /ext_es_(\w+)_[0-9a-f]{8} /.exec(line)?.[1]).sort()).toEqual(["ReadonlyArray_prototype_map", "String_prototype_split", "String_prototype_split", "String_prototype_split"])
    const text = files[byPath.get(mod.path)!.file]!
    const program = (guard: string) =>
      [HEADER([mod]).split("\n").filter((line) => !line.startsWith("opaque ")).join("\n"), "namespace TsLeanCorpus.External", ...externals, "end TsLeanCorpus.External", text.slice(text.indexOf("namespace ")), guard].join("\n")
    const absentIsNone = (at: number) => `#guard (match (${/^namespace (\S+)/m.exec(text)![1]}.absent (ε := Empty) ${numberTerm(at)}).run with | some (.ok none) => true | _ => false)`
    const built = await lean(program(absentIsNone(0)))
    expect(built.output).not.toContain("error")
    expect(built.status).toBe(0)
    expectRejected(await lean(program(absentIsNone(2))), FALSE_GUARD)
  })

  it("what Node does with each", async () => {
    const node = (await import(pathToFileURL(join(REPO, `${DIR}/refused.ts`)).href)) as Record<string, (n: number) => unknown>
    const of = (name: string) => [0, 2].map((n) => { try { return node[name]!(n) } catch (error) { return (error as Error).name } })
    for (const [name, [, ...values]] of Object.entries(REFUSED)) expect(of(name), name).toEqual(values)
    for (const [name, [, ...values]] of Object.entries(IN_FRONT)) expect(of(name), name).toEqual(values)
  })

  it("the same forms with types that fit give Node's value in the real Lean compiler", { timeout: 900000 }, async () => {
    const run = await runsAsNode([named(await modules(), "accepted")], DIR, ["accepted"], { accepted: RUN })
    expect(run.agrees.output).not.toContain("error")
    expect(run.agrees.status).toBe(0)
    expectRejected(run.wrong, FALSE_GUARD)
  })
})
