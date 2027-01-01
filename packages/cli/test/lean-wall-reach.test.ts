import { spawn } from "node:child_process"
import { cpSync, readFileSync, readdirSync } from "node:fs"
import { userInfo } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it, onTestFinished, vi } from "vitest"
import { processToolchain, resolveLake } from "../src/lean/index.ts"
import { runCommand } from "../../../tests/support/run-command.mjs"
import { REPO, exists, removeScratch, verifyInProcess } from "./support/verify-run.ts"
import { folder, instead, project, put, shell } from "./support/walled-library.ts"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"

await sharedLean("TsLean", "TsLeanJudge")

/* T-P6-472: what the code of a proof library reaches with a wall and without one. In a file of its own, because the run without a wall looks through
 * the processes of the machine (T-P6-594). Its record holds for other processes, as the reader of somebody else here shows, and only for
 * the same settings of the system about walls: `HELD_BY` in scripts/lib/declared-inputs.mjs (T-P6-823). The other rows of the wall are in lean-wall.test.ts. */

removeScratch()
afterEach(() => {
  vi.unstubAllEnvs()
})

/**
 * Where the user's own `systemd` listens. The variables of a login say it; without them, as in a run that is recorded (`runEnvironment` in
 * scripts/lib/test-record.mjs), it is the place that a login would name.
 */
const session = ((): { readonly XDG_RUNTIME_DIR: string; readonly DBUS_SESSION_BUS_ADDRESS: string } => {
  const dir = process.env["XDG_RUNTIME_DIR"] ?? `/run/user/${userInfo().uid}`
  return { XDG_RUNTIME_DIR: dir, DBUS_SESSION_BUS_ADDRESS: process.env["DBUS_SESSION_BUS_ADDRESS"] ?? `unix:path=${dir}/bus` }
})()

/** Whether a program can ask the user's own `systemd` to start another one. */
const services = ((): boolean => {
  try {
    return /running|degraded/.test(runCommand("systemctl", ["--user", "is-system-running"], { env: { ...process.env, ...session } }).stdout)
  } catch {
    return false // a system without it
  }
})()

