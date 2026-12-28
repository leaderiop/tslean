import { readFileSync } from "node:fs"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { enumeratePostState, summaryOf, type totalsOf } from "../scripts/drt-mutation.mjs"
import { programLean } from "../packages/cli/test/support/drt-post-state-program.ts"
import { heavyRoot, privateTmp, removeScratch, runScript } from "./support/drt-mutation-roots.ts"

/* T-RUN-12: `scripts/drt-mutation.mjs` runs post-state mutants, the oracle rebuilt per mutant and the DRT gate against it, over
 * the synthetic program as a fallback, as an app of a corpus-shaped root, and with a mutant that does not compile. Only the
 * `local` profile runs this file (D-21); what the script says without a mutant is in `drt-mutation-post-state.test.ts`. */

const MUTANTS = enumeratePostState(programLean())

afterAll(removeScratch)

describe("the real runs of the post-state class (T-RUN-12; each builds the oracle once per mutant)", () => {
  const HEAVY = 900_000
  const report = (path: string) => JSON.parse(readFileSync(path, "utf8")) as {
    postState: { program: string; targets: Record<string, number> }
    totals: ReturnType<typeof totalsOf>
    mutants: { id: string; op: string; status: string; program: string; modules?: string[]; detail?: string; killedBy?: { kind: string; key: string } }[]
  }
  const outFile = (): string => join(privateTmp(), "mutation.json")
  const KILLERS: Record<string, string[]> = { "post-ok-stale": ["post/ok"], "post-throw-stale": ["post/throw"], "post-swapped": ["post/ok", "post/throw"], "post-short": ["harness"], "post-long": ["harness"] }

  it("the synthetic program (a corpus with no backward function): every post mutant, the four post-long among them, is killed, by the kind its class expects", async () => {
    const out = outFile()
    const ran = await runScript(["--root", heavyRoot({ keep: (name) => name === "peek" }), "--only", "post-", "--jobs", "2", "--out", out])
    expect(ran.stderr).toBe("")
    expect(ran.code).toBe(0)
    const r = report(out)
    expect(r.postState).toEqual({ program: "synthetic", targets: { "post-ok-stale": 5, "post-throw-stale": 1, "post-swapped": 1, "post-short": 4, "post-long": 4 } })
    expect(r.totals).toMatchObject({ mutants: 15, killed: 15, survived: 0, errors: 0, stillborn: 0 })
    expect(r.mutants.every((m) => m.program === "synthetic" && m.status === "killed")).toBe(true)
    for (const m of r.mutants) expect(KILLERS[m.op], m.id).toContain(m.killedBy!.kind)
    expect(r.mutants.filter((m) => m.op === "post-long").map((m) => m.killedBy!.kind)).toEqual(["harness", "harness", "harness", "harness"])
  }, HEAVY)

  it("the corpus path: the program as an app of a corpus-shaped root; every post mutant is killed through runMutant (multi-file edits, judgePost)", async () => {
    const out = outFile()
    const ran = await runScript(["--root", heavyRoot(), "--only", "post-", "--jobs", "2", "--out", out])
    expect(ran.stderr).toBe("")
    expect(ran.code).toBe(0)
    const r = report(out)
    expect(r.postState).toEqual({ program: "corpus", targets: { "post-ok-stale": 5, "post-throw-stale": 1, "post-swapped": 1, "post-short": 4, "post-long": 4 } })
    expect(r.totals).toMatchObject({ mutants: 15, killed: 15, survived: 0, errors: 0, stillborn: 0 })
    expect(r.mutants.every((m) => m.program === "corpus" && m.status === "killed")).toBe(true)
    expect(r.mutants.map((m) => m.id)).toEqual(MUTANTS.map((m) => m.id.replace("backward.ts", "apps/backward.ts")))
    for (const m of r.mutants) expect(KILLERS[m.op], m.id).toContain(m.killedBy!.kind)
    // A post mutant is run on the module of its own declaration: the oracle edits (post-short / post-long) reach no module
    // through the import graph, which holds the module files only (they would run the whole corpus, and with only those
    // selected no unmutated baseline would run at all).
    expect(r.mutants.map((m) => m.modules)).toEqual(r.mutants.map(() => ["apps/backward.ts"]))
    // The two-file mutants really ran: the oracle edits (post-short / post-long) are judged by their own declaration.
    expect(r.mutants.filter((m) => m.op === "post-long").every((m) => m.killedBy!.kind === "harness" && m.killedBy!.key.startsWith("v:apps/backward.ts#"))).toBe(true)
  }, HEAVY)

  it("a single oracle-only class on the corpus path runs (its edit reaches no module through the import graph: the mutant's own module is the run)", async () => {
    const out = outFile()
    const ran = await runScript(["--root", heavyRoot(), "--only", "post-long", "--jobs", "1", "--out", out])
    expect(ran.stderr).toBe("")
    expect(ran.code).toBe(0)
    const r = report(out)
    expect(r.totals).toMatchObject({ mutants: 4, killed: 4, errors: 0 })
    expect(r.mutants.map((m) => m.modules)).toEqual(r.mutants.map(() => ["apps/backward.ts"]))
  }, HEAVY)

  it("a post mutant that does not compile is status `error` (never `stillborn`) and fails the run (exit 1), on the corpus path", async () => {
    const out = outFile()
    // `stale_c` is a Lean token of this module: the unmutated module builds, every mutant that binds `stale_c` does not parse.
    const ran = await runScript(["--root", heavyRoot({ poison: true }), "--only", "post-ok-stale:apps/backward.ts#bump:c", "--out", out])
    expect(ran.code).toBe(1)
    const r = report(out)
    expect(r.mutants).toHaveLength(1)
    expect(r.mutants[0]).toMatchObject({ id: "post-ok-stale:apps/backward.ts#bump:c", status: "error" })
    expect(r.mutants[0]!.detail).toContain("the mutant does not compile")
    expect(r.totals).toMatchObject({ mutants: 1, killed: 0, survived: 0, errors: 1, stillborn: 0 })
    expect(ran.stdout).toContain(summaryOf(r.totals))
  }, HEAVY)

  it("... and on the synthetic path (the generated module of the program does not compile once edited)", async () => {
    const out = outFile()
    const ran = await runScript(["--root", heavyRoot({ keep: (name) => name === "peek" }), "--only", "post-ok-stale:backward.ts#bump:c", "--out", out], { program: "broken" })
    expect(ran.code).toBe(1)
    const r = report(out)
    expect(r.mutants).toHaveLength(1)
    expect(r.mutants[0]).toMatchObject({ id: "post-ok-stale:backward.ts#bump:c", status: "error", program: "synthetic" })
    expect(r.mutants[0]!.detail).toContain("the mutant does not compile")
    expect(r.totals).toMatchObject({ errors: 1, stillborn: 0, killed: 0 })
  }, HEAVY)
})
