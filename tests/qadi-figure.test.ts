// T-P6-584: a live document says how much of qadi ts-lean takes with the sentence made from qadi-e2e.json, and with no typed number.
import { spawnSync } from "node:child_process"
import { existsSync, readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"
import { CLOSE, FIGURE_DOCUMENTS, FIGURE_FILE, OPEN, figureText, staleDocuments, typedFigures, withFigure } from "../scripts/lib/qadi-figure.mjs"

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..")
const read = (file: string): string => readFileSync(join(REPO, file), "utf8")
const committed = JSON.parse(read(FIGURE_FILE))

/** What a reader takes for the present state. Reports, evidence, task files, research and change records are dated: they stay as they were. */
const LIVE = ["README.md", ".github", "docs", ":(glob)packages/*/README.md", "fixtures/README.md", "spec", ":(glob).plan/*.md", ":!spec/changes", ":!spec/CHANGES.md", ":!spec/README.md"]

/** The numbers of the past that a live document names, as such. An entry goes with its number. */
const DATED: Record<string, { figures: string[]; why: string }> = {
  ".plan/KPI-GATES.md": { figures: ["226/554", "40.8 %", "40.8 %"], why: "the baseline of M0 and the target taken from it" },
  ".plan/README.md": { figures: ["40.8 %", "226/554"], why: "the baseline of M0" },
  "docs/tslean-showcase.html": { figures: ["40.8%", "23.9%"], why: "the page of 29 Sep 2026, which says so and names the README for today" },
  "spec/decisions/001-grow-by-constructs-not-idioms.md": { figures: ["226 of 554"], why: "the context of an accepted decision" },
}

const liveFiles = (): string[] => {
  const listed = spawnSync("git", ["ls-files", "-z", "--", ...LIVE], { cwd: REPO, encoding: "utf8" })
  if (listed.status !== 0) throw new Error(listed.stderr)
  return listed.stdout.split("\0").filter((file) => /\.(?:md|html)$/.test(file) && existsSync(join(REPO, file)))
}

const census = (over: object = {}) => ({
  qadi: { project: "packages/core/tsconfig.src.json", sha: "0123456789abcdef" },
  summary: { declarations: 1000, extracted: 120, typeOnly: 300, reexport: 60, refused: 520, values: { translated: 110, leanChecked: 105 }, types: { leanChecked: 90 }, proven: 0, ...over },
})

describe("the published number of qadi", () => {
  it("names the commit, the project and each thing it counts, at most 80 columns wide", () => {
    const text = figureText(census())
    expect(text.replaceAll("\n", " ")).toBe(
      "qadi at commit `01234567`, its core opened as one project (`packages/core/tsconfig.src.json`): of 1000 declarations, 120 functions and values are extracted, 110 of them translated to Lean and 105 accepted by Lean, and nothing is proven about them, because no proof was written. 520 declarations are refused. The others are 300 types, 90 of them accepted by Lean, and 60 re-exports.",
    )
    expect(Math.max(...text.split("\n").map((line) => line.length))).toBeLessThanOrEqual(80)
    expect(figureText(census({ proven: 7 })).replaceAll("\n", " ")).toContain("and 7 theorems about them are proven.")
  })

  it("the parts of the committed file add up, and it is of the pinned commit", () => {
    const { declarations, extracted, typeOnly, reexport, refused } = committed.summary
    expect(extracted + typeOnly + reexport + refused).toBe(declarations)
    const { sha, tree } = JSON.parse(read("scripts/qadi-pin.json"))
    expect(committed.qadi).toMatchObject({ sha, tree })
  })

  it("each document has the sentence of the committed file", () => {
    expect(staleDocuments(REPO, committed)).toEqual([])
    const moved = { ...committed, summary: { ...committed.summary, extracted: committed.summary.extracted + 1 } }
    expect(staleDocuments(REPO, moved).map(({ name }) => name)).toEqual([...FIGURE_DOCUMENTS])
  })

  it("replaces what is between the marks and nothing else, and refuses a document without them or with two", () => {
    expect(withFigure(`a\n${OPEN}\nold\n${CLOSE}\nb`, "new", "x.md")).toBe(`a\n${OPEN}\nnew\n${CLOSE}\nb`)
    for (const bad of ["a", `${OPEN}\nold`, `old\n${CLOSE}`, `${OPEN}${CLOSE}${OPEN}${CLOSE}`, `${OPEN}${CLOSE}${CLOSE}`, `${CLOSE}${OPEN}`]) {
      expect(() => withFigure(bad, "new", "x.md"), bad).toThrow("x.md must have the marks of the number of qadi once")
    }
  })
})

describe("a number of qadi that somebody typed", () => {
  it("is found in each way to write it, and with its line", () => {
    for (const figure of ["112 of 986", "112/986", "112 / 986", "112 out of 986", "112 of the 986", "112 of its 986", "11.4 %", "11.56%"]) {
      expect(typedFigures(`one\nts-lean takes ${figure} of qadi today`), figure).toEqual([{ line: 2, figure }])
    }
    expect(typedFigures("TSL-C1: 112/986")).toHaveLength(1)
    expect(typedFigures("Real-code extraction 112/986")).toHaveLength(1)
  })

  it("is not a target, an id, a date, another subject or what the command wrote", () => {
    for (const line of ["qadi: at least 60 %", "qadi, INV-QD-018/019", "qadi, CCR-EL-086/087", "qadi on 2026/12/290", "qadi: 5 of 5", "zod: 18 of 303"]) expect(typedFigures(line), line).toEqual([])
    expect(typedFigures(`${OPEN}\nqadi: 112 of 986\n${CLOSE}\nqadi: 113 of 986`)).toEqual([{ line: 4, figure: "113 of 986" }])
  })

  it("is in no live document but for the dated ones", () => {
    const files = liveFiles()
    for (const file of [...FIGURE_DOCUMENTS, ...Object.keys(DATED), ".plan/OBJECTIVES.md", "docs/README.md"]) expect(files).toContain(file)
    const found = files.flatMap((file) => {
      const typed = typedFigures(read(file)).map(({ figure }) => figure)
      return typed.length === 0 ? [] : [[file, typed] as const]
    })
    // Red here? Take the number from qadi-e2e.json: put the two marks there, add the document to FIGURE_DOCUMENTS, run the command.
    expect(Object.fromEntries(found)).toEqual(Object.fromEntries(Object.entries(DATED).map(([file, { figures }]) => [file, figures])))
  })
})
