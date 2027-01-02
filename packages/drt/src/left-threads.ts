import { readFileSync, writeFileSync, writeSync } from "node:fs"
import { isMainThread } from "node:worker_threads"
import type { Worker } from "node:worker_threads"

/* T-P6-292 — threads that V8 does not stop.
 *
 * `worker.terminate()` asks V8 to stop at its next check. Node 26.13 loses that request in a loop over `JSON.parse` of a large
 * text: the loop goes on for ever, however often it is asked. Only the end of the process ends such a thread, and
 * `process.exit` waits for it. So a worker that was stopped in the middle of its work is remembered here until it has ended:
 * no other thread of its module is started beside it, and a process that exits before that ends without waiting. */

/** A worker that was told to stop in the middle of its work, and has not ended. */
interface Left {
  /** What it was doing. */
  readonly what: string
  /** When it was told (`performance.now()`). */
  readonly since: number
  readonly ended: Promise<true>
  readonly worker: Worker
  /** The system's number of its thread; 0: not known. */
  readonly thread: number
}

/** What the stub of `process` in this workspace does not have. */
interface Host {
  on(event: "exit", listener: (code: number) => void): unknown
  on(event: "beforeExit", listener: () => void): unknown
  on(event: "uncaughtExceptionMonitor", listener: (failure: unknown) => void): unknown
  removeListener(event: "exit", listener: (code: number) => void): unknown
  listenerCount(event: "uncaughtException"): number
  hasUncaughtExceptionCaptureCallback(): boolean
  /** Node calls the exit listeners now, or has. */
  readonly _exiting?: boolean
  readonly exitCode?: number | string | null
  readonly pid: number
  readonly execPath: string
  readonly env: Readonly<Record<string, string | undefined>>
  /** Node 22.15; not on Windows. */
  readonly execve?: (file: string, args: readonly string[], env: Readonly<Record<string, string | undefined>>) => never
  kill(pid: number, signal: "SIGKILL"): unknown
  exit: (...code: readonly (number | string | null | undefined)[]) => never
  cpuUsage(since?: { readonly user: number; readonly system: number }): { readonly user: number; readonly system: number }
}
const host = process as unknown as Host

const left = new Map<string, Set<Left>>()
let watching = false
let exitCodeFile: string | null = null
/** What nobody caught, while the process ends for it. */
let uncaught: { readonly failure: unknown } | null = null

/** For a process that another one waits for: when it cannot end with its exit code, it writes the code to `file` first (one line, the last
 * thing it does). The file is there in no other case, so whoever finds it knows that the process had come to its end. Name it when the
 * results are written. */
export function leaveExitCodeIn(file: string): void {
  exitCodeFile = file
}

/** Stops `worker`, which was at `what`, and remembers it under `module` until it has ended. `thread`: the system's number of its thread, when known. */
export function stopBusy(module: string, worker: Worker, what: string, thread = 0): void {
  const of = left.get(module) ?? new Set<Left>()
  left.set(module, of)
  let end: (value: true) => void = () => {}
  const entry: Left = { what, since: performance.now(), ended: new Promise((resolve) => { end = resolve }), worker, thread }
  of.add(entry)
  worker.on("exit", () => {
    of.delete(entry)
    if (of.size === 0 && left.get(module) === of) left.delete(module)
    end(true)
  })
  if (!watching && isMainThread) {
    watching = true
    watch()
  }
  worker.terminate().catch(() => {})
  // It holds nobody up who has nothing else to do; whoever waits for it has a timer.
  worker.unref()
}

/** The processor time, in ms, after which a worker that has not waited is at work: one that has just answered is at its last few instructions. */
const LOOK_MS = 20
/** How long the look goes on, in ms, when the machine gives the worker no processor. */
const LONGEST_LOOK_MS = 2000

/** Is `worker` running something, now? Its loop counts the time it waits, and this thread can read that without its help: a worker that waits
 * has waited longer at the second look. Asked before a worker that has no call is stopped: a timer of its module may have started a loop
 * at any time, and one that waits ends when it is told, so nothing has to be remembered of it. A busy machine may keep a worker from
 * coming to its wait, so the look is measured in processor time: while this thread sleeps, what the process uses is its workers'. */
