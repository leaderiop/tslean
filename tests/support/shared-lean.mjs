import { spawn } from "node:child_process"
import { writeSync } from "node:fs"
import path from "node:path"
import { boundedToolchain, resolveLake } from "../../packages/cli/src/lean/start.ts"

/**
 * Builds `targets` in the Lean folder of the worktree before the rows of a test file begin (T-P6-760). To be awaited at the top of a file whose
 * rows build there: `await sharedLean("tsl-oracle")`.
 *
 * All the tests and checks of a worktree build in one folder, one after the other (packages/cli/src/lean/build-lock.ts). A row whose target was
 * not built yet waited for a build of somebody else in its own time limit, and was red when that took long. No row has begun while a file is
 * loaded, so nothing pays for the wait here. The build itself has its limit, and one that fails says why. Then the rows find it built, and
 * such a build waits for nobody.
 */
export async function sharedLean(...targets) {
  if (!startsNoLean()) await builtIn(REPO, targets.flatMap(withCarrier), BUILD_MS)
}

/** Who judges a library reads it with this program too (T-P6-474). */
const withCarrier = (target) => (target === "TsLeanJudge" ? [target, "tsl-carry"] : [target])

/**
 * The same, only when somebody builds there at this moment: for the files whose rows ask Lean only when no answer is kept (`lean-probe.ts`).
 * Most of them build nothing, and would now build the library in a worktree that does not have it.
 */
export async function sharedLeanIfBusy(...targets) {
  if (!startsNoLean() && (await isLocked(REPO))) await builtIn(REPO, targets, BUILD_MS)
}

const REPO = path.resolve(import.meta.dirname, "../..")
/** The time that `ts-lean drt` gives the build of the oracle, the longest of these builds. */
const BUILD_MS = 900_000
const SAY_MS = 10_000
/** The mutation run starts no Lean (`LEAN_PROBE_ENV` of lean-probe.ts). */
const startsNoLean = () => process.env.TSL_LEAN_PROBE === "skip"

/** `limitMs` is for the build. The waits before it have none, and say every 10 s what they are. */
export async function builtIn(folder, targets, limitMs) {
  const lean = boundedToolchain(resolveLake(), { timeoutMs: limitMs })
  const isBuilt = async () => (await lean.buildAsync(folder, ["--no-build", ...targets])).exit === 0
  if (await isBuilt()) return
  const say = setInterval(() => writeSync(2, `shared-lean: ${targets.join(" ")} waits for another build in ${folder}, before the rows and not in their time\n`), SAY_MS)
  // Straight to the error output: vitest shows nothing that `console` gets while a file is loaded.
  let turn = null
  try {
    // One test file at a time goes on from here: else all of them begin when the build that they wait for ends, and then wait for each other in the limit.
    turn = await locked(path.join(folder, "lean-toolchain"))
    if (await isBuilt()) return
    ;(await locked(folder)).free()
    clearInterval(say)
    const { exit, diagnostics, lines } = await lean.buildAsync(folder, targets)
    if (exit !== 0) throw new Error(`lake build ${targets.join(" ")} in ${folder} ended with ${exit}:\n${[...diagnostics.map((d) => `${d.severity}: ${d.file}:${d.line}:${d.column}: ${d.message}`), ...lines].join("\n")}`)
  } finally {
    clearInterval(say)
    turn?.free()
  }
}

/** Waits for the lock on `file` and holds it until `free`, or until this process is gone. Without a `flock` that works there is no lock, for a build neither. */
function locked(file) {
  return new Promise((resolve) => {
    const child = spawn("flock", ["--no-fork", file, "sh", "-c", "echo; exec cat"], { stdio: ["pipe", "pipe", "ignore"] })
    const held = { free: () => child.stdin.destroy() }
    child.stdin.on("error", () => {})
    child.stdout.once("data", () => resolve(held))
    child.on("error", () => resolve(held))
    child.on("close", () => resolve(held))
  })
}

const isLocked = (folder) =>
  new Promise((resolve) => {
    const child = spawn("flock", ["--nonblock", "--conflict-exit-code", "75", folder, "true"], { stdio: "ignore" })
    child.on("error", () => resolve(false))
    child.on("close", (code) => resolve(code === 75))
  })
