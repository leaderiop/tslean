import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { afterAll, afterEach, describe, expect, it, vi } from "vitest"
import { DEFAULT_OUT, REGENERATE, checkFresh, corpusFiles, digest, main } from "../scripts/drt-mutation.mjs"
import { PROGRAM_SOURCES } from "../packages/cli/test/support/drt-post-state-program.ts"

/* T-RUN-07: the staleness gate of the committed DRT mutation report.
 *
 * `node scripts/drt-mutation.mjs --check-fresh` recomputes the report's `corpus` digest (`digest(corpusFiles(root))`,
 * exactly what a full run writes) and compares it with the committed report's: equal is exit 0, different is exit 1
 * naming both hashes and the regeneration command, a missing or malformed report is exit 2. It runs no mutant, builds
 * nothing and starts no DRT run. Check-step 86 runs it on every `pnpm check`.
 *
 * Importing the script translates the synthetic backward program in this process (`programLean()`), so the file is
 * classified in `SPAWNING_TESTS`. Every case except the first works on a scratch repository-shaped root under
 * os.tmpdir(); nothing is written inside the repository. */

const REPO = resolve(import.meta.dirname, "..")
const scratch: string[] = []
afterEach(() => vi.restoreAllMocks())
afterAll(() => {
  for (const dir of scratch.splice(0)) rmSync(dir, { recursive: true, force: true })
})

/** A repository-shaped root: two corpus files and the synthetic program's sources, with a report whose `corpus` is the
 * digest of that tree (a fresh report) unless `report` says otherwise (`null`: no report). */
function makeRoot(report: string | null | "fresh" = "fresh"): string {
  const root = mkdtempSync(join(tmpdir(), "tsl-drt-mutation-fresh-"))
  scratch.push(root)
  mkdirSync(join(root, "lean/TsLeanCorpus/Apps"), { recursive: true })
  writeFileSync(join(root, "lean/TsLeanCorpus/Apps/A.lean"), "-- generated from apps/a.ts\ndef a : Nat := 1\n")
  writeFileSync(join(root, "lean/TsLeanCorpus/Apps/B.lean"), "-- generated from apps/b.ts\ndef b : Nat := 2\n")
  for (const rel of PROGRAM_SOURCES) {
    mkdirSync(dirname(join(root, rel)), { recursive: true })
    cpSync(join(REPO, rel), join(root, rel))
  }
  const text = report === "fresh" ? `${JSON.stringify({ format: "tsl-drt-mutation/0", corpus: digest(corpusFiles(root)) }, null, 2)}\n` : report
  if (text !== null) {
    mkdirSync(dirname(join(root, DEFAULT_OUT)), { recursive: true })
    writeFileSync(join(root, DEFAULT_OUT), text)
  }
  return root
}

/** Flip one byte of `rel` under `root` (the last character before the final newline). */
function flipOneByte(root: string, rel: string): void {
  const file = join(root, rel)
  const text = readFileSync(file, "utf8")
  const i = text.trimEnd().length - 1
  writeFileSync(file, `${text.slice(0, i)}${text[i] === "x" ? "y" : "x"}${text.slice(i + 1)}`)
}

const committedCorpus = (root: string): string => (JSON.parse(readFileSync(join(root, DEFAULT_OUT), "utf8")) as { corpus: string }).corpus

