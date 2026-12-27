import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import type { DrtReport } from "../packages/drt/src/run.ts"

/* T-P6-411: how much of the corpus was never compared with Node is held to one committed file, in both directions. */

type Counts = Readonly<Record<string, number>>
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
const DOC = { exportedFunctionsNotCompared: 31, format: "tsl-drt-ceilings/1", modulesWithNothingCompared: 8, mutantsNotCompared: 171, mutantsOutsideOnly: 5, mutantsUnreachable: 2 }

describe("the ceilings of what was never compared with Node", () => {
  it("each count must be its ceiling: one more and one fewer both fail and say what to do", () => {
    const root = tree(JSON.stringify(DOC))
    expect(checkCeilings(root, { exportedFunctionsNotCompared: 31, modulesWithNothingCompared: 8 })).toMatchObject({ ok: true, lines: [expect.any(String), expect.any(String)] })
    expect(checkCeilings(root, { mutantsNotCompared: 172 })).toEqual({ ok: false, lines: [`172 mutants not compared, more than the 171 of ${CEILINGS}: something that was compared with Node, or caught, no longer is`] })
    expect(checkCeilings(root, { mutantsNotCompared: 170 })).toEqual({ ok: false, lines: [`170 mutants not compared, fewer than the 171 of ${CEILINGS}: write mutantsNotCompared: 170 there in the same commit`] })
    // one wrong count fails, whatever the others are
    expect(checkCeilings(root, { exportedFunctionsNotCompared: 30, modulesWithNothingCompared: 8 }).ok).toBe(false)
  })

  it.each([
    ["no file", null, "cannot be read"],
    ["no JSON", "{", "cannot be read"],
    ["a list", "[]", "is no object"],
    ["another format", JSON.stringify({ ...DOC, format: "x" }), 'has the format "x"'],
    ["a count left out", JSON.stringify({ ...DOC, mutantsNotCompared: undefined }), "gives no natural number for mutantsNotCompared"],
    ["a negative count", JSON.stringify({ ...DOC, mutantsNotCompared: -1 }), "gives no natural number for mutantsNotCompared"],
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
