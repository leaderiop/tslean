/** The global setup of vitest (T-P6-447): a run outside the queue gets a scope of its own with a low weight, before its workers start. */
import { stepAside } from "./memory-scope.mjs"

/** Vitest gives the first argument, a row the second. */
export default function setup(_project, step = stepAside) {
  if (process.env.GITHUB_ACTIONS === undefined) step()
}
