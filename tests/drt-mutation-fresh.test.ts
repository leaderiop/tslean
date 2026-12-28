import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { afterAll, afterEach, describe, expect, it, vi } from "vitest"
import { DEFAULT_SEED } from "../packages/cli/src/commands/drt.ts"
import { PR_CASES } from "../packages/cli/src/pipeline/drt-corpus.ts"
import { DEFAULT_OUT, REGENERATE, MUTANT_LEAN, checkFresh, corpusFiles, enumerateMutants, leanCorpus, main, scopeOf, summaryOf, totalsOf } from "../scripts/drt-mutation.mjs"
import { mutantKeys } from "../scripts/lib/drt-mutation-key.mjs"
import * as program from "../packages/cli/test/support/drt-post-state-program.ts"
import { PROGRAM_SOURCES } from "../packages/cli/test/support/drt-post-state-program.ts"

/* T-RUN-07, T-TRK-45: the gate of the committed DRT mutation report.
 *
 * `node scripts/drt-mutation.mjs --check-fresh` accepts the report of one complete, passing run with the default profile,
 * seed and case count over the current corpus and mutant list (D-22 M5), and nothing else: a stale, partial, non-default
 * or failed report is exit 1, naming each failing field and the regeneration command; a missing or malformed one is exit
 * 2. It runs no mutant, builds nothing and starts no DRT run. Check-step 86 runs it on every `pnpm check`. A run that is
 * not the default one is refused while `--out` is the committed report.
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

type Entry = { id: string; key: { mutation: string; program: string; shared: string }; status: string; equivalence?: string | null; profile?: string }
type Report = { profile: string; seed: number; casesPerFunction: number; format: string; claim: string; olderThanShared: object; inputs: Record<"program" | "shared", Record<string, object>>; selection: string[]; totals: Record<string, number | null>; mutants: Entry[] }
type Program = Parameters<typeof corpusFiles>[1]

const TOTALS = { killedNightly: 0, survived: 0, equivalent: 0, uncompared: 0, outsideOnly: 0, unreachable: 0, stillborn: 0, errors: 0, wrongEquivalenceClaims: 0, staleEquivalenceClaims: 0, killRate: 100 }

/** What a complete, passing, default run over `root` writes, as far as the gate reads it: every mutant killed, each with
 * its key. The totals are written out here, not computed by the script. */
function completeReport(root: string, prog?: Program): Report {
  const files = corpusFiles(root, prog)
  const corpus = leanCorpus(files)
  const keys = mutantKeys({ repo: REPO, root, corpus, scope: scopeOf(corpus), prog: prog ?? program, mutantLean: MUTANT_LEAN, settings: { profile: "pr", seed: DEFAULT_SEED, cases: PR_CASES } })
  const mutants = enumerateMutants(root, files, prog).all.map((m) => ({ id: m.id, status: "killed", equivalence: null, key: keys.keyOf(m, { escalated: false, node: process.version }) }))
  return {
    format: "tsl-drt-mutation/1", claim: "", olderThanShared: { results: 0, changed: [], mutants: [] }, profile: "pr", seed: DEFAULT_SEED, casesPerFunction: PR_CASES, selection: [],
    inputs: keys.inputs as Report["inputs"], totals: { mutants: mutants.length, killed: mutants.length, ...TOTALS }, mutants,
  }
}

const json = (report: unknown): string => `${JSON.stringify(report, null, 2)}\n`

/** A repository-shaped root: two corpus files with mutants and the synthetic program's sources, with the complete report of that tree
 * (a fresh report) unless `report` says otherwise (`null`: no report). */
