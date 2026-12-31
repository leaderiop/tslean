import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import type { DrtReport } from "../packages/drt/src/report.ts"

/* T-P6-411: how much of the corpus was never compared with Node is held to one committed file, in both directions. */

type Counts = Readonly<Record<string, number | readonly string[]>>
const ceilings = (await import(new URL("../scripts/lib/drt-ceilings.mjs", import.meta.url).href)) as {
  CEILINGS: string
  checkCeilings: (root: string, counts: Counts) => { ok: boolean; lines: string[] }
  countsOfDrt: (report: DrtReport) => Counts
  countsOfMutation: (report: { totals: { uncompared: number; outsideOnly: number; unreachable: number } }) => Counts
}
const { CEILINGS, checkCeilings, countsOfDrt, countsOfMutation } = ceilings
const REPO = resolve(import.meta.dirname, "..")
const read = (file: string) => JSON.parse(readFileSync(join(REPO, file), "utf8"))

const dirs: string[] = []
afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
})
/** A tree with this ceilings file (null: none). */
function tree(text: string | null): string {
  const root = mkdtempSync(join(tmpdir(), "tsl-ceilings-"))
  dirs.push(root)
  mkdirSync(dirname(join(root, CEILINGS)), { recursive: true })
  if (text !== null) writeFileSync(join(root, CEILINGS), text)
  return root
}
const F = "v:a.ts#f"
const G = "v:b.ts#g"
const DOC = { exportedFunctionsNotCompared: [F, G], format: "tsl-drt-ceilings/1", modulesWithNothingCompared: ["b.ts"], mutantsNotCompared: 171, mutantsOutsideOnly: 5, mutantsUnreachable: 2 }

describe("the ceilings of what was never compared with Node", () => {
  it("each count must be its ceiling: one more and one fewer both fail and say what to do", () => {
    const root = tree(JSON.stringify(DOC))
    expect(checkCeilings(root, { exportedFunctionsNotCompared: [F, G], modulesWithNothingCompared: ["b.ts"] })).toMatchObject({ ok: true, lines: [expect.any(String), expect.any(String)] })
    expect(checkCeilings(root, { mutantsNotCompared: 172 })).toEqual({ ok: false, lines: [`172 mutants not compared, more than the 171 of ${CEILINGS}: something that was compared with Node, or caught, no longer is`] })
    expect(checkCeilings(root, { mutantsNotCompared: 170 })).toEqual({ ok: false, lines: [`170 mutants not compared, fewer than the 171 of ${CEILINGS}: write mutantsNotCompared: 170 there in the same commit`] })
    // one wrong count fails, whatever the others are
    expect(checkCeilings(root, { mutantsNotCompared: 170, modulesWithNothingCompared: ["b.ts"] }).ok).toBe(false)
  })

  it.each([
    ["one lost", [F, G, "v:c.ts#h"], ["3 exported functions not compared", "not named there (compared before, or new): v:c.ts#h"], "but compared now"],
    ["one won", [G], ["1 exported functions not compared", `take them out of exportedFunctionsNotCompared in the same commit: ${F}`], "not named there"],
    ["one won and one lost, the same number", [G, "v:c.ts#h"], ["not named there (compared before, or new): v:c.ts#h", `in the same commit: ${F}`], "says"],
  ])("the functions are held by name: %s fails and is named", (_, now, words, absent) => {
    const r = checkCeilings(tree(JSON.stringify(DOC)), { exportedFunctionsNotCompared: now, modulesWithNothingCompared: ["b.ts"] })
    expect(r.ok).toBe(false)
    for (const word of words) expect(r.lines[0]).toContain(word)
    expect(r.lines[0]).not.toContain(absent)
  })

  it("the names of a report: refused or without an answered case, exported, sorted", () => {
    const row = (key: string, ok: number) => ({ key, ok, throw: 0, divergences: 0 })
    const report = { functions: [row("v:c.ts#z", 0), row("v:a.ts#f", 1)], notRun: [{ key: "v:b.ts#g", exported: true, reason: "" }, { key: "v:a.ts#k", exported: false, reason: "" }] }
    expect(countsOfDrt(report as unknown as DrtReport)).toEqual({ exportedFunctionsNotCompared: ["v:b.ts#g", "v:c.ts#z"], modulesWithNothingCompared: ["b.ts", "c.ts"] })
  })

  it.each([
    ["no file", null, "cannot be read"],
    ["no JSON", "{", "cannot be read"],
    ["a list", "[]", "is no object"],
    ["another format", JSON.stringify({ ...DOC, format: "x" }), 'has the format "x"'],
    ["a count left out", JSON.stringify({ ...DOC, mutantsNotCompared: undefined }), "gives no natural number for mutantsNotCompared"],
    ["a negative count", JSON.stringify({ ...DOC, mutantsNotCompared: -1 }), "gives no natural number for mutantsNotCompared"],
    ["a number for names", JSON.stringify({ ...DOC, exportedFunctionsNotCompared: 2 }), "gives no sorted list of names, each once, for exportedFunctionsNotCompared"],
    ["names out of order", JSON.stringify({ ...DOC, exportedFunctionsNotCompared: [G, F] }), "gives no sorted list of names"],
    ["a name twice", JSON.stringify({ ...DOC, modulesWithNothingCompared: ["b.ts", "b.ts"] }), "for modulesWithNothingCompared"],
    ["an unknown field", JSON.stringify({ ...DOC, extra: 1 }), "has an unknown field extra"],
  ])("%s is not ok", (_, text, words) => {
    const r = checkCeilings(tree(text), { mutantsNotCompared: 171 })
    expect(r.ok).toBe(false)
    expect(r.lines.join("\n")).toContain(words)
  })

  it("a mutant that is no longer caught has a ceiling to rise over, however it is missed", () => {
    expect(countsOfMutation({ totals: { uncompared: 1, outsideOnly: 2, unreachable: 3 } })).toEqual({ mutantsNotCompared: 1, mutantsOutsideOnly: 2, mutantsUnreachable: 3 })
  })

  it("the committed reports have the numbers of the committed file", () => {
    const counts = { ...countsOfDrt(read(".reports/tsl/drt/pr.json") as DrtReport), ...countsOfMutation(read(".reports/tsl/drt/mutation.json")) }
    expect(checkCeilings(REPO, counts)).toMatchObject({ ok: true })
    expect(Object.keys(counts).sort()).toEqual(Object.keys(DOC).filter((key) => key !== "format"))
  })
})
