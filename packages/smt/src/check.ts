import { init, killThreads } from "z3-solver"

export interface CheckResult {
  readonly status: "sat" | "unsat" | "unknown"
  readonly model: string | undefined
}

type Z3Api = Awaited<ReturnType<typeof init>>

/** How long the solver's WebAssembly instance and its worker threads stay
 * alive after the last check (T-PS-14). The driver asks several checks per
 * query in quick succession (tiers, localization, re-solves); a fresh
 * instance per check cost ≈ 60 ms of `init` plus ≈ 100 ms of `killThreads`
 * (which polls every 100 ms) on every call. After this idle delay the
 * threads are terminated, so a process that is done solving can exit. */
const IDLE_MS = 250

let shared: Promise<Z3Api> | undefined
let inFlight = 0
let idleTimer: ReturnType<typeof setTimeout> | undefined

function acquire(): Promise<Z3Api> {
  if (idleTimer !== undefined) {
    clearTimeout(idleTimer)
    idleTimer = undefined
  }
  inFlight += 1
  if (shared === undefined) {
    const created = init()
    // A failed initialization is not kept: the next call tries again.
    created.catch(() => {
      if (shared === created) shared = undefined
    })
    shared = created
  }
  return shared
}

function release(): void {
  inFlight -= 1
  if (inFlight > 0) return
  idleTimer = setTimeout(() => {
    idleTimer = undefined
    const retiring = shared
    // Detached first: a check that starts while the threads are terminated
    // gets a fresh instance, never the retiring one.
    shared = undefined
    if (retiring !== undefined) retiring.then((api) => killThreads(api.em)).catch(() => undefined)
  }, IDLE_MS)
}

/** Check an SMT-LIB 2 script with Z3 and return the result with the model
 * rendered as SMT-LIB text. The solver timeout is 5 seconds by default.
 *
 * Isolation (T-PS-14): calls made close together share the WebAssembly
 * instance, but every call builds its own Z3 context (`Context` →
 * `Z3_mk_context_rc`) and solver, so no declaration or assertion of one
 * script is visible to another (`packages/smt/test/check-isolation.test.ts`),
 * and z3-solver serializes the checks of one instance. Every script the
 * driver sends sets its own `:timeout` first. */
export async function runCheck(script: string, timeoutMs = 5000): Promise<CheckResult> {
  const pending = acquire()
  try {
    const api = await pending
    const { Solver } = new api.Context("main")
    const solver = new Solver()
    // The parameter is now applied: Z3's :timeout is milliseconds, and a
    // script that already sets it (the solve.ts driver) wins — last set-option
    // is the one Z3 honors.
    solver.fromString(`(set-option :timeout ${timeoutMs})\n${script}`)
    const status = await solver.check()
    let model: string | undefined
    if (status === "sat") model = solver.model().toString()
    solver.reset()
    return { status, model }
  } finally {
    release()
  }
}