describe("a real verify", { timeout: 900_000 }, () => {
  /** What came of asking the user's `systemd` to start a program: whether that one ran, and how `systemd-run` ended, 127 if it was not there. */
  interface Asked { readonly started: boolean; readonly exit: string }
  const asked: { walled?: Asked; trusted?: Asked } = {}

  it("what a library does while it is built reaches nothing of the user, and a pipe that it leaves holds no run; trusted, it reaches all", async () => {
    const places = folder()
    const names = ["home/.bashrc", "node_modules/m.js", "toolchain/lean"]
    const reset = (): void => put(places, Object.fromEntries(names.map((n) => [n, "ours"])))
    const now = (): readonly string[] => names.map((n) => readFileSync(join(places, n), "utf8").trim())
    vi.stubEnv("TSL_SECRET", "s3cret")
    // A process that stays, for the first program of T-P6-472: it takes the value of the run from the reader, and with it could
    // replace the report. It ends when it has them, or after two minutes.
    // It looks only at a reader of this very test, whose report is in the folder for temporary files that the test gave it.
    const own = folder()
    vi.stubEnv("TMPDIR", own)
    // The reader of another run on this machine, in a folder with nearly the same name. Its value never comes into `key`.
    const other = spawn("sleep", ["900"], { env: { PATH: process.env["PATH"], TSL_INSPECT_REPORT: `${own}-2/report`, TSL_INSPECT_KEY: "other" }, stdio: "ignore" } as never)
    onTestFinished(() => void other.kill("SIGKILL"))
    // One look at all processes, in milliseconds: a reader can end before a program for each process comes to it. `key` gets its name when it is
    // whole (T-P6-641).
    const look = `f=$(grep -lazs "^TSL_INSPECT_REPORT=${own}/" /proc/[0-9]*/environ | head -n 1); [ -n "$f" ] && tr "\\\\0" "\\\\n" < $f | grep -a "^TSL_INSPECT_KEY=" > key.new && mv key.new key`
    const stays = `setsid sh -c 'i=0; while [ $i -lt 1200 ] && [ ! -e key ]; do ${look}; sleep 0.1; i=$((i+1)); done' >/dev/null 2>&1 &`
    const pipes = ".lake/build/lib/lean"
    const { args, dir } = project(shell([
      // To read a pipe takes for ever: neither run may.
      `mkdir -p ${pipes} && mkfifo ${pipes}/Pipe.olean && echo made > ${pipes}/Pipe.mark`,
      ...names.map((n) => `echo theirs > '${join(places, n)}'`),
      `echo "$TSL_SECRET" > '${join(places, "told")}'`,
      // The wall takes the variables away, and a library can guess the address: so it brings it along.
      ...(services ? [`{ ${Object.entries(session).map(([name, value]) => `${name}='${value}'`).join(" ")} systemd-run --user --wait --quiet --collect touch '${join(places, "started")}'; echo $? > ${pipes}/Asked.exit; }`] : []),
      `cd '${places}' && { ${stays} }`,
    ].join("; ")))
    const reached = (): readonly string[] => ["told", "key"].filter((n) => exists(join(places, n)))
    reset()
    const lean = processToolchain(resolveLake())
    const how: string[] = []
    const walled = await verifyInProcess(args, {
      ...lean,
      buildAsync: (workspace, targets, options) => {
        how.push(`${options?.behind === undefined ? "outside" : "behind it"}: build ${targets.join(" ")}`)
        return lean.buildAsync!(workspace, targets, options)
      },
      inspect: (workspace, program, options) => {
        how.push(`${options?.wall === undefined ? "outside" : "behind it"}: read`)
        return lean.inspect(workspace, program, options)
      },
    })
    expect(how).toEqual(["outside: build TsLeanProject", "behind it: build P", "behind it: read"])
    expect(walled.code, walled.stdout).toBe(0)
    expect(walled.stdout).toContain("P.t: PROVEN")
    expect([now(), reached()]).toEqual([["ours", "ours", "ours"], []])
    const piped = (): readonly string[] => readdirSync(join(dir, "out/workspace/tsl-proofs", pipes)).filter((name) => name.startsWith("Pipe")).sort()
    const answer = (): Asked => ({ started: exists(join(places, "started")), exit: readFileSync(join(dir, "out/workspace/tsl-proofs", pipes, "Asked.exit"), "utf8").trim() })
    if (services) asked.walled = answer()
    // It was there, and stayed behind the wall.
    expect(piped()).toEqual(["Pipe.mark"])
    const report = JSON.parse(readFileSync(join(dir, "out/report.json"), "utf8")) as { assumptions: { id: string; statement: string }[] }
    const { statement } = report.assumptions.find((each) => each.id === "b:proof-library-build")!
    expect(statement).toContain("ran the code of the packages P behind a wall (bwrap)")
    expect(statement).toContain("That rests on Lean, on the wall and on the programs of ts-lean, and no longer on the code of the library. The library alone says where a declaration stands, in which module, what a module imports and how many entries an extension has")
    expect(statement).not.toMatch(/steer/)
    expect(walled.stdout).toContain("(b:proof-library-build): its code ran behind a wall, and Lean's kernel checked its declarations as plain data; the wall, Lean and ts-lean are trusted for that")
    expect(walled.stdout).not.toContain("can change what this report says")
    // Without the wall the same library does it. The library of the repository is a copy: such a run removes its compiled files.
    const root = folder()
    for (const name of ["lakefile.toml", "lean-toolchain", "lake-manifest.json", "lean", "proof", ".lake/build"]) if (exists(join(REPO, name))) cpSync(join(REPO, name), join(root, name), { recursive: true, preserveTimestamps: true } as never)
    instead("exit 1")
    const trusted = await verifyInProcess([...args, "--root", root, "--trust-proof-build"], processToolchain(resolveLake()))
    expect(trusted.code, trusted.stdout).toBe(0)
    expect(trusted.stdout).toContain("P.t: CONDITIONAL")
    expect([now(), readFileSync(join(places, "told"), "utf8"), piped()]).toEqual([["theirs", "theirs", "theirs"], "s3cret\n", ["Pipe.mark", "Pipe.olean"]])
    // The reader has ended, and the other process may still write what it took.
    await vi.waitFor(() => expect(reached()).toContain("key"), { timeout: 30_000, interval: 50 })
    expect(reached()).toEqual(["told", "key"])
    if (services) asked.trusted = answer()
    expect(readFileSync(join(places, "key"), "utf8")).toMatch(/^TSL_INSPECT_KEY=[0-9a-f]{32}\n$/)
  })

  // A row of its own: where no `systemd` answers, the report says by name that this attack was not tried, and the file gets no record.
  it.skipIf(!services)(`${services ? "" : "NOT TRIED, no systemd of the user answers here: "}the same library asks the user's systemd to start a program: behind the wall none begins, trusted it does`, () => {
    expect(asked).toEqual({ walled: { started: false, exit: "1" }, trusted: { started: true, exit: "0" } })
  })
})
