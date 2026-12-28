import { Z3_ast_print_mode, Z3_error_code, Z3_lbool } from "z3-solver"
import type { Z3_context, Z3_solver } from "z3-solver"

import { startZ3 } from "./z3-instance.ts"
import type { Z3Instance } from "./z3-instance.ts"

export interface CheckResult {
  readonly status: "sat" | "unsat" | "unknown"
  readonly model: string | undefined
  /** Why it is `unknown`, where that is known: the memory was full. */
  readonly reason?: string
}

type Z3Api = Z3Instance["api"]

/** How long the solver's WebAssembly instance and its worker threads stay
 * alive after the last check (T-PS-14). The driver asks several checks per
 * query in quick succession (tiers, localization, re-solves); a fresh
 * instance per check cost ≈ 60 ms of `init` plus ≈ 100 ms of `killThreads`
 * (which polls every 100 ms) on every call. After this idle delay the
 * threads are terminated, so a process that is done solving can exit. */
const IDLE_MS = 250

/** An instance is retired once Z3 reports this much allocated memory: what a
 * hard script took stays with the instance, whose memory is fixed at 2 GiB
 * and only grows. A retired instance takes no new check and is ended once
 * its checks are done (`z3-instance.ts`, which gives the memory back); the
 * next check starts a fresh one. */
const RETIRE_BYTES = 512 * 1024 * 1024
/** Belt over the byte count: at most this many checks per instance. */
const RETIRE_USES = 48

/** What a check may take of the 2 GiB, in megabytes (T-P6-475). At the first limit Z3 gives up by itself and goes on. It looks there only now
 * and then, and a table that grows doubles: with 1024 one search went from there over the 2 GiB. The second limit is looked at when
 * memory is taken, also while a script is read, and what it leaves of the program is not used again. */
const SOFT_MEGABYTES = "512"
const HARD_MEGABYTES = "1024"
const OUT_OF_MEMORY = "out of memory"

interface Instance {
  readonly z3: Promise<Z3Instance>
  /** The tail of this instance's check queue: checks run one at a time,
   * each from a clean global-parameter state (see runCheck). */
  queue: Promise<void>
  inFlight: number
  uses: number
  retired: boolean
  terminated: boolean
  /** Its program has ended, or has taken what a check may take, so it answers no check any more, also none that waits for its turn. */
  dead: boolean
  /** The most memory it ever took, in MB, as the last check left it. */
  most: number
}

let current: Instance | undefined
let idleTimer: ReturnType<typeof setTimeout> | undefined

