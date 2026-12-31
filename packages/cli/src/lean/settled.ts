/** A folder of compiled files that did not come to rest: what was read of it may be half of one build and half of another. */
export class FolderChanges extends Error {
  override readonly name = "FolderChanges"
  /** For `defects.ts`: the run has no result (exit code 5). */
  readonly noResult = true
  constructor(folder: string, file: string) {
    super(`${folder} changes while it is read (${file}), so what was read does not fit together. Another build is probably writing there: start again when it has ended`)
  }
}

/** How long it waits before each further look, in ms: 3 s in all. A build replaces the files of one module in less. */
const PAUSES = [100, 200, 400, 800, 1500]

/** Not in an `await`: who calls it holds what it has read against what it reads next, and nothing of this process may come between. */
const pause = (ms: number): void => {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)
}

/** Did a file go between the listing and the reading? */
export const isGone = (error: unknown): error is Error & { readonly path?: string } => (error as { readonly code?: unknown } | null)?.code === "ENOENT"

/** A file that the listing did not have and that must be there. Lake removes the files of a module before it builds it, so they are away for as long as that takes. */
export const notListed = (path: string): Error => Object.assign(new Error(`${path} is not there`), { code: "ENOENT", path })

/** What `look` says of the compiled files in `folder`. It lists them and then reads each, and another build can replace them meanwhile
 * (T-P6-757): when a file is gone, or `unfit` names one that is not what its build wrote down, it looks at everything again. A file that is gone at
 * each look ends in {@link FolderChanges}. One that stays the same wrong file is damaged, not half written: that is for `alteredModules`. */
export function settled<T>(folder: string, look: () => T, unfit: (seen: T) => readonly { readonly file: string; readonly mark: string }[] = () => []): T {
  let before: string | undefined
  for (let i = 0; ; i++) {
    let gone: string
    try {
      const seen = look()
      const wrong = unfit(seen)
      if (wrong.length === 0) return seen
      const now = wrong.map(({ file, mark }) => `${file} ${mark}`).join("\n")
      if (i === PAUSES.length && now === before) return seen
      before = now
      gone = wrong[0]!.file
    } catch (error) {
      if (!isGone(error)) throw error
      before = undefined
      gone = error.path ?? error.message
    }
    if (i === PAUSES.length) throw new FolderChanges(folder, gone)
    pause(PAUSES[i]!)
  }
}
