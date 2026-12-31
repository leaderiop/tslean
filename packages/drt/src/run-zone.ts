/** The zone of a run and whether its process is in it. The zones themselves and their tables are in `zones.ts`. */

import type { DrtFunction, DrtOptions } from "./run.ts"

/** The variable the translated oracle's `main` reads its zone from (`TsLean.JsDate.Zone.ofEnv`,
 * `lean/TsLean/Lib/DateZone.lean`): an offset table `o0;t1:o1;…` (ms), followed by `|start|table` when the zone still
 * changes its offset after the table ends (`zoneText`, `./zones.ts`); UTC when unset. */
export const ZONE_ENV = "TSL_ZONE"

/** The zone of a run (realm.8, spec 007 §10, T-P6-54): its IANA name, which is the Node side's (`TZ`), and its offset
 * table at ms precision in the {@link ZONE_ENV} form, which the oracle instantiates `TsLean.JsDate.Zone` from (a DRT
 * rule for building the test model, never a proof premise). Both are the PROCESS's: the Node workers and the oracle
 * read them from the environment the run started in, which realm.8 says does not change during the run, so a run of
 * another zone is another process. */
export interface DrtZone {
  readonly name: string
  readonly table: string
}

/** Why `env` is not the environment of a run in `zone` (`TZ` must be its name, {@link ZONE_ENV} its table), or `null`. */
export function zoneProblem(zone: DrtZone, env: Readonly<Record<string, string | undefined>>): string | null {
  if (env.TZ !== zone.name) return `a run in zone ${zone.name} must run in a process whose TZ is ${zone.name} (TZ is ${env.TZ === undefined ? "unset" : env.TZ}): the Node side reads its zone from the process, which realm.8 does not let change during the run`
  if (env[ZONE_ENV] !== zone.table) return `a run in zone ${zone.name} must run in a process whose ${ZONE_ENV} is its offset table (the oracle reads it from the environment it inherits)`
  return null
}

/** The IANA names Node resolves a zone of offset 0 at every instant to (`Intl.DateTimeFormat().resolvedOptions()`:
 * `TZ=UTC`, `Etc/UTC`, `Etc/GMT`, `Universal`, … give `UTC`; `TZ=GMT` gives `+00:00`). */
const UTC_ZONES: ReadonlySet<string> = new Set(["UTC", "Etc/UTC", "Etc/GMT", "GMT", "+00:00"])

/** Why a run that states no zone cannot run `functions` in a process whose environment is `env` and whose resolved zone
 * is `hostZone`, or `null` (realm.8, spec 007 §10 *The DRT rule*). A program that reads local time has an oracle whose
 * `main` instantiates the zone from {@link ZONE_ENV} and falls back to UTC when it is unset, while the Node side answers
 * in the process's zone: without a stated zone ({@link DrtOptions.zone}, checked by {@link zoneProblem}) the two agree
 * only when the process is in UTC and {@link ZONE_ENV} is unset; any other host would report one spurious divergence
 * per local-time function. A program that reads no local time runs in any zone. */
export function zonelessProblem(functions: readonly DrtFunction[], env: Readonly<Record<string, string | undefined>>, hostZone: string): string | null {
  const local = functions.find((f) => f.readsLocalTime === true)
  if (local === undefined) return null
  if (env[ZONE_ENV] !== undefined) return `${local.key} reads local time (realm.8) and the run states no zone, but ${ZONE_ENV} is set: the oracle would read that table while nothing checks that Node's zone is its; state the run's zone (ts-lean drt --zone, DrtOptions.zone) or unset ${ZONE_ENV} and run in UTC`
  if (!UTC_ZONES.has(hostZone)) return `${local.key} reads local time (realm.8) and the run states no zone: the oracle answers in UTC (${ZONE_ENV} unset) while Node answers in the process's zone ${hostZone}; run it in a process with TZ=UTC, or state the zone (ts-lean drt --zone <name>; DrtOptions.zone with TZ and ${ZONE_ENV} set)`
  return null
}

/** The zone Node resolves for this process (`TZ`, or the host's). */
export const hostZoneName = (): string => new Intl.DateTimeFormat().resolvedOptions().timeZone