export function atWork(worker: Worker): boolean {
  const waited = (): number => (worker as unknown as { readonly performance: { eventLoopUtilization(): { readonly idle: number } } }).performance.eventLoopUtilization().idle
  const first = waited()
  for (let look = 0; look < 100; look += 1) if (waited() > first) return false
  const [since, used] = [performance.now(), host.cpuUsage()]
  const sleeps = new Int32Array(new SharedArrayBuffer(4))
  for (let pause = 1; performance.now() - since < LONGEST_LOOK_MS; pause = Math.min(2 * pause, 16)) {
    Atomics.wait(sleeps, 0, 0, pause)
    if (waited() > first) return false
    const { user, system } = host.cpuUsage(used)
    if (user + system >= LOOK_MS * 1000) return true
  }
  return true
}

/** Waits until every worker of `module` that was stopped has ended, for each at most `patienceMs` from its stop. Null when there is none;
 * else what is left at the end, or null when they have all ended. */
export function whenEnded(module: string, patienceMs: number): Promise<string | null> | null {
  const of = left.get(module)
  if (of === undefined) return null
  return Promise.all([...of].map(async ({ what, since, ended }) => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const patience = new Promise<false>((resolve) => { timer = setTimeout(() => resolve(false), Math.max(0, since + patienceMs - performance.now())) })
    const inTime = await Promise.race([ended, patience])
    clearTimeout(timer)
    return inTime ? null : what
  })).then((all) => all.find((what) => what !== null) ?? null)
}

/** The processor time, in ms, after which a thread that was told to stop and has not ended goes on for good: one that ends needs a few. */
const GOES_ON_MS = 1000
/** The same for the whole process, where the time of the thread cannot be had: other threads work too (T-P6-540). */
const ALL_GO_ON_MS = 10_000
/** How long a command waits for such a thread, in ms, when the machine gives it no processor. */
const LONGEST_WAIT_MS = 60_000

/** What the system says of thread `id` of this process: the processor time, in ms, that it has used, and whether it works or would if it had a processor. Null where
 * the system does not say (T-P6-540). */
export function threadNow(id: number): { readonly ms: number; readonly ready: boolean } | null {
  if (id === 0) return null
  try {
    // The name of the thread, in brackets, can hold spaces. Then its state, and `utime` and `stime`, in units of 10 ms.
    const fields = readFileSync(`/proc/self/task/${id}/stat`, "utf8").replace(/^.*\) /s, "").split(" ")
    return { ms: (Number(fields[11]) + Number(fields[12])) * 10, ready: fields[0] === "R" }
  } catch {
    return null
  }
}
const timeOfThread = (id: number): number | null => threadNow(id)?.ms ?? null

/** Reads how much processor time, in ms, the worker of `entry` has used since the first reading; null as long as nobody knows. A worker in a loop
 * that V8 does not stop does not answer when it is asked itself, and one that the machine has not run yet does not either. */
function clockOf({ worker, thread }: Left): () => number | null {
  let first: number | null = timeOfThread(thread)
  if (first !== null) {
    const from = first
    return () => { const now = timeOfThread(thread); return now === null ? null : now - from }
  }
  const asked = worker as unknown as { cpuUsage?(): Promise<{ readonly user: number; readonly system: number }> }
  let last: number | null = null
  let open = false
  return () => {
    if (!open && typeof asked.cpuUsage === "function") {
      open = true
      asked.cpuUsage().then(({ user, system }) => {
        last = (user + system) / 1000
        first ??= last
        open = false
      }, () => { /* it has ended: its exit is on its way */ })
    }
    return first === null || last === null ? null : last - first
  }
}

/** Waits until each worker that was stopped has ended, or one is seen to go on. A command waits for this after its reports are written and before
 * it exits: `atWork` can take a healthy worker for a busy one, and that one ends as soon as the machine runs it. Without the wait the process
 * could be gone before that, and where Node has no `execve` a good run would end by SIGKILL. */