function terminate(instance: Instance): void {
  if (instance.terminated) return
  instance.terminated = true
  instance.z3.then((z3) => z3.end()).catch(() => undefined)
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
    const instance: Instance = { z3: startZ3(), queue: Promise.resolve(), inFlight: 0, uses: 0, retired: false, terminated: false, dead: false, most: 0 }
    // A thread may also end in an error when no check runs: no later check goes there.
    instance.z3.then(({ died }) => died).catch(() => {
      instance.dead = true
      retire(instance)
    })
    // A failed initialization is not kept: the next call starts again.
    instance.z3.catch(() => {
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

/** Z3 refused something and goes on. Any other error of a call is the end of its program. */
class Refused extends Error {}
/** The memory was full, and the program has ended. */
class OutOfMemory extends Error {}

/** How the program ends when its memory is full: at {@link HARD_MEGABYTES} while it reads a script (`exit(101)`), or, where Z3 did not look, at the 2 GiB. */
const FULL = /\bexit\(101\)|Cannot enlarge memory|Memory allocation failed/

/** One script in a context that is deleted when it is answered (T-P6-470).
 *
 * These are the calls that `Context` and `Solver` of z3-solver's high-level API make, in their order. That API never deletes a context
 * (≈ 8 MB for a small script, for as long as the instance lives), and it cannot be deleted under it: its objects give their parts back
 * whenever the engine collects them, and by then there would be no context.
 *
 * `program.most` is the most memory the program took before this check, and after it, whatever the check answers or throws. It cannot be read
 * at the beginning: asked for its statistics, the solver takes its options, before the script has set them.
 *
 * When the program has ended, nothing is given back: a call would abort the instance, hide the cause, and no later check would get an answer. */
async function checkInOwnContext({ api: { Z3: z3 }, died }: Z3Instance, script: string, program: Pick<Instance, "most">): Promise<CheckResult> {
  const config = z3.mk_config()
  const context = z3.mk_context_rc(config)
  z3.set_ast_print_mode(context, Z3_ast_print_mode.Z3_PRINT_SMTLIB2_COMPLIANT)
  z3.del_config(config)
  const checked = <T>(value: T): T => {
    const code = z3.get_error_code(context)
    if (code === Z3_error_code.Z3_MEMOUT_FAIL) throw new OutOfMemory(OUT_OF_MEMORY)
    if (code !== Z3_error_code.Z3_OK) throw new Refused(z3.get_error_msg(context, code))
    return value
  }
  let runs = true
  try {
    const solver = z3.mk_solver(context)
    z3.solver_inc_ref(context, solver)
    try {
      checked(z3.solver_from_string(context, solver, script))
      const answer = checked(await Promise.race([z3.solver_check_assumptions(context, solver, []), died]))
      if (answer === Z3_lbool.Z3_L_FALSE) return { status: "unsat", model: undefined }
      if (answer === Z3_lbool.Z3_L_UNDEF) {
        const why = z3.solver_get_reason_unknown(context, solver)
        // The second limit, met inside a search that then says "unknown" and sets no error: the program is not used again here either.
        if (why.includes("out of memory")) throw new OutOfMemory(OUT_OF_MEMORY)
        // At the first limit some searches say only "canceled" or "unknown", or end so ("… failed to show goal to be sat/unsat canceled"). It was this check only if the program had not taken as much before.
        const limit = memoryLimit(z3)
        const reached = /\b(canceled|unknown)$/.test(why) && program.most < limit && mostMemory(z3, context, solver) >= limit
        return { status: "unknown", model: undefined, ...(/\bmemout\b|max\. memory/.test(why) || reached ? { reason: OUT_OF_MEMORY } : {}) }
      }
      const model = checked(z3.solver_get_model(context, solver))
      z3.model_inc_ref(context, model)
      const text = checked(z3.model_to_string(context, model))
      z3.model_dec_ref(context, model)
      return { status: "sat", model: text }
    } catch (error) {
      runs = error instanceof Refused
      throw error
    } finally {
      if (runs) {
        program.most = mostMemory(z3, context, solver)
        z3.solver_dec_ref(context, solver)
      }
    }
  } finally {
    if (runs) z3.del_context(context)
  }
}

/** The most memory the program ever took, in MB. Z3 does not count what one check took, so an instance that reached the limit takes no further check. */
function mostMemory(z3: Z3Api["Z3"], context: Z3_context, solver: Z3_solver): number {
  const statistics = z3.solver_get_statistics(context, solver)
  z3.stats_inc_ref(context, statistics)
  const at = Array.from({ length: z3.stats_size(context, statistics) }, (_, i) => i).find((i) => z3.stats_get_key(context, statistics, i) === "max memory")
  const most = at === undefined ? 0 : z3.stats_get_double_value(context, statistics, at)
  z3.stats_dec_ref(context, statistics)
  return most
}

/** The first limit now in force, in MB: a script may set its own, and 0 is none. */
const memoryLimit = (z3: Z3Api["Z3"]): number => Number(z3.global_param_get("memory_high_watermark_mb")) || Infinity

/** Check an SMT-LIB 2 script with Z3 and return the result with the model
 * rendered as SMT-LIB text. The solver timeout is 5 seconds by default.
 *
 * Isolation (T-PS-14): calls made close together share the WebAssembly
 * instance (retired by memory, see RETIRE_BYTES), but every call builds its own Z3 context and solver, so no declaration or assertion of one
 * script is visible to another (`packages/smt/test/check-isolation.test.ts`),
 * and z3-solver serializes the checks of one instance. Every script the
 * driver sends sets its own `:timeout` first. */
export async function runCheck(script: string, timeoutMs = 5000): Promise<CheckResult> {
  const instance = acquire()
  let api: Z3Api | undefined
  let dead = false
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
    dead = instance.dead
    if (!dead) {
      const z3 = await instance.z3
      api = z3.api
      api.Z3.global_param_reset_all()
      api.Z3.global_param_set("memory_high_watermark_mb", SOFT_MEGABYTES)
      api.Z3.global_param_set("memory_max_size", HARD_MEGABYTES)
      // The parameter is now applied: Z3's :timeout is milliseconds, and a
      // script that already sets it (the solve.ts driver) wins — last set-option
      // is the one Z3 honors.
      try {
        return await checkInOwnContext(z3, `(set-option :timeout ${timeoutMs})\n${script}`, instance)
      } finally {
        // It took all that a check may take: the next one could not tell its own from that.
        if (instance.most >= memoryLimit(api.Z3)) {
          instance.dead = true
          retire(instance)
        }
      }
    }
  } catch (error) {
    if (error instanceof Refused) throw error
    // The next check starts a fresh instance, and those that wait here go there.
    instance.dead = true
    retire(instance)
    if (error instanceof OutOfMemory || FULL.test(String((error as Error).message))) return { status: "unknown", model: undefined, reason: OUT_OF_MEMORY }
    throw error
  } finally {
    done()
    release(instance, api)
  }
  return runCheck(script, timeoutMs)
}
