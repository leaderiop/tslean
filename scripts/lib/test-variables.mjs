/** A global setup of vitest (T-P6-737): no test sees a variable that no list of `record-key.mjs` names, so none passes or fails by the shell that started it. */
import { isKnown } from "./record-key.mjs"

export default function setup() {
  // Vitest starts its workers after this, with the environment of this process.
  for (const name of Object.keys(process.env)) if (!isKnown(name)) delete process.env[name]
}
