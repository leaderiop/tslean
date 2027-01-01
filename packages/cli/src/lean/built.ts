import { readFileSync, statSync } from "node:fs"
import { join, resolve } from "node:path"
import { auditPackages } from "./lakefile.ts"
import { settled } from "./settled.ts"

/** Whether a file that Lake built is still the one that its build made. Lake never looks at the bytes again, so each is held against
 * the trace of its build: the compiled modules (T-P6-615), and a program with what it was linked from (T-P6-636). It is a file of
 * its own because who only starts Lean loads it too. */

/** Where Lake puts what it builds of a package, and the compiled modules in it. */
const BUILD = ".lake/build"
export const BUILT = `${BUILD}/lib/lean`

export const isFile = (path: string): boolean => statSync(path, { throwIfNoEntry: false })?.isFile() === true

/** The factor of the hash below, 0xc6a4a7935bd1e995, in two halves of 32 bits. */
const FACTOR_HIGH = 0xc6a4a793 | 0
const FACTOR_LOW = 0x5bd1e995

/** The upper 32 bits of the product of two numbers of 32 bits without a sign. */
function upperOfProduct(a: number, b: number): number {
  const [aLow, aHigh, bLow, bHigh] = [a & 0xffff, a >>> 16, b & 0xffff, b >>> 16]
  const middle = aHigh * bLow + ((aLow * bLow) >>> 16)
  const other = aLow * bHigh + (middle & 0xffff)
  return (aHigh * bHigh + (middle >>> 16) + (other >>> 16)) | 0
}

/** What Lake calls a file of these bytes in the trace of the build that made it (`Lake.Hash.ofByteArray`): MurmurHash64A with the
 * seed 11, mixed with 1723. It finds damage and stray changes. Whoever wants another file with the same hash can make one.
 *
 * A number of 64 bits is two halves here, `high` and `low`: with `BigInt` the files behind an oracle took three seconds at each start
 * (T-P6-808). `lake-hash.test.ts` has that form and compares the two. */
export function lakeHash(bytes: Uint8Array): string {
  const whole = bytes.length - (bytes.length % 8)
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let high = 0
  let low = 0
  const times = (): void => {
    high = (upperOfProduct(low, FACTOR_LOW) + Math.imul(low, FACTOR_HIGH) + Math.imul(high, FACTOR_LOW)) | 0
    low = Math.imul(low, FACTOR_LOW)
  }
  /** `x ^ (x >> 47)` */
  const turn = (): void => {
    low ^= high >>> 15
  }
  low = bytes.length | 0
  high = Math.floor(bytes.length / 2 ** 32) | 0
  times()
  low ^= 11
  let [hashHigh, hashLow] = [high, low]
  for (let i = 0; i < whole; i += 8) {
    low = view.getInt32(i, true)
    high = view.getInt32(i + 4, true)
    times()
    turn()
    times()
    high ^= hashHigh
    low ^= hashLow
    times()
    hashHigh = high
    hashLow = low
  }
  if (whole < bytes.length) {
    high = 0
    low = 0
    for (let i = whole; i < bytes.length; i++) {
      const at = i - whole
      if (at < 4) low |= bytes[i]! << (8 * at)
      else high |= bytes[i]! << (8 * (at - 4))
    }
    high ^= hashHigh
    low ^= hashLow
    times()
  }
  turn()
  times()
  turn()
  times()
  turn()
  low ^= 1723 ^ FACTOR_LOW
  high ^= FACTOR_HIGH
  times()
  return [high, low].map((half) => (half >>> 0).toString(16).padStart(8, "0")).join("")
}

/** The trace of a build: what it made, and from what. `null` where there is none that can be read. */
function traceOf(path: string): { readonly outputs?: unknown; readonly inputs?: unknown } | null {
  try {
    return JSON.parse(readFileSync(path, "utf8")) as { readonly outputs?: unknown; readonly inputs?: unknown } | null
  } catch {
    return null
  }
}

/** What the build of a module wrote down that it made for Lean to load, or `null`: also where none of it is the `.olean` itself. */
function madeBy(trace: string): readonly string[] | null {
  const made = (traceOf(trace)?.outputs as { readonly o?: unknown } | null | undefined)?.o
  return Array.isArray(made) && made.every((each) => typeof each === "string") && made.some((each) => /^[^.]+\.olean$/.test(each)) ? made : null
}

export interface Altered {
  /** The Lean module, or the program. */
  readonly module: string
  /** The compiled file, and the folder of the build that it lies in. */
  readonly file: string
  readonly folder: string
}

/** The compiled files of `modules`, which Lean loaded in `workspace`, that are not what their build made. Lake never looks at the bytes
 * again: with one of them changed, `lake build` says that all is well, also with `--rehash` (T-P6-615). A module that no package has
 * is for `misplacedModules`. */
export function alteredModules(workspace: string, modules: readonly string[]): readonly Altered[] {
  const packages = auditPackages(workspace).packages.map((each) => resolve(workspace, each))
  return atRest(workspace, () => alteredIn(packages, modules))
}