describe("drt-mutation --check-fresh (T-RUN-07)", () => {
  it("the committed report of this repository is fresh: its corpus is the digest of every corpus file (exit 0)", () => {
    const r = checkFresh(REPO)
    expect(r.message).toContain(committedCorpus(REPO))
    expect(r.code).toBe(0)
    expect(committedCorpus(REPO)).toBe(digest(corpusFiles(REPO)))
  })

  it("equal hash passes on a scratch root", () => {
    const root = makeRoot()
    expect(checkFresh(root).code).toBe(0)
  })

  it("a one-byte change to a generated corpus file fails, naming both hashes and the regeneration command", () => {
    const root = makeRoot()
    const before = committedCorpus(root)
    flipOneByte(root, "lean/TsLeanCorpus/Apps/B.lean")
    const now = digest(corpusFiles(root))
    expect(now).not.toBe(before)
    const r = checkFresh(root)
    expect(r.code).toBe(1)
    expect(r.message).toContain(before)
    expect(r.message).toContain(now)
    expect(r.message).toContain(REGENERATE)
    expect(r.message).toContain(DEFAULT_OUT)
  })

  it("a one-byte change to a source file of the synthetic backward program fails (the digest covers it too)", () => {
    const root = makeRoot()
    const before = committedCorpus(root)
    flipOneByte(root, PROGRAM_SOURCES[0]!)
    const r = checkFresh(root)
    expect(r.code).toBe(1)
    expect(r.message).toContain(before)
    expect(r.message).toContain(digest(corpusFiles(root)))
  })

  it("a missing report is exit 2, never fresh", () => {
    const root = makeRoot(null)
    const r = checkFresh(root)
    expect(r.code).toBe(2)
    expect(r.message).toMatch(/missing/)
  })

  it("a malformed report (not JSON, or no 16-hex corpus field) is exit 2", () => {
    expect(checkFresh(makeRoot("{ not json\n")).code).toBe(2)
    expect(checkFresh(makeRoot(`${JSON.stringify({ format: "tsl-drt-mutation/0" })}\n`)).code).toBe(2)
    expect(checkFresh(makeRoot(`${JSON.stringify({ corpus: "XYZ" })}\n`)).code).toBe(2)
    expect(checkFresh(makeRoot("[]\n")).code).toBe(2)
  })

  it("a hex corpus of the wrong length (15, 17 or 6 digits) is malformed, exit 2, not stale (review F2)", () => {
    for (const corpus of ["0123456789abcde", "0123456789abcdef0", "abc123"]) {
      const r = checkFresh(makeRoot(`${JSON.stringify({ corpus })}\n`))
      expect(r.code, corpus).toBe(2)
      expect(r.message, corpus).toMatch(/16-hex-digit/)
    }
  })

  it("the digest is the one of the program passed in, not of the default program (review F3)", async () => {
    const custom = { PROGRAM_SOURCES: [PROGRAM_SOURCES[0]!], programLean: () => [{ file: "Custom/Program.lean", text: "def custom : Nat := 7\n" }] }
    const root = makeRoot()
    const defaultDigest = committedCorpus(root)
    const customDigest = digest(corpusFiles(root, custom))
    expect(customDigest).not.toBe(defaultDigest)
    expect(checkFresh(root).code).toBe(0)
    const r = checkFresh(root, DEFAULT_OUT, custom)
    expect(r.code).toBe(1)
    expect(r.message).toContain(customDigest)
    writeFileSync(join(root, DEFAULT_OUT), `${JSON.stringify({ corpus: customDigest })}\n`)
    expect(checkFresh(root, DEFAULT_OUT, custom).code).toBe(0)
    expect(checkFresh(root).code).toBe(1)
    // main threads `deps.program` through to the gate.
    vi.spyOn(console, "log").mockImplementation(() => {})
    vi.spyOn(console, "error").mockImplementation(() => {})
    const forbidden = (): never => {
      throw new Error("--check-fresh must not build or run a mutant")
    }
    expect(await main(["--check-fresh", "--root", root], { build: forbidden, drt: forbidden, program: custom })).toBe(0)
    expect(await main(["--check-fresh", "--root", root], { build: forbidden, drt: forbidden })).toBe(1)
  })

  it("--out names the report, relative to the root", () => {
    const root = makeRoot(null)
    mkdirSync(join(root, "other"), { recursive: true })
    writeFileSync(join(root, "other/m.json"), `${JSON.stringify({ corpus: digest(corpusFiles(root)) })}\n`)
    expect(checkFresh(root, "other/m.json").code).toBe(0)
    expect(checkFresh(root).code).toBe(2)
  })

  it("main --check-fresh returns the exit code, prints the message, and builds and runs nothing", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {})
    const error = vi.spyOn(console, "error").mockImplementation(() => {})
    const forbidden = (): never => {
      throw new Error("--check-fresh must not build or run a mutant")
    }
    const deps = { build: forbidden, drt: forbidden }
    const fresh = makeRoot()
    expect(await main(["--check-fresh", "--root", fresh], deps)).toBe(0)
    const stale = makeRoot()
    const before = committedCorpus(stale)
    flipOneByte(stale, "lean/TsLeanCorpus/Apps/A.lean")
    expect(await main(["--check-fresh", "--root", stale], deps)).toBe(1)
    expect(error.mock.calls.flat().join("\n")).toContain(before)
    expect(error.mock.calls.flat().join("\n")).toContain(digest(corpusFiles(stale)))
    expect(await main(["--check-fresh", "--root", makeRoot(null)], deps)).toBe(2)
    expect(log.mock.calls.flat().join("\n")).toMatch(/fresh/)
  })

  it("main --check-fresh --out <file> checks that file, not the default report (review F1)", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {})
    const error = vi.spyOn(console, "error").mockImplementation(() => {})
    const forbidden = (): never => {
      throw new Error("--check-fresh must not build or run a mutant")
    }
    const deps = { build: forbidden, drt: forbidden }
    // The default report is missing: only `other/m.json` can make the run fresh.
    const root = makeRoot(null)
    mkdirSync(join(root, "other"), { recursive: true })
    const current = digest(corpusFiles(root))
    writeFileSync(join(root, "other/m.json"), `${JSON.stringify({ corpus: current })}\n`)
    expect(await main(["--check-fresh", "--root", root, "--out", "other/m.json"], deps)).toBe(0)
    expect(log.mock.calls.flat().join("\n")).toContain("other/m.json")
    // A stale `other/m.json` while the default report is fresh: still exit 1, naming other/m.json.
    const fresh = `${JSON.stringify({ corpus: current })}\n`
    mkdirSync(dirname(join(root, DEFAULT_OUT)), { recursive: true })
    writeFileSync(join(root, DEFAULT_OUT), fresh)
    writeFileSync(join(root, "other/m.json"), `${JSON.stringify({ corpus: "0123456789abcdef" })}\n`)
    expect(await main(["--check-fresh", "--root", root], deps)).toBe(0)
    error.mockClear()
    expect(await main(["--check-fresh", "--root", root, "--out", "other/m.json"], deps)).toBe(1)
    const text = error.mock.calls.flat().join("\n")
    expect(text).toContain("other/m.json")
    expect(text).toContain("0123456789abcdef")
    expect(text).toContain(current)
  })

  it("check-step 86 runs --check-fresh on this repository and passes on the committed report", async () => {
    const step = (await import("../scripts/check-steps/86-drt-mutation-fresh.mjs")) as { title: string; run: () => Promise<number> }
    expect(step.title).toMatch(/mutation\.json/)
    vi.spyOn(console, "log").mockImplementation(() => {})
    expect(await step.run()).toBe(0)
  })

  it("check-step 86 fails on a stale report and on a missing one (it passes the exit code through)", async () => {
    const step = (await import("../scripts/check-steps/86-drt-mutation-fresh.mjs")) as { run: (o?: { root?: string }) => Promise<number> }
    vi.spyOn(console, "log").mockImplementation(() => {})
    vi.spyOn(console, "error").mockImplementation(() => {})
    const stale = makeRoot()
    flipOneByte(stale, "lean/TsLeanCorpus/Apps/A.lean")
    expect(await step.run({ root: stale })).toBe(1)
    expect(await step.run({ root: makeRoot(null) })).toBe(2)
  })
})
