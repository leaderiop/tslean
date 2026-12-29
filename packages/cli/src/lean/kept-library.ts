import { createHash, randomBytes } from "node:crypto"
import { closeSync, fsyncSync, mkdirSync, openSync, readFileSync, readdirSync, readlinkSync, renameSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"

/** The compiled files of the repository, which stay from one run to the next. Lake believes each one whose trace names the
 * hash of its source, whoever wrote both. Behind the wall (`wall.ts`) code of others cannot write there. A run without a
 * wall (`--trust-proof-build`) leaves nothing of them for another run: a mark lies beside them while it goes on, every
 * compiled file is removed at its end, and when it was killed, the next run does that before it believes anything. A run
 * that was at work already looks once more at its end, and claims nothing when such a run came between (T-P6-515, T-P6-472). */

const BUILD = ".lake/build"
const MARKS = ".lake/ts-lean-trusted"
/** Another text after each removal: a run that finds the one of its start knows that none came between. */
const LAST = ".lake/ts-lean-trusted-last"

const codeOf = (error: unknown): string => (error as { readonly code?: string }).code ?? ""

/** Where the number of a process means something: this start of the system, and in it this container. `""` without `/proc`. */
function place(): string {
  try {
    const here = `${readFileSync("/proc/sys/kernel/random/boot_id", "utf8")} ${readlinkSync("/proc/self/ns/pid")}`
    return createHash("sha256").update(here).digest("hex").slice(0, 16)
  } catch {
    return ""
  }
}

/** The name of a mark of this run, and of nothing else. */
const ownName = (): string => `${process.pid}-${place()}-${randomBytes(8).toString("hex")}`

type State = "at work" | "ended" | "unknown"

/** The marks, each with what is known of the process that wrote it. */
function marks(root: string): readonly { readonly name: string; readonly pid: number; readonly state: State }[] {
  let names: readonly string[]
  try {
    names = readdirSync(join(root, MARKS))
  } catch (error) {
    if (codeOf(error) !== "ENOENT") throw error
    return []
  }
  const here = place()
  return names.map((name) => {
    const [, pid = "", there = here] = /^(\d+)-([0-9a-f]*)-/.exec(name) ?? []
    return { name, pid: Number(pid), state: there !== here ? "unknown" : alive(Number(pid)) ? "at work" : "ended" }
  })
}

function alive(pid: number): boolean {
  if (!(pid > 0)) return false
  try {
    return process.kill(pid, 0)
  } catch (error) {
    return codeOf(error) === "EPERM"
  }
}

const remove = (root: string, path: string): void => rmSync(join(root, path), { recursive: true, force: true })

function lastRemoval(root: string): string {
  try {
    return readFileSync(join(root, LAST), "utf8")
  } catch (error) {
    if (codeOf(error) !== "ENOENT") throw error
    return ""
  }
}

/** Every compiled file goes, with its trace. First the folder gets another name, so that no run finds half of it. */
function removeAll(root: string): void {
  const away = `${MARKS}/${ownName()}`
  mkdirSync(join(root, MARKS), { recursive: true })
  writeFileSync(join(root, LAST), randomBytes(16).toString("hex"), "utf8")
  try {
    renameSync(join(root, BUILD), join(root, away))
  } catch (error) {
    if (codeOf(error) !== "ENOENT") throw error
  }
  remove(root, away)
}

/** Removes the compiled files of `root`, if there is one. */
export const emptyKeptLibrary = (root: string | null): void => {
  if (root !== null) removeAll(root)
}

/** The compiled files of a repository, as one run found them. */
export interface KeptLibrary {
  /** What was done before this run could believe them. */
  readonly removed: string | null
  /** Once this run has read them, before it says anything: why it can claim nothing, or `null`. */
  readonly disturbed: () => string | null
}

const inTheWay = (root: string, mark: ReturnType<typeof marks>[number]): string =>
  mark.state === "at work"
    ? `another run with --trust-proof-build (process ${mark.pid}) is at work in ${root}, and the code it builds can change the compiled files there: wait until it has ended`
    : `another run with --trust-proof-build used ${root}, in another container or before the system was started again, and nobody here can tell whether it has ended: the code it builds can change the compiled files there. When it has, remove ${join(root, BUILD)} and then ${join(root, MARKS, mark.name)}`

/** Before a run believes the compiled files of `root`. */
export function settleKeptLibrary(root: string): KeptLibrary | { readonly problem: string } {
  let removed: string | null = null
  for (;;) {
    // Read before the marks: a run that comes in after this is seen by `disturbed`.
    const last = lastRemoval(root)
    const found = marks(root)
    const live = found.find(({ state }) => state !== "ended")
    if (live !== undefined) return { problem: inTheWay(root, live) }
    if (found.length === 0) {
      return {
        removed,
        disturbed: () => (marks(root).length === 0 && lastRemoval(root) === last ? null : `another run with --trust-proof-build was at work in ${root} at the same time, and the code it built could change the compiled files that this run read: nothing is claimed. Run it again once that one has ended`),
      }
    }
    removeAll(root)
    for (const { name } of found) remove(root, `${MARKS}/${name}`)
    removed = `an earlier run with --trust-proof-build did not come to its end: the compiled files of ${root} were removed, and the next build makes them again from the sources`
  }
}

/** Marks the compiled files of `root`, before code of others is built without a wall. What it returns removes them, once
 * every process of the build has ended and all has been read. A `problem` when the mark cannot be written, or when another
 * such run is there already: the code of the one would change what the other reads. With `unread`, several may be there at once: none
 * of them reads what it marks. */
export function giveUpKeptLibrary(root: string, { unread = false }: { readonly unread?: boolean } = {}): (() => void) | { readonly problem: string } {
  const name = `${MARKS}/${ownName()}`
  try {
    mkdirSync(join(root, MARKS), { recursive: true })
    writeFileSync(join(root, name), "", "utf8")
    // On the disk before the code runs: a mark lost with the power would let a change stand.
    for (const path of [name, MARKS]) {
      const fd = openSync(join(root, path), "r")
      try {
        fsyncSync(fd)
      } finally {
        closeSync(fd)
      }
    }
  } catch (error) {
    // Without the mark the next run would believe what the code changes: it can write in a folder below, or give itself the right to.
    if (!["EACCES", "EPERM", "EROFS"].includes(codeOf(error))) throw error
    return { problem: `the mark of a run with --trust-proof-build cannot be written in ${root}/.lake (${codeOf(error)}), and without it a later run would believe compiled files that the code of the proofs changed. Give --root a copy of the repository where you can write` }
  }
  // Both marks are there before either run looks, so two that come together cannot miss each other.
  const other = unread ? undefined : marks(root).find((each) => !name.endsWith(`/${each.name}`) && each.state !== "ended")
  if (other !== undefined) {
    remove(root, name)
    return { problem: inTheWay(root, other) }
  }
  return () => {
    removeAll(root)
    remove(root, name)
  }
}
