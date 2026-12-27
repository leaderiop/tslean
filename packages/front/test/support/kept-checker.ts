import { startCheckersWith } from "../../src/tsapi.ts"
import type { CheckerProcess } from "../../src/tsapi.ts"
import type { StrykerNamespace } from "./extract-cache.ts"
import { reuse } from "./reuse.ts"

/** T-P6-383: one checker process for many extractions, for the tests that extract one project once per injected panic.
 *
 * What is shared is what the process has parsed. The type checker is NOT: it numbers its types in the order it is asked for them,
 * and orders a union by those numbers, so a checker that answered one run could answer the next one differently. Each extraction
 * gets a new program with a new checker, and new nodes on our side (the front end remembers facts by node). So a run gives what it
 * gives in a process of its own, because it starts from the same state; `sweep-program-reuse.test.ts` compares the two.
 *
 * A worker keeps one process, for one directory. The next directory, or the next mutant of a mutation run, starts another. Every
 * line of the product that opens a project runs in every extraction, so the coverage of a mutation run needs no bookkeeping. */

interface Kept {
  readonly process: CheckerProcess
  readonly cwd: string
  readonly mutant: string | undefined
}
type Snapshot = ReturnType<CheckerProcess["updateSnapshot"]>
type Opening = Parameters<CheckerProcess["updateSnapshot"]>[0]

let kept: Kept | undefined
/** The project that is open in the kept process, and the snapshot that holds what was parsed for it. */
let open: { readonly project: string; readonly snapshot: Snapshot } | undefined
/** How many processes were started, and how many extractions they served: what the tests pin instead of a time. */
export const counts = { started: 0, opened: 0 }

const activeMutant = (): string | undefined => (globalThis as { __stryker__?: StrykerNamespace }).__stryker__?.activeMutant

/** The process a worker keeps now, for the tests of this module. */
export const keptProcess = (): CheckerProcess | undefined => kept?.process

/** End the kept process. A test file that uses it calls this in an `afterAll`. */
export function closeKeptChecker(): void {
  const process = kept?.process
  kept = undefined
  open = undefined
  process?.close()
}

/** Open the project of `opening` in the kept process: a new program with a new checker, over the files that are already parsed. */
function reopen(process: CheckerProcess, opening: Opening): Snapshot {
  const project = String(opening?.openProjects?.[0])
  const before = open
  open = undefined
  // The nodes of the last run go: a fact remembered by node under an injected panic would be read by the next run.
  process.clearSourceFileCache()
  let snapshot: Snapshot
  if (before?.project === project) snapshot = process.updateSnapshot({ fileChanges: { invalidateAll: true } })
  else {
    if (before !== undefined) process.updateSnapshot({ closeProjects: [before.project] }).dispose()
    snapshot = process.updateSnapshot(opening)
  }
  // Only now: the last snapshot kept the parsed files alive until this one had taken them.
  before?.snapshot.dispose()
  open = { project, snapshot }
  counts.opened++
  return snapshot
}

let keeping = false

/** Every checker started from here on is the kept one, until `ownCheckers`. */
function keepCheckers(): void {
  // The inner one would take the program of the outer one away, and end the outer one when it ends.
  if (keeping) throw new Error("onKeptChecker: one program is open in the kept checker already")
  keeping = true
  if (!reuse()) return
  startCheckersWith((cwd, start) => {
    const begin = (): CheckerProcess => {
      closeKeptChecker()
      const process = start()
      counts.started++
      kept = { process, cwd, mutant: activeMutant() }
      return process
    }
    const fits = kept !== undefined && kept.cwd === cwd && kept.mutant === activeMutant()
    let process = fits ? kept!.process : begin()
    return {
      updateSnapshot(opening) {
        try {
          return reopen(process, opening)
        } catch {
          // A process that an earlier run broke is no answer for this one: it gets a new one, as it did before.
          process = begin()
          return reopen(process, opening)
        }
      },
      clearSourceFileCache: () => process.clearSourceFileCache(),
      close: () => undefined,
    }
  })
}

function ownCheckers(): void {
  keeping = false
  startCheckersWith(undefined)
}

/** `extract`, with its program opened in the kept checker process. */
export async function onKeptChecker<A>(extract: () => A | Promise<A>): Promise<A> {
  keepCheckers()
  try {
    return await extract()
  } finally {
    ownCheckers()
  }
}

/** `onKeptChecker` for a test that reads an open project synchronously. `use` must be done when it returns: what a promise still has
 * to do would run with a checker of its own, so a promise is refused. */
export function onKeptCheckerSync<A>(use: () => A): A {
  keepCheckers()
  try {
    const result = use()
    if (result instanceof Promise) throw new Error("onKeptCheckerSync: a promise is not done; use onKeptChecker")
    return result
  } finally {
    ownCheckers()
  }
}
