import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { basename, dirname, join, resolve } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { type LocatedDiagnostic, ProjectRefused, formatDiagnostic } from "../src/corpus.ts"
import { type ExtractDeps, runExtract } from "../src/commands/extract.ts"

/** T-P6-34: `ts-lean extract` keeps internal errors apart from refusals. Only a {@link ProjectRefused} is a project
 * refusal (exit 2, the located diagnostics, `extract: <what>: <n> error diagnostic(s); nothing written`). Any other
 * exception caught around the extraction and the manifest (a front-end defect such as the TypeError T-P6-28 fixed) is
 * `ts-lean internal error: <message>` on stderr, exit 1, nothing on stdout and nothing written: the convention
 * `ts-lean analyze` and `claims` use (spec 010 §7).
 *
 * The failure is injected through `runExtract`'s {@link ExtractDeps} seam, never through `vi.mock`: under the
 * `isolate: false` worker of `vitest.config.ts` another file (e.g. `project-outside-root.test.ts`) may already have
 * loaded `commands/extract.ts` with the real extractor, and a module mock registered later never reaches it (T-P6-39).
 * Tests without an injected extractor run the real one. */

type Extract = NonNullable<ExtractDeps["extract"]>

/** An extractor that fails with `thrown` instead of extracting. */
const throwing = (thrown: unknown): ExtractDeps => ({ extract: () => Promise.reject(thrown) })
/** An extractor that returns `result` instead of extracting. */
const returning = (result: unknown): ExtractDeps => ({ extract: (() => Promise.resolve(result)) as Extract })

/** A loader refusal fixture (TSL-E005), shared with `project-outside-root.test.ts`. */
const REFUSED = resolve(import.meta.dirname, "../../front/test/fixtures/project-outside-root/include-glob/tsconfig.json")
/** A project that extracts (one of the T-P6-28 regression fixtures). */
const CLEAN = resolve(import.meta.dirname, "../../front/test/fixtures/valita-instance-id/tsconfig.json")

let scratch = ""
let out: string[] = []
let err: string[] = []

beforeEach(() => {
  scratch = mkdtempSync(join(tmpdir(), "tsl-extract-internal-"))
  out = []
  err = []
  vi.spyOn(console, "log").mockImplementation((...args: unknown[]) => void out.push(args.join(" ")))
  vi.spyOn(console, "error").mockImplementation((...args: unknown[]) => void err.push(args.join(" ")))
})

afterEach(() => {
  vi.restoreAllMocks()
  rmSync(scratch, { recursive: true, force: true })
})

describe("ts-lean extract: an internal error is not a refusal (T-P6-34)", () => {
  it.each([false, true])("a plain Error from the extractor exits 1 with `ts-lean internal error:` (--json %s)", async (json) => {
    const target = join(scratch, "out")

    const code = await runExtract(["--project", CLEAN, "--out", target, ...(json ? ["--json"] : [])], throwing(new Error("instance naming exploded")))

    expect(code).toBe(1)
    expect(err).toEqual(["ts-lean internal error: instance naming exploded"])
    expect(out).toEqual([])
    expect(readdirSync(scratch), "nothing written").toEqual([])
  })

  it("a TypeError while building the manifest exits 1 with `ts-lean internal error:`", async () => {
    // A result whose program is missing makes the manifest step (`tsirGoldenFiles`) throw a TypeError, the shape of
    // the front-end defect T-P6-28 fixed.
    const target = join(scratch, "out")

    const code = await runExtract(["--project", CLEAN, "--out", target], returning({ outcomes: [] }))

    expect(code).toBe(1)
    expect(err).toHaveLength(1)
    expect(err[0]).toMatch(/^ts-lean internal error: /)
    expect(err[0]).not.toMatch(/project refused/)
    expect(out).toEqual([])
    expect(readdirSync(scratch), "nothing written").toEqual([])
  })

  it("the injected extractor receives what the real one would: the tsconfig relative to the project directory, and that directory", async () => {
    const calls: [string, string][] = []
    const spy: Extract = (tsconfig, projectDir) => {
      calls.push([tsconfig, projectDir])
      return Promise.reject(new Error("stop"))
    }

    const code = await runExtract(["--project", CLEAN, "--out", join(scratch, "out")], { extract: spy })

    expect(code).toBe(1)
    expect(calls).toEqual([[basename(CLEAN), dirname(CLEAN)]])
  })

  it("a non-Error throw is reported by its string form", async () => {
    const code = await runExtract(["--project", CLEAN, "--out", join(scratch, "out")], throwing("boom"))

    expect(code).toBe(1)
    expect(err).toEqual(["ts-lean internal error: boom"])
  })

  it("an injected ProjectRefused still exits 2 with its located diagnostics", async () => {
    const diagnostic: LocatedDiagnostic = { code: "TSL-E002", message: "strict is required", span: { file: "tsconfig.json", start: 0, end: 1, line: 1, column: 1 } }
    const target = join(scratch, "out")

    const code = await runExtract(["--project", CLEAN, "--out", target], throwing(new ProjectRefused("project refused", [diagnostic])))

    expect(code).toBe(2)
    expect(out).toEqual([formatDiagnostic(diagnostic)])
    expect(err).toEqual(["extract: project refused: 1 error diagnostic(s); nothing written"])
    expect(readdirSync(scratch), "nothing written").toEqual([])
  })

  it("a real loader refusal (TSL-E005) still exits 2 with the projectErrors report under --json", async () => {
    const target = join(scratch, "out")

    const code = await runExtract(["--project", REFUSED, "--out", target, "--json"])

    expect(code).toBe(2)
    const report = JSON.parse(out.join("\n")) as { projectErrors: readonly { code: string }[] }
    expect(report.projectErrors.map((d) => d.code)).toEqual(["TSL-E005"])
    expect(err).toEqual(["extract: project refused: 1 error diagnostic(s); nothing written"])
    expect(readdirSync(scratch), "nothing written").toEqual([])
  })

  it("the output-directory refusal (staleTsirFiles) stays exit 2", async () => {
    // A manifest extract did not write is refused before anything is written.
    const target = join(scratch, "out")
    mkdirSync(target)
    writeFileSync(join(target, "manifest.json"), "{}")

    const code = await runExtract(["--project", CLEAN, "--out", target])

    expect(code).toBe(2)
    expect(err).toHaveLength(1)
    expect(err[0]).toMatch(/^extract: /)
    expect(err[0]).not.toMatch(/internal error/)
  })
})
