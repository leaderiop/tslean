import { init, killThreads } from "z3-solver"

export interface CheckResult {
  readonly status: "sat" | "unsat" | "unknown"
  readonly model: string | undefined
}

/** Check an SMT-LIB 2 script with Z3 and return the result with the model
 * rendered as SMT-LIB text. The solver timeout is 5 seconds by default. */
export async function runCheck(script: string, timeoutMs = 5000): Promise<CheckResult> {
  const { init } = await import("z3-solver")
  const api = await init()
  const { Solver } = new api.Context("main")
  const solver = new Solver()
  // The parameter is now applied: Z3's :timeout is milliseconds, and a
  // script that already sets it (the solve.ts driver) wins — last set-option
  // is the one Z3 honors.
  solver.fromString(`(set-option :timeout ${timeoutMs})\n${script}`)
  const status = await solver.check()
  let model: string | undefined
  if (status === "sat") {
    const m = await solver.model()
    model = m.toString()
  }
  solver.reset()
  await killThreads(api.em)
  return { status, model }
}