function makeRoot(report: string | null | "fresh" = "fresh"): string {
  const root = mkdtempSync(join(tmpdir(), "tsl-drt-mutation-fresh-"))
  scratch.push(root)
  mkdirSync(join(root, "lean/TsLeanCorpus/Apps"), { recursive: true })
  for (const m of ["a", "b"]) writeFileSync(join(root, `lean/TsLeanCorpus/Apps/${m.toUpperCase()}.lean`), `import TsLean\n-- generated from apps/${m}.ts\ndef ${m} (x : TsLean.JsNum) := do\n  let r ← TsLean.JsNum.lt x (TsLean.JsNum.int 5)\n-- end\n`)
  for (const rel of PROGRAM_SOURCES) {
    mkdirSync(dirname(join(root, rel)), { recursive: true })
    cpSync(join(REPO, rel), join(root, rel))
  }
  const text = report === "fresh" ? json(completeReport(root)) : report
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

const editOf = (root: string, rel: string, edit: (r: Report) => void): void => {
  const report = JSON.parse(readFileSync(join(root, rel), "utf8")) as Report
  edit(report)
  writeFileSync(join(root, rel), json(report))
}

/** Check-step 86 on this repository: its exit code and what it said. The check reads every module of the corpus, so the rows about
 * it share one run (T-P6-532). */
let ofRepository: Promise<{ code: number; said: string }> | undefined
const step86 = () => (ofRepository ??= (async () => {
  const step = (await import("../scripts/check-steps/86-drt-mutation-fresh.mjs")) as { run: () => Promise<number> }
  const said: string[] = []
  for (const name of ["log", "error"] as const) vi.spyOn(console, name).mockImplementation((text: string) => { said.push(text) })
  const code = await step.run()
  return { code, said: said.join("\n") }
})())

describe("drt-mutation --check-fresh (T-RUN-07)", () => {
  it("the committed report of this repository holds for the current mutants and modules", async () => {
    expect((await step86()).said).toMatch(/^drt-mutation: --check-fresh: \.reports\/tsl\/drt\/mutation\.json (is fresh|holds for the current modules)/)
  })

  it("the current keys pass on a scratch root", () => {
    const root = makeRoot()
    expect(checkFresh(root).code).toBe(0)
  })

  it("a one-byte change to a generated corpus file fails, naming the file, its mutants alone and the regeneration command", () => {
    const root = makeRoot()
    flipOneByte(root, "lean/TsLeanCorpus/Apps/B.lean")
    const r = checkFresh(root)
    expect(r.code).toBe(1)
    const own = completeReport(root).mutants.filter((m) => m.id.startsWith("apps/b.ts#"))
    expect(own.length).toBeGreaterThan(0)
    expect(r.message).toMatch(/results are STALE, their modules changed: apps\/b\.ts#/)
    expect(r.message).toContain("changed since: lean/TsLeanCorpus/Apps/B.lean\n")
    expect(r.message).not.toContain("apps/a.ts#")
    expect(r.message).toContain(REGENERATE)
    expect(r.message).toContain(DEFAULT_OUT)
  })

  it("a one-byte change to a source file of the synthetic backward program fails (its mutants depend on it)", () => {
    const root = makeRoot()
    flipOneByte(root, PROGRAM_SOURCES[0]!)
    const r = checkFresh(root)
    expect(r.code).toBe(1)
    expect(r.message).toContain(`changed since: ${PROGRAM_SOURCES[0]!}\n`)
    expect(r.message).toMatch(/their modules changed: post-/)
  })

  it("a missing report is exit 2, never fresh", () => {
    const root = makeRoot(null)
    const r = checkFresh(root)
    expect(r.code).toBe(2)
    expect(r.message).toMatch(/missing/)
  })

  it("a malformed report (not JSON, or no object) is exit 2", () => {
    for (const text of ["{ not json\n", "[]\n", "null\n", "{}\n"]) expect(checkFresh(makeRoot(text)).code, text).toBe(2)
  })

  it("a report of the old format, whose one corpus digest stood for every key, is malformed, exit 2, not fresh (D-35 K6)", () => {
    const root = makeRoot()
    editOf(root, DEFAULT_OUT, (r) => {
      Object.assign(r, { format: "tsl-drt-mutation/0", corpus: "0123456789abcdef" })
    })
    const r = checkFresh(root)
    expect(r.code).toBe(2)
    expect(r.message).toContain("is not a report of the format tsl-drt-mutation/1")
    expect(r.message).toContain(REGENERATE)
  })

  it("the keys are those of the program passed in, not of the default program (review F3)", async () => {
    const custom = { PROGRAM_SOURCES: [PROGRAM_SOURCES[0]!], programLean: () => [{ file: "Custom/Program.lean", text: "def custom : Nat := 7\n" }] }
    const root = makeRoot()
    expect(checkFresh(root).code).toBe(0)
    expect(checkFresh(root, DEFAULT_OUT, custom).code).toBe(1)
    // The mutant ids are the passed program's too: `custom` has no backward function, the default program has some.
    const postIds = (r: Report): string[] => r.mutants.map((m) => m.id).filter((id) => id.startsWith("post-"))
    expect(postIds(completeReport(root)).length).toBeGreaterThan(0)
    expect(postIds(completeReport(root, custom))).toEqual([])
    writeFileSync(join(root, DEFAULT_OUT), json(completeReport(root, custom)))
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
    writeFileSync(join(root, "other/m.json"), json(completeReport(root)))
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
    flipOneByte(stale, "lean/TsLeanCorpus/Apps/A.lean")
    expect(await main(["--check-fresh", "--root", stale], deps)).toBe(1)
    expect(error.mock.calls.flat().join("\n")).toContain("changed since: lean/TsLeanCorpus/Apps/A.lean\n")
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
    const fresh = json(completeReport(root))
    writeFileSync(join(root, "other/m.json"), fresh)
    expect(await main(["--check-fresh", "--root", root, "--out", "other/m.json"], deps)).toBe(0)
    expect(log.mock.calls.flat().join("\n")).toContain("other/m.json")
    // A stale `other/m.json` while the default report is fresh: still exit 1, naming other/m.json.
    mkdirSync(dirname(join(root, DEFAULT_OUT)), { recursive: true })
    writeFileSync(join(root, DEFAULT_OUT), fresh)
    writeFileSync(join(root, "other/m.json"), fresh)
    editOf(root, "other/m.json", (r) => { r.mutants[0]!.key.mutation = "0123456789abcdef" })
    expect(await main(["--check-fresh", "--root", root], deps)).toBe(0)
    error.mockClear()
    expect(await main(["--check-fresh", "--root", root, "--out", "other/m.json"], deps)).toBe(1)
    const text = error.mock.calls.flat().join("\n")
    expect(text).toContain("other/m.json")
    expect(text).toMatch(/1 of \d+ results are STALE, the edit or its reach changed/)
  })

  it("check-step 86 runs --check-fresh on this repository and passes on the committed report", async () => {
    const step = (await import("../scripts/check-steps/86-drt-mutation-fresh.mjs")) as { title: string }
    expect(step.title).toMatch(/mutation\.json/)
    expect(step.title).toMatch(/complete, passing, default run/)
    const { code, said } = await step86()
    expect(code, said).toBe(0)
  })

  it("check-step 86 fails on a stale report and on a missing one (it passes the exit code through)", async () => {
    const step = (await import("../scripts/check-steps/86-drt-mutation-fresh.mjs")) as { run: (o?: { root?: string }) => Promise<number> }
    vi.spyOn(console, "log").mockImplementation(() => {})
    vi.spyOn(console, "error").mockImplementation(() => {})
    const stale = makeRoot()
    flipOneByte(stale, "lean/TsLeanCorpus/Apps/A.lean")
    expect(await step.run({ root: stale })).toBe(1)
    const partial = makeRoot()
    writeFileSync(join(partial, DEFAULT_OUT), json({ ...completeReport(partial), selection: ["apps/a.ts"] }))
    expect(await step.run({ root: partial })).toBe(1)
    expect(await step.run({ root: makeRoot(null) })).toBe(2)
  })
})

describe("drt-mutation --check-fresh refuses a report that is not one complete, passing, default run (T-TRK-45, D-22 M5)", () => {
  /** The gate's answer on the complete report of a scratch root after `edit`; `claims`: the register of equivalences. */
  function check(edit: (report: Report) => void, claims: (report: Report) => Record<string, string> = () => ({})): { code: number; message: string } {
    const root = makeRoot(null)
    const report = completeReport(root)
    edit(report)
    mkdirSync(dirname(join(root, DEFAULT_OUT)), { recursive: true })
    writeFileSync(join(root, DEFAULT_OUT), json(report))
    return checkFresh(root, DEFAULT_OUT, undefined, { claims: claims(report) })
  }
  /** Exit 1 with exactly the problem lines matching `fields`, in order, and the regeneration command. */
  function refused(r: { code: number; message: string }, ...fields: RegExp[]): void {
    const problems = r.message.split("\n").filter((l) => l.startsWith("  - "))
    expect(problems).toEqual(fields.map((f) => expect.stringMatching(f)))
    expect(r.code).toBe(1)
    expect(r.message).toContain(REGENERATE)
  }

  it("the unedited complete report is accepted", () => {
    expect(check(() => {})).toMatchObject({ code: 0 })
  })

  it("a partial selection", () => {
    refused(check((r) => r.selection.push("apps/a.ts")), /selection is \["apps\/a\.ts"\], not \[\]/)
  })

  it("a missing id, although the totals agree with the entries", () => {
    let gone = ""
    const r = check((report) => {
      gone = report.mutants.pop()!.id
      report.totals.mutants = report.totals.killed = report.mutants.length
    })
    refused(r, /mutants lacks 1 current mutant/)
    expect(r.message).toContain(gone)
  })

  it("an extra id", () => {
    refused(check((r) => {
      r.mutants.push({ ...r.mutants[0]!, id: "apps/gone.ts#f:if-negate:0" })
      r.totals.mutants = r.totals.killed = r.mutants.length
    }), /mutants has 1 id\(s\) that --list does not print: apps\/gone\.ts#f:if-negate:0/)
  })

  it("a duplicate id", () => {
    refused(check((r) => {
      r.mutants.push({ ...r.mutants[0]! })
      r.totals.mutants = r.totals.killed = r.mutants.length
    }), /mutants repeats 1 id\(s\)/)
  })

  it("a duplicate that replaces another id (the count is right)", () => {
    refused(check((r) => { r.mutants[1] = { ...r.mutants[0]! } }), /mutants lacks 1 /, /mutants repeats 1 /)
  })

  it("the nightly profile, another case count, another seed", () => {
    refused(check((r) => { r.profile = "nightly" }), /profile is "nightly", not the default "pr"/)
    refused(check((r) => { r.casesPerFunction = 50 }), /casesPerFunction is 50, not the default 200/)
    refused(check((r) => { r.seed = 7 }), new RegExp(`seed is 7, not the default ${DEFAULT_SEED}`))
  })

  it("a survivor without a claim; a registered equivalent survivor is accepted", () => {
    refused(check((r) => {
      r.mutants[0]!.status = "survived"
      Object.assign(r.totals, totalsOf(r.mutants, 0))
      expect(r.totals.survived).toBe(1)
    }), /totals\.survived must be 0, not 1/)
    expect(check((r) => {
      Object.assign(r.mutants[0]!, { status: "survived", equivalence: "no input distinguishes it" })
      r.totals.killed = r.mutants.length - 1
      r.totals.equivalent = 1
      // over all mutants, an equivalent one too (T-P6-411)
      r.totals.killRate = Math.round((1 - 1 / r.mutants.length) * 10000) / 100
    }, (r) => ({ [r.mutants[0]!.id]: "no input distinguishes it" })).code).toBe(0)
  })

  it("an error", () => {
    refused(check((r) => {
      r.mutants[0] = { id: r.mutants[0]!.id, key: r.mutants[0]!.key, status: "error" }
      Object.assign(r.totals, totalsOf(r.mutants, 0))
      expect(r.totals.errors).toBe(1)
    }), /totals\.errors must be 0, not 1/)
  })

  it("a wrong and a stale equivalence claim", () => {
    refused(check((r) => {
      r.mutants[0]!.equivalence = "claimed, but killed"
      r.totals.wrongEquivalenceClaims = 1
    }, (r) => ({ [r.mutants[0]!.id]: "claimed, but killed" })), /totals\.wrongEquivalenceClaims must be 0, not 1/)
    refused(check((r) => { r.totals.staleEquivalenceClaims = 1 }, () => ({ "no such mutant": "a claim" })), /totals\.staleEquivalenceClaims must be 0, not 1/)
    refused(check((r) => { delete r.totals.staleEquivalenceClaims }), /totals\.staleEquivalenceClaims is undefined, but the register gives 0/, /totals\.staleEquivalenceClaims must be 0/)
  })

  it("totals that disagree with the entries: every total is recomputed, and a hidden survivor is named", () => {
    for (const field of ["mutants", ...Object.keys(TOTALS), "killed"].filter((f) => f !== "staleEquivalenceClaims")) {
      refused(check((r) => { r.totals[field] = 12345 }), new RegExp(`totals\\.${field} is 12345, but its mutants give`))
    }
    const hidden = check((r) => { r.mutants[0]!.status = "survived" })
    expect(hidden.code).toBe(1)
    expect(hidden.message).toContain("totals.survived is 0, but its mutants give 1")
    expect(hidden.message).toContain("totals.survived must be 0, not 1")
  })

  it("a report without one of its parts, or with an entry of no known status, is malformed: exit 2, naming the command", () => {
    const edits: ((r: Record<string, unknown> & { mutants: unknown[] }) => void)[] = [
      (r) => { delete r.selection },
      (r) => { delete r.totals },
      (r) => { r.totals = [] },
      (r) => { delete (r as Partial<typeof r>).mutants },
      (r) => { r.mutants[0] = null },
      (r) => { delete (r.mutants[0] as Partial<Entry>).id },
      (r) => { r.mutants[0] = { ...(r.mutants[0] as Entry), status: "skipped" } },
      (r) => { r.mutants[0] = { id: (r.mutants[0] as Entry).id, key: (r.mutants[0] as Entry).key, status: "survived" } },
      (r) => { r.mutants[0] = { id: (r.mutants[0] as Entry).id, key: (r.mutants[0] as Entry).key, status: "killed" } },
      (r) => { delete (r.mutants[0] as Partial<Entry>).key },
      (r) => { delete r.inputs },
    ]
    for (const edit of edits) {
      const r = check(edit as unknown as (r: Report) => void)
      expect(r.code, edit.toString()).toBe(2)
      expect(r.message).toContain(REGENERATE)
    }
  })

  it("totalsOf gives the committed report's totals, byte for byte: every status counted, in report order", () => {
    const committed = JSON.parse(readFileSync(join(REPO, DEFAULT_OUT), "utf8")) as Report
    expect(JSON.stringify(totalsOf(committed.mutants, 0))).toBe(JSON.stringify(committed.totals))
    const entries = ["killed", "killed", "killed", "survived", "survived", "uncompared", "outside-only", "unreachable", "stillborn", "error"]
      .map((status, i) => ({ id: `m${i}`, status, ...(i === 0 ? { profile: "nightly" } : {}), ...(i === 1 || i === 3 ? { equivalence: "claim" } : i < 5 ? { equivalence: null } : {}) }))
    expect(totalsOf(entries, 2)).toEqual({
      mutants: 10, killed: 3, killedNightly: 1, survived: 1, equivalent: 1, uncompared: 1, outsideOnly: 1, unreachable: 1, stillborn: 1, errors: 1,
      wrongEquivalenceClaims: 1, staleEquivalenceClaims: 2, killRate: 30,
    })
    // T-P6-411: the summary names every status, and together they are all mutants
    const line = summaryOf(totalsOf(entries, 2))
    expect(line).toBe("10 mutants: 3 killed (1 by the nightly profile), 1 survived, 1 not compared, 1 equivalent, 1 outside only, 1 unreachable, 1 stillborn, 1 errors; kill rate 30 % over all")
    expect([...line.matchAll(/(?<=[:,] )\d+/g)].reduce((sum, [n]) => sum + Number(n), 0)).toBe(10)
  })
})

describe("drt-mutation: a run that is not the default one may not write the committed report (T-TRK-45, D-22 M5)", () => {
  /** `main(argv)` on `root` with a build that fails: exit 2 either way, so `built` tells a refusal from a run that started. */
  async function run(root: string, ...argv: string[]): Promise<{ code: number; built: boolean; stderr: string; stdout: string }> {
    const log = vi.spyOn(console, "log").mockImplementation(() => {})
    const error = vi.spyOn(console, "error").mockImplementation(() => {})
    let built = false
    const deps = {
      build: async () => {
        built = true
        return { ok: false, log: "stub: no build" }
      },
      drt: (): never => {
        throw new Error("no DRT run")
      },
    }
    try {
      const code = await main(["--root", root, ...argv], deps)
      return { code, built, stderr: error.mock.calls.flat().join("\n"), stdout: log.mock.calls.flat().join("\n") }
    } finally {
      log.mockRestore()
      error.mockRestore()
    }
  }

  it.each([
    ["--only", ["--only", "no-such-id"]],
    ["--profile nightly", ["--profile", "nightly"]],
    ["--seed", ["--seed", "7"]],
    // Not the default run either: an explicit seed also replaces the synthetic program's own.
    ["--seed", ["--seed", String(DEFAULT_SEED)]],
    ["--cases 50", ["--cases", "50"]],
  ])("%s with the default --out is refused with exit 2 before any build; the report is untouched (%j)", async (option, argv) => {
    const root = makeRoot()
    const before = readFileSync(join(root, DEFAULT_OUT), "utf8")
    const r = await run(root, ...argv)
    expect(r).toMatchObject({ code: 2, built: false, stdout: "" })
    expect(r.stderr).toContain(option)
    expect(r.stderr).toContain("--out")
    expect(readFileSync(join(root, DEFAULT_OUT), "utf8")).toBe(before)
  })

  it("the default report is recognised however --out spells it: relative, absolute, through a symbolic link", async () => {
    const root = makeRoot()
    symlinkSync(join(root, ".reports"), join(root, "link"))
    for (const out of ["./.reports/tsl/../tsl/drt/mutation.json", join(root, DEFAULT_OUT), "link/tsl/drt/mutation.json"]) {
      const r = await run(root, "--only", "no-such-id", "--out", out)
      expect(r, out).toMatchObject({ code: 2, built: false })
      expect(r.stderr, out).toContain("not the default run")
    }
  })

  it("a scratch --out is accepted, and the partial report it writes is refused by --check-fresh", async () => {
    const root = makeRoot()
    const before = readFileSync(join(root, DEFAULT_OUT), "utf8")
    expect(await run(root, "--only", "no-such-id", "--out", "scratch/partial.json")).toMatchObject({ code: 0, stderr: "" })
    expect(readFileSync(join(root, DEFAULT_OUT), "utf8")).toBe(before)
    const r = checkFresh(root, "scratch/partial.json")
    expect(r.code).toBe(1)
    expect(r.message).toContain("selection")
  })

  it("--list writes no report, so it takes any option with the default --out", async () => {
    const root = makeRoot(null)
    const r = await run(root, "--list", "--only", "post-long", "--profile", "nightly", "--seed", "7", "--cases", "50")
    expect(r).toMatchObject({ code: 0, built: false, stderr: "" })
    expect(r.stdout).toContain("post-long:")
    expect(existsSync(join(root, DEFAULT_OUT))).toBe(false)
  })

  it("the default run, spelled out or not, is not refused (it reaches the build)", async () => {
    for (const argv of [[], ["--profile", "pr", "--cases", String(PR_CASES), "--jobs", "1"]]) {
      const root = makeRoot()
      for (const [rel, text] of [["lakefile.toml", ""], ["lean-toolchain", ""], ["lake-manifest.json", ""]] as const) writeFileSync(join(root, rel), text)
      mkdirSync(join(root, ".lake"))
      const r = await run(root, ...argv)
      expect(r.built, argv.join(" ")).toBe(true)
      expect(r.stderr).not.toContain("not the default run")
    }
  })
})