/** What `look` finds at rest: a build that runs meanwhile has replaced a file and not yet its trace. */
const atRest = (folder: string, look: () => readonly Altered[]): readonly Altered[] => settled(folder, look, (found) => found.map(({ file }) => ({ file, mark: markIn(file) })))

/** A file as it lies there: another one after each time that it was written. */
export function markIn(file: string): string {
  const stat = statSync(file, { bigint: true, throwIfNoEntry: false })
  return stat === undefined ? "gone" : `${stat.ino} ${stat.size} ${stat.ctimeNs}`
}

/** {@link alteredModules} of the packages at `packages`, at one look. */
export function alteredIn(packages: readonly string[], modules: readonly string[]): readonly Altered[] {
  return modules.flatMap((module) => packages.flatMap((dir) => {
    const path = join(dir, BUILT, module.split(".").join("/"))
    if (!isFile(`${path}.olean`)) return []
    const altered = (ending: string): Altered => ({ module, file: `${path}${ending}`, folder: join(dir, BUILD) })
    const made = madeBy(`${path}.trace`)
    if (made === null) return [altered(".olean")]
    // `<hash>.olean`, and of a file that is a `module` two more: `<hash>.olean.server`, `<hash>.olean.private`.
    return made.flatMap((name) => {
      const ending = name.slice(name.indexOf("."))
      return isFile(`${path}${ending}`) && name === `${lakeHash(readFileSync(`${path}${ending}`))}${ending}` ? [] : [altered(ending)]
    })
  }))
}

/** The hash before the ending of a file, as a trace names what it made (`<hash>.o`, `<hash>.c`; a program has no ending). */
const isMade = (path: string, made: unknown): boolean => typeof made === "string" && made.split(".")[0] === lakeHash(readFileSync(path))

/** What the program `name` of the package at `workspace` consists of and is not what its build made: the program, the object files that
 * it was linked from, their C, and the compiled files of those modules, as far as they lie there. One of these that was wrong when the
 * program was linked, and that somebody put right since, is not found: the trace holds the hash that Lake believed. Where there is no
 * program, nothing is said, for nothing will answer. */
export const alteredProgram = (workspace: string, name: string): readonly Altered[] => atRest(workspace, () => programAltered(workspace, name))

function programAltered(workspace: string, name: string): readonly Altered[] {
  const program = join(resolve(workspace), BUILD, "bin", name)
  if (!isFile(program)) return []
  const trace = traceOf(`${program}.trace`)
  // The paths are those of the folder where it was built, which may be another one; what is below `ir` is the same in each.
  const linked = [...new Set([...JSON.stringify(trace?.inputs ?? null).matchAll(/"[^"]*[\\/]ir[\\/]([^"]+?)\.c\.o(\.\w+)?"/g)].map((each) => `${each[1]!.replaceAll(/\\+/g, "/")}\n${each[2] ?? ""}`))].map((each) => each.split("\n"))
  const packages = auditPackages(workspace).packages.map((each) => resolve(workspace, each))
  // A program with a trace in which none of its object files is found was compared with nothing behind it: a new Lake may write another trace.
  const known = linked.some(([path, ending]) => packages.some((dir) => isFile(join(dir, BUILD, "ir", `${path!}.c.o${ending!}`))))
  const own = known && isMade(program, trace?.outputs) ? [] : [{ module: name, file: program, folder: join(resolve(workspace), BUILD) }]
  const parts = packages.flatMap((dir) => linked.flatMap(([path, ending]): Altered[] => {
    const c = join(dir, BUILD, "ir", `${path!}.c`)
    const object = `${c}.o${ending!}`
    const made = (traceOf(join(dir, BUILT, `${path!}.trace`))?.outputs as { readonly c?: unknown } | null | undefined)?.c
    const wrong = [...(isFile(object) && !isMade(object, traceOf(`${object}.trace`)?.outputs) ? [object] : []), ...(isFile(c) && !isMade(c, made) ? [c] : [])]
    return wrong.map((file) => ({ module: path!.split("/").join("."), file, folder: join(dir, BUILD) }))
  }))
  return [...own, ...parts, ...alteredIn(packages, linked.map(([path]) => path!.split("/").join(".")))]
}

/** One line about files that are not what their build made, `so` what may be wrong because of it: `null` where there are none. The whole
 * folder is to be removed, for what was built from such a file fits its own trace. */
export function alteredLine(altered: readonly Altered[], so: string): string | null {
  const first = altered[0]
  if (first === undefined) return null
  const more = altered.length === 1 ? "" : ` (and ${altered.length - 1} more)`
  const folders = [...new Set(altered.map((each) => each.folder))]
  return `${first.file} is not the file that the build of ${first.module} made${more}: ${so}. Lake does not see this and builds nothing again. Remove ${folders.join(" and ")} and run again`
}
