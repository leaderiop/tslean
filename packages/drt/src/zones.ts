import { spawn } from "node:child_process"
import type { DrtChild } from "node:child_process"
import type { DrtZone } from "./run-zone.ts"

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
  // its offset has seconds until 1972-01-07, so also at 0 and at many small instants (T-P6-852)
  "Africa/Monrovia",
  "Antarctica/Troll",
]

/** The table spans [1800-01-01, 2041-01-01) UTC. After it a DRT run's zone repeats {@link GREGORIAN_CYCLE}. */
export const RANGE_START = Date.UTC(1800, 0, 1)
export const RANGE_END = Date.UTC(2041, 0, 1)
/** The 400 years (146097 days, a whole number of weeks) after which the Gregorian calendar, and so every
 * daylight-saving rule stated in it, repeats. The years after {@link RANGE_END} follow a zone's final rules only. */
export const GREGORIAN_CYCLE = 146097 * 86400000
const STEP = 6 * 3600000

/** An offset table: the offset (ms) at the start of its span, and each (instant, new offset) after it. */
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

/** The offset table of this process's zone from `start` to `end`: a 6-hour scan, each transition bisected to the
 * millisecond. */
export function offsetTable(start: number = RANGE_START, end: number = RANGE_END): OffsetTable {
  const o0 = offsetAt(start)
  const transitions: [number, number][] = []
  let t = start
  let o = o0
  while (t < end) {
    const u = Math.min(t + STEP, end)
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

/** A table in the form `TsLean.JsDate.Zone.parseTable` reads: `o0;t1:o1;…`. */
export const tableText = (table: OffsetTable): string => [String(table.o0), ...table.transitions.map(([t, o]) => `${t}:${o}`)].join(";")

/** The last `count` moments at which the clock of a zone changes, from its {@link DrtZone.table}: none for a zone that never changes it. */
export const lastChanges = (table: string, count: number): number[] => table.split("|")[0]!.split(";").slice(1).slice(-count).map((change) => Number(change.split(":")[0]))

/** This process's zone in the form the oracle reads from `TSL_ZONE` (`ZONE_ENV`, `TsLean.JsDate.Zone.parse`): its table,
 * and, when the zone still changes its offset after {@link RANGE_END}, `|RANGE_END|` and the table of the
 * {@link GREGORIAN_CYCLE} from there, which the oracle repeats for ever. */
export function zoneText(): string {
  const table = tableText(offsetTable())
  const tail = offsetTable(RANGE_END, RANGE_END + GREGORIAN_CYCLE)
  return tail.transitions.length === 0 ? table : `${table}|${RANGE_END}|${tableText(tail)}`
}

const host = (globalThis as unknown as { readonly process: { readonly execPath: string; readonly env: Readonly<Record<string, string | undefined>>; readonly versions: Readonly<Record<string, string | undefined>> } }).process

/** What an offset table was derived from: two machines with other versions may derive another one. */
export const zoneDataVersions = (): string => `Node ${host.versions.node}, ICU ${host.versions.icu}, tzdata ${host.versions.tz}`

/** The zone `name` with its offset table, derived in a child Node whose `TZ` is `name`. Rejects for a name Node does not
 * know: such a `TZ` silently falls back to another zone, and the run would test that one under this one's name. */
export function zoneOf(name: string): Promise<DrtZone> {
  // `Intl` throws on an unknown name; both sides are canonicalized, so an alias (`Asia/Kathmandu`) compares equal.
  const script = `const zone = new Intl.DateTimeFormat("en", { timeZone: process.env.TZ }).resolvedOptions().timeZone
if (new Intl.DateTimeFormat().resolvedOptions().timeZone !== zone) throw new RangeError("TZ is not in force: " + process.env.TZ)
const { zoneText } = await import(${JSON.stringify(import.meta.url)})
process.stdout.write(zoneText())`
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
