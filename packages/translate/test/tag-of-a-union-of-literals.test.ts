import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { beforeAll, describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { reference } from "../src/model-run.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { scalarTerm } from "./support/scalar-terms.ts"
import { ENDS, endGuard } from "./support/value-printer.ts"

/** T-P6-338: a record whose tag is typed as several literals (`{ _tag: k }` with `k: "A" | "B"`, `{ ok: b }`) lands at a tagged union as
 * the variant that the value of its tag names. A text that is none of them, which a cast claims, is a model failure. */

const DIR = "packages/translate/test/fixtures/tag-of-a-union-of-literals"
const REL = `${DIR}/input.ts`
const FALSE = ["falseTag", "falseUnion", "falseCast", "falseOptional"]
/** The arguments at which what the program claims of the record is true; a claim that is false ends in a model failure. */
const TRUE_OF: Readonly<Record<string, (tag: unknown, x: unknown) => boolean>> = {
  castVariant: (tag) => tag === "A",
  claimedOfThree: (tag) => tag === "A",
  claimedWithConstant: (tag, x) => tag === "A" && x === true,
}
const recorded = recordings(import.meta.url)

let modules: readonly TsirModule[]
beforeAll(async () => {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.status === "refused")).toEqual([])
  modules = program.modules
}, 600000)
const moduleAt = (path: string): TsirModule => modules.find((m) => m.path === path)!
const refusals = (mod: TsirModule): Readonly<Record<string, string>> =>
  Object.fromEntries([...translate([mod]).declarations].flatMap(([id, d]) => (d.status === "refused" ? [[id.split("#")[1]!, `${d.code}: ${d.detail}`]] : [])))

/** Each function of `input.ts` with the arguments it is run on. */
async function cases(): Promise<readonly { readonly name: string; readonly args: readonly (string | boolean)[]; readonly value: string }[]> {
  const node = (await import(pathToFileURL(join(REPO, REL)).href)) as Readonly<Record<string, unknown>>
  return moduleAt(REL).functions.filter((f) => typeof node[f.name] === "function").flatMap((f) => {
    const first: readonly (string | boolean)[] = f.params[0]!.type.k === "bool" ? [true, false] : ["A", "B"]
    const all = f.params.length === 1 ? first.map((x) => [x]) : first.flatMap((x) => [[x, true], [x, false]])
    return all.map((args) => ({ name: f.name, args, value: (node[f.name] as (...a: typeof args) => string)(...args) }))
  })
}

const linesOf = (guards: readonly string[]): readonly string[] =>
  [HEADER([moduleAt(REL)]), ...moduleText(moduleAt(REL)), `open ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}`, ...guards].join("\n").split("\n")
const run = (name: string, args: readonly (string | boolean)[]): string => `(${name} (ε := Empty) ${args.map(scalarTerm).join(" ")}).run`

describe("a tag that is typed as several literals (T-P6-338)", () => {
  it("gives the variant that Node's value names, in the real Lean compiler", { timeout: 900000 }, async () => {
    const all = await cases()
    expect(new Set(all.map((c) => c.name)).size).toBe(20)
    // Each function tells its two tags apart.
    for (const name of new Set(all.map((c) => c.name))) expect(new Set(all.filter((c) => c.name === name).map((c) => c.value)).size, name).toBeGreaterThan(1)
    const guards = all.map((c) => (TRUE_OF[c.name]?.(c.args[0], c.args[1]) === false
      ? endGuard(`(${c.name} (ε := Empty) ${c.args.map(scalarTerm).join(" ")})`, ENDS.modelFails("unsupported"))
      : `#guard (match ${run(c.name, c.args)} with | some (.ok v) => v == ${scalarTerm(c.value)} | _ => false) -- ${c.name}`))
    // A claimed text that is neither tag: a failure of the model.
    guards.push(endGuard(`(castUnion (ε := Empty) ${scalarTerm("Q")})`, ENDS.modelFails("unsupported")))
    guards.push(`#guard constantB == ${scalarTerm("b1")}`, "#guard (match trueUnion with | .B _ => true | _ => false)")
    const outcome = await lean(linesOf(guards).join("\n") + "\n", { name: "TagOfAUnionOfLiterals" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
    // Control: the value of the other tag is rejected.
    const wrong = await lean(linesOf([`#guard (match ${run("declared", ["B"])} with | some (.ok v) => v == ${scalarTerm("a1")} | _ => false)`]).join("\n") + "\n", { name: "TagOfAUnionOfLiteralsControl" })
    expect(wrong.output).toContain("did not evaluate to `true`")
  })

  it("in a module constant is refused where the text is no tag; without the reference run Lean rejects the same constants", { timeout: 900000 }, async () => {
    const refused = refusals(moduleAt(REL))
    expect(Object.keys(refused).sort()).toEqual([...FALSE].sort())
    for (const name of FALSE) expect(refused[name], name).toMatch(/^TSL-E502: .* leaves the verified model/)
    reference.enabled = false
    try {
      expect(refusals(moduleAt(REL))).toEqual({})
      const lines = linesOf([])
      const outcome = await lean(lines.join("\n") + "\n", { name: "TagOfAUnionOfLiteralsUnjudged" })
      const rejected = new Set([...outcome.output.matchAll(/^[^\n]*?:(\d+):\d+: error/gm)].map((m) => lines.slice(0, Number(m[1])).findLast((l) => l.startsWith("def "))?.split(" ")[1]))
      expect([...rejected].sort()).toEqual([...FALSE].sort())
    } finally {
      reference.enabled = true
    }
  })

  it("is refused where a field would be filled with `none`, where a text's failure has no place, and where only a cast claims the tag or another constant", () => {
    expect(refusals(moduleAt(`${DIR}/refused.ts`))).toEqual({
      gains: expect.stringMatching(/^TSL-E512: declared at body\[0\]\.init: RecordOkV-\S+ → R has no conversion$/),
      listed: expect.stringMatching(/^TSL-E512: declared at body\[0\]\.init: Record_tagV-\S+\[\] → U\[\] has no conversion$/),
      inside: expect.stringMatching(/^TSL-E512: declared at body\[0\]\.init: RecordU-\S+ → RecordU-\S+ has no conversion$/),
      absent: expect.stringMatching(/^TSL-E512: self at body\[0\]\.init\.arg: RecordOkV-\S+ → OK has no conversion$/),
      second: expect.stringMatching(/^TSL-E512: self at body\[0\]\.init\.arg: Record_tagM\S*-\S+ → M has no conversion$/),
      another: expect.stringMatching(/^TSL-E512: self at body\[0\]\.init\.arg: Record_tagV-\S+ → U has no conversion$/),
    })
  })
})