export async function leftEnded(): Promise<void> {
  const [since, used] = [performance.now(), host.cpuUsage()]
  const clocks = new Map<Left, () => number | null>()
  while (left.size > 0 && performance.now() - since < LONGEST_WAIT_MS) {
    const { user, system } = host.cpuUsage(used)
    for (const entry of [...left.values()].flatMap((of) => [...of])) {
      const clock = clocks.get(entry) ?? clockOf(entry)
      clocks.set(entry, clock)
      const own = clock()
      if (own === null ? user + system >= ALL_GO_ON_MS * 1000 : own >= GOES_ON_MS) return
    }
    await new Promise((resolve) => setTimeout(resolve, 5))
  }
}

/** {@link leave} has the last turn: the other exit listeners remove files and end processes. They are not asked for and not called here, so nobody
 * gets `process` from us (T-P6-559); instead `leave` goes behind them wherever Node is about to call them. */
function watch(): void {
  const last = (): void => {
    host.removeListener("exit", leave)
    host.on("exit", leave)
  }
  last()
  // When nothing is left to do: behind the listeners that another listener of this event adds (not behind one that it adds after a wait).
  host.on("beforeExit", () => queueMicrotask(last))
  const exit = host.exit
  host.on("uncaughtExceptionMonitor", (failure) => {
    // An exit listener that throws is the last one, as in Node. One of `uncaughtException` that would deal with it has no turn: the thread is left.
    if (host._exiting === true) return left.size > 0 ? endWith(failure) : undefined
    last()
    if (left.size === 0 || host.listenerCount("uncaughtException") > 0 || host.hasUncaughtExceptionCaptureCallback()) return
    // The process ends now. Node would pass over an exit listener that throws in silence, and with it over `leave`.
    uncaught = { failure }
    try {
      exit(1)
    } catch {
      endWith(failure)
    }
  })
  host.exit = (...code) => {
    if (host._exiting !== true) last()
    // `exit(undefined)` is not `exit()`: it takes back an exit code that was set.
    else if (left.size > 0) end(Number((code.length > 0 ? code[0] : host.exitCode) ?? 0))
    return code.length > 0 ? exit(code[0]) : exit()
  }
}

/** Says `failure`, as Node does when nobody caught it, and ends the process. */
function endWith(failure: unknown): never {
  try {
    writeSync(2, `${failure instanceof Error ? failure.stack ?? failure.message : String(failure)}\n`)
  } catch {
    // nobody reads it
  }
  return end(Number(host.exitCode ?? 1))
}

/** The process exits, and would wait for the threads that are left. It becomes another program in their place, one that only gives the exit
 * code; where Node cannot do that (before 22.15, Windows) it ends itself, which is never a success, and says so, to the process that waits for it too
 * ({@link leaveExitCodeIn}). A runner must not be closed in an exit listener: a worker first remembered then comes too late for this,
 * and so does a listener of `uncaughtException` that throws: Node calls no exit listener after it, and waits for the thread. */
function leave(code: number): void {
  if (left.size === 0) return
  if (uncaught !== null) endWith(uncaught.failure)
  end(Number(host.exitCode ?? code))
}

/** Ends this process with the exit code `status`, whatever its threads do. */
function end(status: number): never {
  try {
    const env = Object.fromEntries(Object.entries(host.env).filter(([name]) => !name.startsWith("NODE_")))
    host.execve?.(host.execPath, [host.execPath, "-e", `process.exit(${status})`], env)
  } catch {
    // not allowed here
  }
  try {
    const what = [...left.values()].flatMap((of) => [...of].map((entry) => entry.what)).join(", ")
    writeSync(2, `This process ends itself with SIGKILL: ${what} goes on in a thread that Node cannot stop. Its exit code would have been ${status}.\n`)
  } catch {
    // nobody reads it
  }
  try {
    if (exitCodeFile !== null) writeFileSync(exitCodeFile, `${status}\n`)
  } catch {
    // then it ended by the signal, for that process too
  }
  host.kill(host.pid, "SIGKILL")
  for (;;) { /* until the signal is there */ }
}
