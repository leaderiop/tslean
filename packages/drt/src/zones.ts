import { spawn } from "node:child_process"
import type { DrtChild } from "node:child_process"
import type { DrtZone } from "./run.ts"

/* T-P6-77 — the zones of a DRT run (realm.8, EL-COMP-007 §10 *The DRT rule*): the pinned matrix, and a zone's offset
 * table derived from Node. The derivation reads the zone of the process it runs in, and realm.8 excludes a process whose
 * `TZ` changes, so `zoneOf` derives the table in a child process started with `TZ` = the zone.
 *
 * `scripts/grids/date-zones.mjs` imports this file under plain `node`: it has no runtime import but `node:` built-ins. */

/** The pinned TZ matrix (D-17 decision 10, EL-COMP-007 §10). */
export const ZONES: readonly string[] = [
  "UTC",
  "America/New_York",
  "Europe/London",
  "Australia/Lord_Howe",
  "Asia/Kathmandu",
  "Pacific/Apia",
  "America/Sao_Paulo",
  "Europe/Amsterdam",
  "Antarctica/Troll",
]

/** The table covers [1800-01-01, 2041-01-01) UTC. */
export const RANGE_START = Date.UTC(1800, 0, 1)
export const RANGE_END = Date.UTC(2041, 0, 1)
const STEP = 6 * 3600000

/** An offset table: the offset (ms) at {@link RANGE_START}, and each (instant, new offset) after it. */
export interface OffsetTable {
  readonly o0: number
  readonly transitions: readonly (readonly [number, number])[]
}

/** `Date.UTC(local fields of t) - t`: this process's offset at `t`, in ms (never `getTimezoneOffset`, whose minutes V8
 * truncates for an offset with seconds). */
export function offsetAt(t: number): number {
  const d = new Date(t)
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds(), d.getMilliseconds()) - t
}

/** The offset table of this process's zone: a 6-hour scan, each transition bisected to the millisecond. */
export function offsetTable(): OffsetTable {
  const o0 = offsetAt(RANGE_START)
  const transitions: [number, number][] = []
  let t = RANGE_START
  let o = o0
  while (t < RANGE_END) {
    const u = Math.min(t + STEP, RANGE_END)
    if (offsetAt(u) !== o) {
      // the first instant in (t, u] whose offset differs from o
      let lo = t
      let hi = u
      while (hi - lo > 1) {
        const mid = lo + Math.floor((hi - lo) / 2)
        if (offsetAt(mid) === o) lo = mid
        else hi = mid
      }
      o = offsetAt(hi)
      transitions.push([hi, o])
      t = hi
    } else t = u
  }
  return { o0, transitions }
}

/** A table in the form the oracle reads from `TSL_ZONE` (`ZONE_ENV`): `o0;t1:o1;…`. */
export const tableText = (table: OffsetTable): string => [String(table.o0), ...table.transitions.map(([t, o]) => `${t}:${o}`)].join(";")

const host = (globalThis as unknown as { readonly process: { readonly execPath: string; readonly env: Readonly<Record<string, string | undefined>>; readonly versions: Readonly<Record<string, string | undefined>> } }).process

/** What an offset table was derived from: two machines with other versions may derive another one. */
export const zoneDataVersions = (): string => `Node ${host.versions.node}, ICU ${host.versions.icu}, tzdata ${host.versions.tz}`

/** The zone `name` with its offset table, derived in a child Node whose `TZ` is `name`. Rejects for a name Node does not
 * know: such a `TZ` silently falls back to another zone, and the run would test that one under this one's name. */
export function zoneOf(name: string): Promise<DrtZone> {
  // `Intl` throws on an unknown name; both sides are canonicalized, so an alias (`Asia/Kathmandu`) compares equal.
  const script = `const zone = new Intl.DateTimeFormat("en", { timeZone: process.env.TZ }).resolvedOptions().timeZone
if (new Intl.DateTimeFormat().resolvedOptions().timeZone !== zone) throw new RangeError("TZ is not in force: " + process.env.TZ)
const { offsetTable, tableText } = await import(${JSON.stringify(import.meta.url)})
process.stdout.write(tableText(offsetTable()))`
  return new Promise((done, fail) => {
    const start = spawn as unknown as (command: string, args: readonly string[], options: { readonly env: Readonly<Record<string, string | undefined>>; readonly stdio: readonly ["pipe", "pipe", "pipe"] }) => DrtChild & { on(event: "close", listener: (code: number | null) => void): unknown }
    const child = start(host.execPath, ["--experimental-strip-types", "--no-warnings", "--input-type=module", "-e", script], { env: { ...host.env, TZ: name }, stdio: ["pipe", "pipe", "pipe"] })
    let table = ""
    let errors = ""
    child.stdin.end()
    child.stdout.setEncoding("utf8")
    child.stdout.on("data", (chunk) => { table += chunk })
    child.stderr.setEncoding("utf8")
    child.stderr.on("data", (chunk) => { errors += chunk })
    child.on("error", fail)
    child.on("close", (code) => {
      if (code === 0) done({ name, table })
      else fail(new Error(`no offset table for zone ${name}: ${/^\w*Error: .*$/m.exec(errors)?.[0] ?? `the child Node exited with ${code}`}`))
    })
  })
}
