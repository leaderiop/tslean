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

/** An instance is retired once Z3 reports this much allocated memory. The
 * high-level API never deletes a context (measured ≈ 8 MB per bench-sized
 * check), and the instance's memory is fixed at 2 GiB: an instance that
 * served a whole test file aborted with "Cannot enlarge memory arrays"
 * (OOM). A retired instance takes no new check and is terminated once its
 * checks are done; the next check starts a fresh one. */
const RETIRE_BYTES = 512 * 1024 * 1024
/** Belt over the byte count: at most this many checks per instance. */
const RETIRE_USES = 48

interface Instance {
  readonly api: Promise<Z3Api>
  /** The tail of this instance's check queue: checks run one at a time,
   * each from a clean global-parameter state (see runCheck). */
  queue: Promise<void>
  inFlight: number
  uses: number
  retired: boolean
  terminated: boolean
}

let current: Instance | undefined
let idleTimer: ReturnType<typeof setTimeout> | undefined

function terminate(instance: Instance): void {
  if (instance.terminated) return
  instance.terminated = true
  instance.api.then((api) => killThreads(api.em)).catch(() => undefined)
}

function retire(instance: Instance): void {
  instance.retired = true
  if (current === instance) current = undefined
  if (instance.inFlight === 0) terminate(instance)
}

function acquire(): Instance {
  if (idleTimer !== undefined) {
    clearTimeout(idleTimer)
    idleTimer = undefined
  }
  if (current === undefined) {
    const instance: Instance = { api: init(), queue: Promise.resolve(), inFlight: 0, uses: 0, retired: false, terminated: false }
    // A failed initialization is not kept: the next call starts again.
    instance.api.catch(() => {
      if (current === instance) current = undefined
    })
    current = instance
  }
  const instance = current
  instance.inFlight += 1
  instance.uses += 1
  // The last check an instance takes; it is terminated when that is done.
  if (instance.uses >= RETIRE_USES) retire(instance)
  return instance
}

function release(instance: Instance, api: Z3Api | undefined): void {
  instance.inFlight -= 1
  if (!instance.retired && api !== undefined && Number(api.Z3.get_estimated_alloc_size()) >= RETIRE_BYTES) retire(instance)
  if (instance.retired) {
    if (instance.inFlight === 0) terminate(instance)
    return
  }
  if (instance.inFlight > 0) return
  idleTimer = setTimeout(() => {
    idleTimer = undefined
    // Detached first: a check that starts now gets a fresh instance.
    if (current === instance && instance.inFlight === 0) retire(instance)
  }, IDLE_MS)
}

/** Check an SMT-LIB 2 script with Z3 and return the result with the model
 * rendered as SMT-LIB text. The solver timeout is 5 seconds by default.
 *
 * Isolation (T-PS-14): calls made close together share the WebAssembly
 * instance (retired by memory, see RETIRE_BYTES), but every call builds its own Z3 context (`Context` →
 * `Z3_mk_context_rc`) and solver, so no declaration or assertion of one
 * script is visible to another (`packages/smt/test/check-isolation.test.ts`),
 * and z3-solver serializes the checks of one instance. Every script the
 * driver sends sets its own `:timeout` first. */
export async function runCheck(script: string, timeoutMs = 5000): Promise<CheckResult> {
  const instance = acquire()
  let api: Z3Api | undefined
  // One check at a time per instance, start to finish (reviewer amendment,
  // omp-reviewer-2): a `set-option` in a script sets a Z3 GLOBAL parameter
  // (measured: `:pp.decimal` changed the next check's model text, `:rlimit`
  // made every later check of the instance `unknown`), and global parameters
  // are read when a context/solver is created and checked. Each check resets
  // them first, and nothing of another check runs in between.
  const previous = instance.queue
  let done: () => void = () => undefined
  instance.queue = new Promise<void>((resolve) => {
    done = resolve
  })
  try {
    await previous
    api = await instance.api
    api.Z3.global_param_reset_all()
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
    done()
    release(instance, api)
  }
}
