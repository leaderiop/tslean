import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { afterEach, beforeEach, vi } from "vitest"
import { runReport } from "../../src/commands/report.ts"
import type { World } from "./claims-world.ts"

/** What the `ts-lean report` tests share: `report.test.ts` and `report-wide.test.ts` (one file until T-P6-119). */

/** The gate, `scripts/check-report-claims.mjs`, in this process. */
export const gate: any = await import(pathToFileURL(join(process.cwd(), "scripts/check-report-claims.mjs")).href)

/** The directory and the console lines of the running test. */
export let dir: string
export let out: string[]
export let err: string[]

/** Gives every test of the calling file its directory and its captured console. Each test file calls it: a worker evaluates this
 * module once for all the files it runs (`isolate: false`), so hooks registered here would belong to the first of them only. */
export function eachReportTest(): void {
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "tsl-report-test-"))
    out = []
    err = []
    vi.spyOn(console, "log").mockImplementation((...a) => void out.push(a.join(" ")))
    vi.spyOn(console, "error").mockImplementation((...a) => void err.push(a.join(" ")))
  })
  afterEach(() => {
    vi.restoreAllMocks()
    rmSync(dir, { recursive: true, force: true })
  })
}

export const put = (name: string, value: unknown): string => {
  const file = join(dir, name)
  writeFileSync(file, typeof value === "string" ? value : JSON.stringify(value))
  return file
}
export const files = (w: World, extra: Record<string, unknown> = {}) => ({
  verify: put("verify.json", extra.verify ?? w.verify),
  smt: put("smt.json", extra.smt ?? w.smt),
  drt: put("drt.json", extra.drt ?? w.drt),
  divergences: put("divergences.json", extra.divergences ?? w.divergences),
})
export const report = async (w: World, extra: Record<string, unknown> = {}, outName = "claims.json"): Promise<number> => {
  const f = files(w, extra)
  return runReport(["--verify", f.verify, "--smt", f.smt, "--drt", f.drt, "--divergences", f.divergences, "--out", join(dir, outName)])
}
export const written = (name = "claims.json"): any => JSON.parse(readFileSync(join(dir, name), "utf8"))
export const checkFile = (doc: unknown): number => {
  err.length = 0
  out.length = 0
  return gate.main([put(`doc-${Math.random().toString(36).slice(2)}.json`, doc)])
}
