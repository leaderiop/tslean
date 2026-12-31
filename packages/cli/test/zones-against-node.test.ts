// T-P6-632 (EL-COMP-009 §8.8): a project that reads local time is compared with Node in more zones than UTC. Real `tsc`, real Lean.
import { spawnSync } from "node:child_process"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { ZONE_ENV, zoneOf } from "@ts-lean/drt/without-runner"
import type { ComparedWithNode } from "../src/pipeline/against-node.ts"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"

await sharedLean("TsLean")

const REPO = resolve(import.meta.dirname, "../../..")
const dir = mkdtempSync(join(tmpdir(), "tsl-zones-against-node-"))
afterAll(() => { rmSync(dir, { recursive: true, force: true }) })
mkdirSync(join(dir, "src"))
writeFileSync(join(dir, "src/local.ts"), `export const hourOf = (d: Date): number => d.getHours()
export const minuteOf = (d: Date): number => d.getMinutes()
export function nextDay(d: Date): Date {
  const next = new Date(d.getTime())
  next.setDate(next.getDate() + 1)
  return next
}
export const utcHourOf = (d: Date): number => d.getUTCHours()
`)
const tsconfig = join(dir, "tsconfig.json")
writeFileSync(tsconfig, JSON.stringify({ compilerOptions: { strict: true, target: "esnext", module: "esnext", moduleResolution: "bundler", noEmit: true, types: [] }, include: ["src"] }))

interface Result { readonly declarations: readonly ComparedWithNode[]; readonly trouble: readonly string[]; readonly zones: readonly { readonly name: string; readonly declarations: readonly ComparedWithNode[]; readonly trouble: readonly string[] }[] }
const verdicts = (r: { readonly declarations: readonly ComparedWithNode[] }): Record<string, string> => Object.fromEntries(r.declarations.map((d) => [d.id.replace(/.*#/, ""), d.verdict]))
/** What the census script gives; with `zone`, its run in that zone alone, where the model has the offsets of `table`. */
function run(zone?: { readonly name: string; readonly table: string }): Result {
  const out = join(dir, "out.json")
  const { status, signal, stdout, stderr } = spawnSync(process.execPath, ["--experimental-strip-types", "--no-warnings", join(REPO, "scripts/tsl-census-against-node.mjs"), tsconfig, out, ...(zone === undefined ? [] : [zone.name])], {
    encoding: "utf8", timeout: 280_000, killSignal: "SIGKILL", env: { ...process.env, TZ: zone?.name ?? "UTC", ...(zone === undefined ? {} : { [ZONE_ENV]: zone.table }) },
  })
  if (status !== 0) throw new Error(`the census script ended with ${signal ?? `exit code ${status}`}\n${stdout}${stderr}`)
  return JSON.parse(readFileSync(out, "utf8")) as Result
}
const ALL_EQUAL = { hourOf: "equal", minuteOf: "equal", nextDay: "equal", utcHourOf: "equal" }

describe("local time against Node", () => {
  it("is compared in UTC, in a zone with summer time and in one with a half hour, and no value differs", { timeout: 600000 }, () => {
    const r = run()
    expect(verdicts(r)).toEqual(ALL_EQUAL)
    expect(r.zones.map((z) => z.name)).toEqual(["Europe/Paris", "Asia/Kolkata"])
    for (const z of r.zones) {
      expect(z.trouble).toEqual([])
      expect(verdicts(z)).toEqual(ALL_EQUAL)
    }
  })

  it("a model without summer time, one that changes the clock an hour late, and one that is off by the half hour, are found", { timeout: 600000 }, async () => {
    const paris = (await zoneOf("Europe/Paris")).table
    expect(verdicts(run({ name: "Europe/Paris", table: "3600000" }))).toMatchObject({ hourOf: "different", nextDay: "different", utcHourOf: "equal" })
    const last = paris.split("|")[0]!.split(";").at(-1)!
    const [at, offset] = last.split(":").map(Number)
    expect(verdicts(run({ name: "Europe/Paris", table: paris.replace(last, `${at! + 3600_000}:${offset!}`) }))).toMatchObject({ hourOf: "different", utcHourOf: "equal" })
    expect(verdicts(run({ name: "Asia/Kolkata", table: "18000000" }))).toMatchObject({ minuteOf: "different", utcHourOf: "equal" })
  })
})
