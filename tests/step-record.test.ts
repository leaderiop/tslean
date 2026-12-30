/**
 * T-P6-118: a slow check-step whose inputs did not change since a green run is not repeated (scripts/lib/step-record.mjs).
 *
 * The unit part works on a scratch repository and a scratch record directory; the runner part drives the real
 * run-check.mjs in a scratch directory whose only check-step is a stand-in; the last part checks what the real steps declare.
 */
import { spawn, spawnSync } from "node:child_process"
import { chmodSync, cpSync, existsSync, globSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest"
import { MAX_AGE_MS, freshReason, openRecord, recordDirectory, stepHash } from "../scripts/lib/step-record.mjs"

const ROOT = process.cwd()
const scratch = mkdtempSync(path.join(os.tmpdir(), "tsl-step-record-"))
afterAll(() => rmSync(scratch, { recursive: true, force: true }))

let root: string
let cache: string
let env: Record<string, string | undefined>
let count = 0

const put = (file: string, text: string, base = root): string => {
  const full = path.join(base, file)
  mkdirSync(path.dirname(full), { recursive: true })
  writeFileSync(full, text)
  return full
}
/** An executable that prints `line`, in place of a tool. */
const stub = (file: string, line: string): string => {
  const full = put(file, `#!/bin/sh\necho '${line}'\n`)
  chmodSync(full, 0o755)
  return full
}
/** A lake in `dir`, and the `lean` beside it, which says the version. */
const compiler = (dir: string, line: string): string => {
  stub(`${dir}/lean`, line)
  return stub(`${dir}/lake-stub`, "lake")
}

// The roots of these tests are no repositories, wherever the folder of temporary files is: git does not look for one above them.
const ceiling = process.env.GIT_CEILING_DIRECTORIES
process.env.GIT_CEILING_DIRECTORIES = path.dirname(scratch)
afterAll(() => {
  if (ceiling === undefined) delete process.env.GIT_CEILING_DIRECTORIES
  else process.env.GIT_CEILING_DIRECTORIES = ceiling
})

beforeEach(() => {
  root = path.join(scratch, `repo-${count++}`)
  cache = `${root}-cache`
  put("src/a.ts", "a")
  put("src/deep/b.ts", "b")
  put("fixture.json", "{}")
  put("installed/node_modules/lib/index.js", "lib")
  symlinkSync("lib", path.join(root, "installed/node_modules/alias"))
  symlinkSync("../fixture.json", path.join(root, "src/link.json"))
  put("steps/51-slow.mjs", "export const title = 'slow'")
  stub("bin/git", "git version 1")
  env = { XDG_CACHE_HOME: cache, PATH: `${path.join(root, "bin")}:${process.env.PATH}`, TSL_LAKE: compiler("bin", "Lean (version 1)") }
})

type Inputs = Record<string, unknown>
const INPUTS: Inputs = { files: ["src", "fixture.json", "installed/*"], optional: ["lakefile.lean"], tools: ["lean", "git"], values: { seed: 1 } }
const step = (inputs: unknown = INPUTS) => ({ file: "51-slow.mjs", path: path.join(root, "steps/51-slow.mjs"), inputs })
const open = (options: Record<string, unknown> = {}, inputs: unknown = INPUTS) => openRecord(step(inputs), { root, env, ...options })
const green = () => {
  const first = open()
  expect(first).toMatchObject({ reused: null, note: null })
  first.settle(true)
}
const recordsOf = (dir = path.join(cache, "tslean", "check-steps")) => (existsSync(dir) ? readdirSync(dir) : [])

describe("a green result is reused while every input is the same", () => {
  it("answers the second time, with the hash and the time of the record", () => {
    const at = Date.UTC(2026, 11, 24)
    const first = open({ now: () => at })
    expect(first.reused).toBeNull()
    first.settle(true)
    const again = open({ now: () => at + 1000 })
    expect(again.reused).toEqual({ hash: stepHash(step(), { root, env }), recordedAt: "2026-12-24T00:00:00.000Z" })
  })

  it("answers in another worktree with the same content", () => {
    green()
    const other = `${root}-other`
    cpSync(root, other, { recursive: true, verbatimSymlinks: true })
    const moved = openRecord({ ...step(), path: path.join(other, "steps/51-slow.mjs") }, { root: other, env })
    expect(moved.reused).not.toBeNull()
  })

  /** A worktree at `at` with one launcher, as pnpm writes it for the worktree `leads`, changed by `edit`; its hash. */
  const launched = (at: string, { leads = at, edit = (text: string) => text, file = "node_modules/.bin/tsc" } = {}): string => {
    const below = (dir: string) => `${leads}/node_modules/.pnpm/typescript@7${dir}`
    const paths = `${below("/node_modules/typescript/node_modules")}:${below("/node_modules")}`
    const text = `#!/bin/sh\nif [ -z "$NODE_PATH" ]; then\n  export NODE_PATH="${paths}"\nelse\n  export NODE_PATH="${paths}:$NODE_PATH"\nfi\nexec node "$basedir/../typescript/bin/tsc" "$@"\n`
    chmodSync(put(file, edit(text), at), 0o755)
    // The whole directory is declared, as packages/*/node_modules is, and the file by its name, as node_modules/.bin/tsc is.
    return stepHash(step({ files: [file.split("/")[0], file] }), { root: at, env })
  }

  it("answers in another worktree, whose path pnpm wrote into its launchers", () => {
    const one = launched(`${root}/tslean`)
    // The second root begins with the first, and the last is not ASCII.
    for (const other of ["tslean-pro", "elsewhere/x", "t\u00e9l\u00e9"]) expect(launched(`${root}/${other}`), other).toBe(one)
    expect(launched(`${root}/a`, { file: "front/node_modules/.bin/tsc" })).toBe(launched(`${root}/b`, { file: "front/node_modules/.bin/tsc" }))
  })

  const OTHER_LAUNCHERS: Record<string, (at: string) => string> = {
    "changed in its command": (at) => launched(at, { edit: (text) => text.replace("bin/tsc", "bin/tsc2") }),
    "changed in a path below the root": (at) => launched(at, { edit: (text) => text.replace("typescript@7", "typescript@8") }),
    "that leads into another worktree": (at) => launched(at, { leads: `${root}/other` }),
    "with one of its paths in another worktree": (at) => launched(at, { edit: (text) => text.replace(`:${at}/`, `:${root}/other/`) }),
    "changed at the end of a path": (at) => launched(at, { edit: (text) => text.replaceAll("typescript/node_modules:", "typescript/node_modules2:") }),
    "with its paths in another order": (at) => launched(at, { edit: (text) => text.replaceAll(/NODE_PATH="([^:"]+):([^:"]+)/g, 'NODE_PATH="$2:$1') }),
    "with a path twice": (at) => launched(at, { edit: (text) => text.replaceAll(/NODE_PATH="([^:"]+)/g, 'NODE_PATH="$1:$1') }),
    "with its paths at the top of the file system": (at) => launched(at, { leads: "" }),
  }
  it.each(Object.keys(OTHER_LAUNCHERS))("but not to a launcher %s", (name) => {
    const at = `${root}/tslean`
    const own = launched(at)
    expect(OTHER_LAUNCHERS[name]!(at)).not.toBe(own)
  })

  /** Launchers that hold the root where it is not the worktree's own path: they differ from the own one, and between two worktrees. */
  const NOT_OWN: Record<string, (at: string) => string> = {
    "that leads into a worktree whose path begins with this one": (at) => launched(at, { leads: `${at}-pro` }),
    "that leads to a copy whose path ends with this one": (at) => launched(at, { leads: `/backup${at}` }),
    "that leaves the worktree by ..": (at) => launched(at, { leads: `${at}/../other` }),
    "with the root outside NODE_PATH": (at) => launched(at, { edit: (text) => `${text}# ${at}/x\n` }),
    "of another directory than node_modules/.bin": (at) => launched(at, { file: "node_modules/bin/tsc" }),
    "deeper in a .bin": (at) => launched(at, { file: "node_modules/.bin/deep/tsc" }),
    "in a .bin that is not below node_modules": (at) => launched(at, { file: "src/.bin/tsc" }),
    "in a .bin below a longer name": (at) => launched(at, { file: "src/my_node_modules/.bin/tsc" }),
  }
  it.each(Object.keys(NOT_OWN))("nor to a launcher %s", (name) => {
    const [one, two] = [`${root}/one`, `${root}/two`]
    const hashes = [NOT_OWN[name]!(one), NOT_OWN[name]!(two), launched(`${root}/own`)]
    expect(new Set(hashes).size).toBe(3)
  })

  it("nor to a launcher copied from another worktree: the same bytes, and only there the path is its own", () => {
    expect(launched(`${root}/two`, { leads: `${root}/one` })).not.toBe(launched(`${root}/one`))
  })

  it("two launchers that differ in one part have two hashes: the place before the root, or a byte that is not UTF-8", () => {
    const at = `${root}/tslean`
    expect(launched(at, { leads: `/backup-1${at}` })).not.toBe(launched(at, { leads: `/backup-2${at}` }))
    const bytes = [0xfe, 0xff].map((byte) => {
      writeFileSync(path.join(at, "node_modules/.bin/tsc"), Buffer.from([byte]))
      return stepHash(step({ files: ["node_modules"] }), { root: at, env })
    })
    expect(bytes[0]).not.toBe(bytes[1])
  })

  it("nor to a launcher that holds the text which stands for the root: it has no hash", () => {
    expect(() => launched(`${root}/one`, { leads: "<the root of the worktree>" })).toThrow(/stands for the root/)
  })

  it("does not depend on the time of a file, or on how the check is scheduled", () => {
    green()
    utimesSync(path.join(root, "src/a.ts"), new Date(0), new Date(0))
    Object.assign(env, {
      TSL_CHECK_PROFILE: "ci", TSL_CHECK_SLOT_HELD: "1", TSL_HEAVY_TOKEN: "x", TSL_VITEST_WORKERS: "8", TSL_PARTIAL_OK: "1", TSL_CHECK_TRACKERS: "1",
      TSL_SLOTS: "1", TSL_SLOT_DIR: "/x", TSL_CHECK_JOBS: "2", TSL_MIN_FREE_GB: "1", TSL_CHECK_STEPS_DIR: "x", TSL_LEAN_PROBE_CACHE: "off", TSL_CHECK_FRESH: "", TSL_KNOWN_FAILURES_FILE: "x", TMPDIR: "/elsewhere", PWD: "/x",
    })
    expect(open().reused).not.toBeNull()
  })

  it("inputs may be a function of the root and the environment", () => {
    const inputs = (given: { root: string; env: Record<string, string> }) => ({ files: ["src"], values: { of: [given.root === root, given.env.OTHER ?? null] } })
    open({}, inputs).settle(true)
    expect(open({}, inputs).reused).not.toBeNull()
    env.OTHER = "1"
    expect(open({}, inputs).reused).toBeNull()
  })
})

describe("a change of one input runs the step", () => {
  const CHANGES: Record<string, () => unknown> = {
    "a source file": () => put("src/a.ts", "A"),
    "a source file deep in a declared directory": () => put("src/deep/b.ts", "B"),
    "a file added to a declared directory": () => put("src/deep/c.ts", ""),
    "an empty directory added": () => mkdirSync(path.join(root, "src/empty")),
    "a file removed": () => rmSync(path.join(root, "src/deep/b.ts")),
    "a file renamed": () => renameSync(path.join(root, "src/a.ts"), path.join(root, "src/z.ts")),
    "a file renamed in its place": () => renameSync(path.join(root, "src/a.ts"), path.join(root, "src/aa.ts")),
    "two files with their contents exchanged": () => { put("src/a.ts", "b"); put("src/deep/b.ts", "a") },
    "a file made executable": () => chmodSync(path.join(root, "src/a.ts"), 0o755),
    "a fixture": () => put("fixture.json", "[]"),
    "a second match of a glob": () => put("installed/other", ""),
    "an installed package": () => put("installed/node_modules/lib/index.js", "LIB"),
    "where a link leads": () => {
      rmSync(path.join(root, "installed/node_modules/alias"))
      symlinkSync("./lib", path.join(root, "installed/node_modules/alias"))
    },
    "an optional file that appears": () => put("lakefile.lean", ""),
    "the script of the step": () => put("steps/51-slow.mjs", "export const title = 'slower'"),
    "the version of Lean": () => compiler("bin", "Lean (version 2)"),
    "the version of another tool": () => stub("bin/git", "git version 2"),
    "a value": () => { INPUTS_CHANGED.values = { seed: 2 } },
  }
  let INPUTS_CHANGED: Inputs
  beforeEach(() => { INPUTS_CHANGED = { ...INPUTS } })

  it.each(Object.keys(CHANGES))("%s", (name) => {
    green()
    CHANGES[name]!()
    expect(open({}, INPUTS_CHANGED)).toMatchObject({ reused: null, note: null })
  })

  it("the target of a link, which is outside the declared directory", () => {
    const inputs = { files: ["src"] }
    open({}, inputs).settle(true)
    expect(open({}, inputs).reused).not.toBeNull()
    put("fixture.json", "[]")
    expect(open({}, inputs).reused).toBeNull()
  })

  it("the content of an optional file that exists", () => {
    put("lakefile.lean", "one")
    green()
    put("lakefile.lean", "two")
    expect(open()).toMatchObject({ reused: null, note: null })
  })

  it("the variable TSL_LAKE, also when the other Lean says the same version", () => {
    green()
    env.TSL_LAKE = compiler("other", "Lean (version 1)")
    expect(open()).toMatchObject({ reused: null, note: null })
  })

  it.each(["TSL_LAKE_TIMEOUT_MS", "QADI_ROOT", "NODE_OPTIONS", "LEAN_PATH", "LAKE_HOME", "ELAN_TOOLCHAIN", "LD_PRELOAD", "GIT_DIR", "GODEBUG", "UV_X", "Z3_X", "LC_ALL", "LANG", "TZ", "CI"])("the variable %s, set and changed", (name) => {
    green()
    env[name] = name === "TZ" ? "UTC" : "0"
    const second = open()
    expect(second).toMatchObject({ reused: null, note: null })
    second.settle(true)
    expect(open().reused).not.toBeNull()
    env[name] = name === "TZ" ? "Asia/Tokyo" : "1"
    expect(open().reused).toBeNull()
  })

  it.each(["version", "platform", "arch", "execPath"] as const)("the Node that runs: %s", (name) => {
    const before = stepHash(step(), { root, env })
    const own = Object.getOwnPropertyDescriptor(process, name)!
    Object.defineProperty(process, name, { ...own, value: name === "execPath" ? path.join(root, "fixture.json") : "other" })
    try {
      expect(stepHash(step(), { root, env })).not.toBe(before)
    } finally {
      Object.defineProperty(process, name, own)
    }
    expect(stepHash(step(), { root, env })).toBe(before)
  })

  it("the Node that runs, replaced at the same place by one of the same size", () => {
    const own = Object.getOwnPropertyDescriptor(process, "execPath")!
    const program = put("node", "one")
    Object.defineProperty(process, "execPath", { ...own, value: program })
    try {
      const before = stepHash(step(), { root, env })
      expect(stepHash(step(), { root, env })).toBe(before)
      writeFileSync(program, "two")
      expect(stepHash(step(), { root, env })).not.toBe(before)
    } finally {
      Object.defineProperty(process, "execPath", own)
    }
  })

  it("the time zone of the machine, when TZ does not set one", () => {
    const real = new Intl.DateTimeFormat().resolvedOptions()
    const hashes = ["UTC", "Asia/Tokyo"].map((timeZone) => {
      const zone = vi.spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions").mockReturnValue({ ...real, timeZone })
      try {
        return stepHash(step(), { root, env })
      } finally {
        zone.mockRestore()
      }
    })
    expect(hashes[0]).not.toBe(hashes[1])
  })

  it("the code that makes the hash", async () => {
    symlinkSync(path.join(ROOT, "packages"), path.join(root, "packages"))
    const source = readFileSync("scripts/lib/step-record.mjs", "utf8")
    const marks = readFileSync("scripts/lib/marks.mjs", "utf8")
    const hashes = []
    for (const [name, text, other] of [["one", source, marks], ["two", source, marks], ["three", `${source}// changed\n`, marks], ["four", source, `${marks}// changed\n`]] as const) {
      put(`scripts/${name}/marks.mjs`, other)
      const copy = (await import(put(`scripts/${name}/step-record.mjs`, text))) as { stepHash: typeof stepHash }
      hashes.push(copy.stepHash(step(), { root, env }))
    }
    expect(hashes[1]).toBe(hashes[0])
    expect(new Set(hashes).size).toBe(3)
  })

  it("another step with the same inputs", () => {
    green()
    expect(stepHash({ ...step(), file: "52-slow.mjs" }, { root, env })).not.toBe(stepHash(step(), { root, env }))
    expect(openRecord({ ...step(), file: "52-slow.mjs" }, { root, env }).reused).toBeNull()
  })
})

describe("an unknown input runs the step and records nothing", () => {
  const UNKNOWN: Record<string, [inputs: () => unknown, note: RegExp]> = {
    "a declared path that does not exist": [() => ({ files: ["src", "gone"] }), /gone does not exist/],
    "no files": [() => ({ files: [] }), /declares no files/],
    "files left out": [() => ({ tools: ["git"] }), /declares no files/],
    "a kind of input that is not known": [() => ({ files: ["src"], dirs: ["x"] }), /unknown kind of input: dirs/],
    "a tool that is not known": [() => ({ files: ["src"], tools: ["constructor"] }), /unknown tool constructor/],
    "a function that cannot say": [() => () => { throw new Error("no checkout") }, /no checkout/],
    "a link to a directory": [() => { symlinkSync("..", path.join(root, "src/up")); return { files: ["src"] } }, /src\/up is a link to a directory/],
    "a pipe": [() => { spawnSync("mkfifo", [path.join(root, "src/pipe")]); return { files: ["src"] } }, /src\/pipe is not a file/],
    "a file that cannot be read": [() => { chmodSync(path.join(root, "src/a.ts"), 0); return { files: ["src"] } }, /EACCES/],
    "a tool that fails": [() => { put("bin/git", "#!/bin/sh\necho 'git version 1'\nexit 1\n"); return { files: ["src"], tools: ["git"] } }, /git --version does not answer/],
    "a tool that says nothing": [() => { put("bin/git", "#!/bin/sh\n"); return { files: ["src"], tools: ["git"] } }, /git --version does not answer/],
    "a Lean that is not there": [() => { env.TSL_LAKE = "/nowhere/lake"; return { files: ["src"], tools: ["lean"] } }, /lake/],
  }
  it.each(Object.keys(UNKNOWN))("%s", (name) => {
    const [inputs, note] = UNKNOWN[name]!
    const given = inputs()
    const first = open({}, given)
    expect(first.reused).toBeNull()
    expect(first.note).toMatch(note)
    first.settle(true)
    expect(recordsOf()).toEqual([])
  })

  it("a step that declares nothing", () => {
    const first = open({}, null)
    expect(first.note).not.toBeNull()
    const none = openRecord({ ...step(), inputs: undefined }, { root, env })
    expect(none).toMatchObject({ reused: null, note: null })
    none.settle(true)
    expect(recordsOf()).toEqual([])
  })
})

describe("only a green run of the same inputs is recorded", () => {
  it("a red step leaves no record", () => {
    open().settle(false)
    expect(recordsOf()).toEqual([])
    expect(open().reused).toBeNull()
  })

  it("a red step drops the record of the same inputs", () => {
    green()
    open({ read: false }).settle(false)
    expect(open().reused).toBeNull()
  })

  it("an input edited while the step ran", () => {
    const first = open()
    put("src/a.ts", "edited")
    first.settle(true)
    expect(recordsOf()).toEqual([])
  })

  it("an input removed while the step ran", () => {
    const first = open()
    rmSync(path.join(root, "fixture.json"))
    first.settle(true)
    expect(recordsOf()).toEqual([])
  })

  it("a directory that cannot be written keeps nothing and does not fail the step", () => {
    writeFileSync(cache, "a file")
    open().settle(true)
    expect(open().reused).toBeNull()
  })
})

describe("a record is used only as it was written", () => {
  const file = () => path.join(cache, "tslean", "check-steps", recordsOf()[0]!)
  const edit = (change: (record: Record<string, unknown>) => unknown) => writeFileSync(file(), JSON.stringify(change(JSON.parse(readFileSync(file(), "utf8")))))

  it("damaged, or with another time", () => {
    green()
    edit((r) => ({ ...r, recordedAt: new Date(Date.now() - 1000).toISOString() }))
    expect(open().reused).toBeNull()
    writeFileSync(file(), "{")
    expect(open().reused).toBeNull()
  })

  it("copied to the hash of other inputs", () => {
    green()
    const from = file()
    put("src/a.ts", "a fault")
    cpSync(from, path.join(path.dirname(from), `${stepHash(step(), { root, env })}.json`))
    expect(open().reused).toBeNull()
  })

  it("for seven days, and never from the future", () => {
    const at = Date.now()
    open({ now: () => at }).settle(true)
    expect(open({ now: () => at + MAX_AGE_MS }).reused).not.toBeNull()
    expect(open({ now: () => at + MAX_AGE_MS + 1 }).reused).toBeNull()
    expect(open({ now: () => at - 1 }).reused).toBeNull()
  })

  it("records out of date are dropped at the next one, the others stay", () => {
    green()
    const old = path.join(path.dirname(file()), "old.json")
    const recent = path.join(path.dirname(file()), "recent.json")
    // Ages by the times of files: this process may have another date.
    const now = statSync(file()).mtimeMs
    for (const [name, age] of [[old, MAX_AGE_MS + 60_000], [recent, MAX_AGE_MS - 60_000]] as const) {
      writeFileSync(name, "{}")
      utimesSync(name, new Date(now - age), new Date(now - age))
    }
    put("src/a.ts", "next")
    open().settle(true)
    expect([existsSync(old), existsSync(recent), recordsOf().length]).toEqual([false, true, 3])
  })

  it("a new record drops no other one because the clock of the process is not that of the files (T-P6-622)", () => {
    for (const ahead of [2 * MAX_AGE_MS, -2 * MAX_AGE_MS]) {
      const now = () => Date.now() + ahead
      put("src/a.ts", `first ${ahead}`)
      open({ now }).settle(true)
      put("src/a.ts", `second ${ahead}`)
      open({ now }).settle(true)
      expect(open({ now }).reused).not.toBeNull()
      put("src/a.ts", `first ${ahead}`)
      expect(open({ now }).reused).not.toBeNull()
    }
  })
})

describe("the switch", () => {
  it("GitHub CI, the local profile and TSL_CHECK_FRESH=1 reuse nothing", () => {
    green()
    for (const [name, value] of [["GITHUB_ACTIONS", "true"], ["GITHUB_ACTIONS", "1"], ["TSL_CHECK_PROFILE", "local"], ["TSL_CHECK_FRESH", "1"]] as const) {
      const run = openRecord(step(), { root, env: { ...env, [name]: value } })
      expect(run.reused, name).toBeNull()
      run.settle(true)
    }
    const run = open({ read: false })
    expect(run.reused).toBeNull()
    run.settle(true)
    expect(open().reused).not.toBeNull()
  })

  it("says why, and refuses another value of TSL_CHECK_FRESH", () => {
    expect(freshReason({})).toBeNull()
    expect(freshReason({ TSL_CHECK_FRESH: "", TSL_CHECK_PROFILE: "ci" })).toBeNull()
    expect(freshReason({ GITHUB_ACTIONS: "true", TSL_CHECK_PROFILE: "ci" })).toBe("GitHub CI")
    expect(freshReason({ TSL_CHECK_PROFILE: "local" })).toBe("TSL_CHECK_PROFILE=local")
    expect(freshReason({ TSL_CHECK_FRESH: "1" })).toBe("TSL_CHECK_FRESH=1")
    for (const value of ["0", "true"]) expect(() => freshReason({ TSL_CHECK_FRESH: value })).toThrow(/TSL_CHECK_FRESH must be "1" or unset/)
  })

  it("keeps its records outside the worktrees, and none on GitHub CI", () => {
    expect(recordDirectory({ XDG_CACHE_HOME: "/c", HOME: "/h" })).toBe("/c/tslean/check-steps")
    expect(recordDirectory({ XDG_CACHE_HOME: "relative", HOME: "/h" })).toBe("/h/.cache/tslean/check-steps")
    expect(recordDirectory({ HOME: "/h" })).toBe("/h/.cache/tslean/check-steps")
    expect(recordDirectory({})).toBeNull()
    expect(recordDirectory({ HOME: "/h", GITHUB_ACTIONS: "true" })).toBeNull()
  })
})

describe("two runs at once (T-P6-589)", () => {
  it.each([
    ["began before a forced one that still runs leaves nothing that counts", 1000, false, false],
    ["began in the same millisecond leaves none either", 2000, false, false],
    ["began after it leaves a record that counts", 3000, false, true],
    ["began before it leaves one that counts when the forced one is green too", 1000, true, true],
  ])("a green run that %s", (_, began, forcedEnds, isReused) => {
    let at = 0
    const now = () => at
    const begin = (time: number, options = {}) => {
      at = time
      return open({ now, ...options })
    }
    const early = began < 2000 ? begin(began) : null
    const forced = begin(2000, { read: false })
    const other = early ?? begin(began)
    at = 4000
    if (forcedEnds) forced.settle(true)
    other.settle(true)
    expect(open({ now }).reused !== null).toBe(isReused)
  })

  it("a red end takes also the record that another run has made since", () => {
    let at = 1000
    const now = () => at
    const forced = open({ now, read: false })
    at = 2000
    const other = open({ now })
    other.settle(true)
    at = 3000
    forced.settle(false)
    expect(open({ now }).reused).toBeNull()
  })

  it("a mark that cannot be placed stops the step only when a record would go on counting", () => {
    put("cache-file", "")
    expect(open({ env: { ...env, XDG_CACHE_HOME: path.join(root, "cache-file") } })).toMatchObject({ reused: null })
    green()
    rmSync(`${path.join(cache, "tslean", "check-steps")}-marks`, { recursive: true, force: true })
    writeFileSync(`${path.join(cache, "tslean", "check-steps")}-marks`, "")
    expect(() => open({ read: false })).toThrow(/EEXIST|ENOTDIR/)
  })
})

describe("run-check", () => {
  /** The stand-in step: it says that it ran, and does what the file `outcome` says. */
  const STEP = `import { readFileSync } from "node:fs"
export const title = "a slow stand-in"
export const inputs = { files: ["src"] }
export function run() {
  console.log("THE STEP RAN")
  return eval(readFileSync("outcome", "utf8"))
}
`
  const checkEnvironment = (extra: Record<string, string>) => ({ ...process.env, XDG_CACHE_HOME: cache, GITHUB_ACTIONS: "", TSL_CHECK_PROFILE: "ci", TSL_CHECK_FRESH: "", TSL_CHECK_STEPS_DIR: "", TSL_SLOT_DIR: path.join(root, "slots"), TSL_CHECK_SLOT_HELD: "", TSL_HEAVY_TOKEN: "", TSL_PARTIAL_OK: "1", ...extra })
  const runCheck = (args: readonly string[] = [], extra: Record<string, string> = {}) => {
    const result = spawnSync(process.execPath, [path.join(ROOT, "scripts/run-check.mjs"), ...args], {
      cwd: root,
      encoding: "utf8",
      env: checkEnvironment(extra),
    })
    return { status: result.status, out: `${result.stdout}${result.stderr}`, ran: result.stdout.includes("THE STEP RAN") }
  }
  /** The full run goes on to the spec gates, which a scratch directory does not have: it ends there, after the step. */
  const full = (extra: Record<string, string> = {}) => runCheck([], extra)
  beforeEach(() => {
    put("scripts/check-steps/11-slow.mjs", STEP)
    put("outcome", "0")
  })

  it("the full check reuses a green step, prints the record and counts it apart", () => {
    const first = full()
    expect(first.ran).toBe(true)
    expect(first.out).toMatch(/STEP 11-slow \d+/)
    expect(first.out).not.toContain("reused")
    const second = full()
    expect(second.ran).toBe(false)
    expect(second.out).not.toMatch(/STEP 11-slow/)
    const [steps, summary] = second.out.split("STEP-SUMMARY")
    expect(steps).toMatch(/^REUSED 11-slow [0-9a-f]{64} 20\S+Z$/m)
    expect(summary).toMatch(/^ \(1 steps.*; 1 step\(s\) reused, not run\)/)
    expect(summary).toMatch(/^ {2}REUSED 11-slow [0-9a-f]{64} 20\S+Z$/m)
    put("src/a.ts", "a fault")
    expect(full().ran).toBe(true)
  })

  it("a red step is found again, and stops the run, with its own code", () => {
    put("outcome", "7")
    for (let i = 0; i < 2; i += 1) expect(full()).toMatchObject({ ran: true, status: 7 })
  })

  it.each([["throws", "(() => { throw new Error('x') })()"], ["returns nothing", "undefined"], ["sets an exit code", "process.exitCode = 3, 0"], ["does not return a number", "'0'"]])("a step that %s is not recorded", (_, outcome) => {
    put("outcome", outcome)
    full()
    expect(recordsOf()).toEqual([])
  })

  it("--step runs the step it names, and its green result counts for the full check", () => {
    for (let i = 0; i < 2; i += 1) expect(runCheck(["--step", "11-slow"])).toMatchObject({ ran: true, status: 0 })
    expect(full().ran).toBe(false)
  })

  it.each([["--step", () => runCheck(["--step", "11-slow"])], ["TSL_CHECK_FRESH=1", () => full({ TSL_CHECK_FRESH: "1" })]])("a red run with %s drops the green record of the same inputs", (_, run) => {
    full()
    expect(recordsOf()).toHaveLength(1)
    put("outcome", "7")
    expect(run()).toMatchObject({ ran: true, status: 7 })
    expect(full()).toMatchObject({ ran: true, status: 7 })
  })

  it.each(["SIGTERM", "SIGKILL"] as const)("after a forced run that %s ends in the middle of the step, its record does not count, and that of other inputs does (T-P6-589)", async (signal) => {
    put("src/a.ts", "other")
    full()
    put("src/a.ts", "a")
    full()
    put("outcome", `import("node:fs").then(({ writeFileSync }) => { writeFileSync("reached", ""); return new Promise((resolve) => setTimeout(resolve, 60_000)) })`)
    const child = spawn(process.execPath, [path.join(ROOT, "scripts/run-check.mjs")], { cwd: root, stdio: "ignore", env: checkEnvironment({ TSL_CHECK_FRESH: "1" }) })
    const ended = new Promise((resolve) => child.on("exit", resolve))
    await expect.poll(() => existsSync(path.join(root, "reached")), { timeout: 60_000 }).toBe(true)
    child.kill(signal)
    await ended
    put("outcome", "0")
    put("src/a.ts", "other")
    expect(full().ran, "other inputs").toBe(false)
    put("src/a.ts", "a")
    expect(full().ran).toBe(true)
    expect(full().ran, "green again").toBe(false)
  }, 180_000)

  it("TSL_CHECK_FRESH=1, the local profile and GitHub CI run every step and say so", () => {
    full()
    for (const [extra, why] of [[{ TSL_CHECK_FRESH: "1" }, "TSL_CHECK_FRESH=1"], [{ TSL_CHECK_PROFILE: "local" }, "TSL_CHECK_PROFILE=local"], [{ GITHUB_ACTIONS: "true" }, "GitHub CI"]] as const) {
      const run = full(extra)
      expect(run.ran, why).toBe(true)
      expect(run.out).toContain(`every check-step runs, none is reused (${why})`)
    }
    expect(full({ TSL_CHECK_FRESH: "yes" })).toMatchObject({ status: 2, ran: false })
  })

  it("says why a step that declares its inputs is not recorded", () => {
    put("scripts/check-steps/11-slow.mjs", STEP.replace('"src"', '"src", "gone"'))
    expect(full().out).toContain("11-slow is not recorded: gone does not exist")
  })
})

describe("the steps that declare their inputs", () => {
  const DECLARING = ["14-determinism", "51-lake-tslean-tests", "71-census-freshness", "80-drt-pr", "81-lean-scenarios", "88-census-generality-fresh", "88-qadi-e2e-fresh", "89-generality-proofs", "90-report-claims"]
  const load = async (name: string) => {
    const file = path.join(ROOT, "scripts/check-steps", `${name}.mjs`)
    return { file: `${name}.mjs`, path: file, inputs: ((await import(file)) as { inputs?: unknown }).inputs }
  }

  type Declared = { files: readonly string[]; optional: readonly string[]; tools: readonly string[]; values?: Record<string, unknown> }
  type Given = { root: string; env: Record<string, string | undefined> }

  /** A small checkout of qadi, and a root whose pin names its commit: what step 71 declares there, with or without the real one. */
  const qadiCheckout = (exported = "export {}"): Given => {
    const at = `${root}-qadi`
    const git = (...args: string[]): string => {
      const result = spawnSync("git", ["-C", at, "-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false", ...args], { encoding: "utf8" })
      if (result.status !== 0) throw new Error(result.stderr)
      return result.stdout.trim()
    }
    for (const [file, text] of [["packages/core/src/Policy.ts", exported], ["tsconfig.base.json", "{}"], ["package.json", "{}"]] as const) put(file, text, at)
    git("init", "-q")
    git("add", "packages", "tsconfig.base.json", "package.json")
    git("commit", "-q", "--no-verify", "-m", "exported")
    put("node_modules/.pnpm/effect@1/node_modules/effect/index.js", "", at)
    put("node_modules/.pnpm/effect@2/node_modules/effect/index.js", "", at)
    mkdirSync(path.join(at, "packages/core/node_modules"), { recursive: true })
    lead(at, "effect@1")
    put("scripts/qadi-pin.json", JSON.stringify({ sha: git("rev-parse", "HEAD") }))
    return { root, env: { QADI_ROOT: at } }
  }
  /** Makes qadi's `effect` the installed `version`. */
  const lead = (qadi: string, version: string) => {
    const link = path.join(qadi, "packages/core/node_modules/effect")
    rmSync(link, { force: true })
    symlinkSync(`../../../node_modules/.pnpm/${version}/node_modules/effect`, link)
  }
  const evaluate = (inputs: unknown, given: Given): Declared => (typeof inputs === "function" ? inputs(given) : inputs) as Declared

  // What each step must declare, beside the code its declared code imports. An entry goes only when the step stops reading it.
  const TS_LEAN = [
    "package.json", "node_modules/effect", "node_modules/typescript", "node_modules/.bin/tsc",
    ...["cli", "drt", "front", "smt", "translate", "tsir"].flatMap((name) => ["package.json", "src", "node_modules"].map((part) => `packages/${name}/${part}`)),
  ]
  /** What the old and the new front end read without any other package: the TypeScript they start and `effect`. */
  const PARSER = ["node_modules/effect", "node_modules/typescript"]
  const TSLEAN = ["lakefile.toml", "lake-manifest.json", "lean-toolchain", "lean/TsLean.lean", "lean/TsLean"]
  const CORPUS = ["lean/TsLeanCorpus.lean", "lean/TsLeanCorpus"]
  /** Where Node or TypeScript would find a file that nobody has today, and where Lake would. */
  const NODE_LOOKUPS = [
    "packages/package.json", "scripts/package.json", "scripts/lib/package.json", "scripts/check-steps/package.json", "fixtures/package.json",
    "packages/node_modules", "scripts/node_modules", "scripts/lib/node_modules", "fixtures/node_modules",
  ]
  const LAKE_LOOKUPS = ["lakefile.lean", "TsLean", "TsLeanCorpus", "TsLeanProofs", "TsLeanProject", "lean/TsLeanProofs", "lean/TsLeanProject", "proof/TsLean", "proof/TsLeanCorpus", "proof/TsLeanProject"]
    .flatMap((name) => (name === "lakefile.lean" ? [name] : [name, `${name}.lean`]))
  const LOOKUPS = [...NODE_LOOKUPS, ...LAKE_LOOKUPS]
  const REQUIRED: Record<string, { files: string[]; optional: string[]; tools: string[]; values?: string[] }> = {
    "14-determinism": {
      files: ["package.json", "src", "fixtures/apps", ...PARSER, "scripts/check-determinism.mjs", "scripts/qadi-census.mjs", "scripts/qadi-pin.json", "scripts/lib/check-pool.mjs", "scripts/lib/qadi-snapshot.mjs", "scripts/lib/worker-result.mjs", "<qadi>/node_modules/.pnpm/effect@1"],
      optional: ["scripts/package.json", "scripts/lib/package.json", "fixtures/package.json", "scripts/node_modules", "scripts/lib/node_modules", "fixtures/node_modules"],
      tools: ["git"], values: ["archive", "installed"],
    },
    "51-lake-tslean-tests": { files: [...TSLEAN, "package.json", "packages/cli/package.json", "packages/cli/src/lean", "scripts/check-lean-axioms.mjs"], optional: [...LOOKUPS, "packages/cli/src/package.json"], tools: ["lean"] },
    "71-census-freshness": {
      files: ["scripts/lib/left-files.mjs", "package.json", ...["front", "tsir"].flatMap((name) => ["package.json", "src", "node_modules"].map((part) => `packages/${name}/${part}`)), ...PARSER, "src", ".reports/tsl/census/qadi.json", "scripts/qadi-pin.json", "scripts/tsl-census.mjs", "scripts/lib/qadi-snapshot.mjs", "scripts/lib/worker-result.mjs", "<qadi>/node_modules/.pnpm/effect@1"],
      optional: NODE_LOOKUPS, tools: ["git"], values: ["archive", "installed"],
    },
    "80-drt-pr": { files: [...TS_LEAN, ...TSLEAN, ...CORPUS, "fixtures/apps", "fixtures/golden/tsir", ".reports/tsl/drt/pr.json", ".reports/tsl/drt/ceilings.json", "scripts/lib/drt-ceilings.mjs"], optional: LOOKUPS, tools: ["lean"] },
    "81-lean-scenarios": { files: ["scripts/lib/left-files.mjs", ...TS_LEAN, ...TSLEAN, ...CORPUS, "packages/cli/test/fixtures/lean", "scripts/lean-scenarios.mjs"], optional: [...LOOKUPS, "packages/cli/test/package.json", "packages/cli/test/fixtures/package.json"], tools: ["lean"] },
    "88-census-generality-fresh": {
      files: ["scripts/lib/left-files.mjs", ...TS_LEAN, ...TSLEAN, "fixtures/generality", ".reports/tsl/census/generality", ...["tsl-census", "tsl-census-generality", "lib/census-generality", "lib/qadi-snapshot", "lib/worker-result"].map((name) => `scripts/${name}.mjs`)],
      optional: LOOKUPS, tools: ["lean"],
    },
    "88-qadi-e2e-fresh": {
      files: [...TS_LEAN, ...TSLEAN, ".reports/tsl/census/qadi-e2e.json", "scripts/qadi-pin.json", ...["tsl-census", "tsl-census-e2e", "lib/left-files", "lib/qadi-figure", "lib/qadi-publish", "lib/qadi-snapshot", "lib/step-record", "lib/worker-result"].map((name) => `scripts/${name}.mjs`), "<qadi>/node_modules/.pnpm/effect@1"],
      optional: LOOKUPS, tools: ["git", "lean"], values: ["archive", "installed", "written"],
    },
    "89-generality-proofs": {
      files: [...TS_LEAN, ...TSLEAN, "lean", "proof", "fixtures/generality"],
      optional: [...LOOKUPS, "SemverProofs", "SemverProofs.lean", "TempoProofs", "TempoProofs.lean", ".lake/package-overrides.json"],
      tools: ["lean"],
    },
    "90-report-claims": { files: [...TS_LEAN, ...TSLEAN, ...CORPUS, "proof/TsLeanProofs.lean", "proof/TsLeanProofs", "fixtures", ".reports/tsl/drt/pr.json", "scripts/check-report-claims.mjs"], optional: LOOKUPS, tools: ["lean"] },
  }

  it.each(DECLARING)("%s declares every path, tool and value it must cover", async (name) => {
    const given = qadiCheckout()
    const { files, optional, tools, values = {} } = evaluate((await load(name)).inputs, given)
    // A pattern covers what it matches and everything below it.
    const covers = (patterns: readonly string[], wanted: string): boolean => {
      const above = wanted.split("/").map((_, i, parts) => parts.slice(0, i + 1).join("/"))
      return patterns.some((pattern) => above.some((at) => path.matchesGlob(at, pattern)))
    }
    const required = REQUIRED[name]!
    expect({
      files: required.files.map((file) => file.replace("<qadi>", path.relative(root, given.env.QADI_ROOT!))).filter((file) => !covers(files, file)),
      optional: required.optional.filter((file) => !covers([...files, ...optional], file)),
      tools: required.tools.filter((tool) => !tools.includes(tool)),
      values: (required.values ?? []).filter((value) => !Object.hasOwn(values, value)),
    }).toEqual({ files: [], optional: [], tools: [], values: [] })
  })

  it("the census step states the exported content of qadi, and where qadi's packages lead", async () => {
    const { inputs } = await load("71-census-freshness")
    const given = qadiCheckout()
    const first = evaluate(inputs, given)
    expect(evaluate(inputs, given)).toEqual(first)
    lead(given.env.QADI_ROOT!, "effect@2")
    const led = evaluate(inputs, given)
    expect(led.values!.installed).not.toEqual(first.values!.installed)
    expect(led.files.filter((file) => file.startsWith(".."))).toEqual([path.relative(root, path.join(given.env.QADI_ROOT!, "node_modules/.pnpm/effect@2"))])
    expect(led.values!.archive).toBe(first.values!.archive)
    rmSync(given.env.QADI_ROOT!, { recursive: true })
    expect(evaluate(inputs, qadiCheckout("export const changed = 1")).values!.archive).not.toBe(first.values!.archive)
  })

  it.each(["go", "ts", ""])("the census step throws, so nothing is recorded, when EL_PARSER is set (%j): its value go runs a binary that is not declared", async (value) => {
    const { inputs } = await load("71-census-freshness")
    const given = qadiCheckout()
    expect(() => evaluate(inputs, { ...given, env: { ...given.env, EL_PARSER: value } })).toThrow("EL_PARSER is set")
  })

  /** The variables that declared code reads and no hash has, and why each cannot change a result. */
  const ANSWERED: Record<string, string> = {
    HOME: "the place of elan, answered by the tool lean (src/cli.ts reads it too, for its command `check`, which no declared step runs)",
    PATH: "the place of a tool, answered by the tool",
    TSL_CHECK_JOBS: "how many programs run side by side, which check-pool.mjs keeps out of the results",
    SOURCE_DATE_EPOCH: "check-determinism.mjs sets it for the census it starts",
  }
  /** The same for one step alone: another step that reads the variable needs a reason of its own. */
  const ANSWERED_IN: Record<string, Record<string, string>> = {
    // The generator reads them in step-record.mjs, for the record of Lean's part: whether one is read or written, never what it holds.
    "88-qadi-e2e-fresh": {
      TSL_CHECK_FRESH: "with 1 Lean is asked whatever is recorded, and a green answer is the same",
      TSL_CHECK_PROFILE: "with local Lean is asked whatever is recorded, and a green answer is the same",
      GITHUB_ACTIONS: "there Lean is always asked",
      XDG_CACHE_HOME: "the place of the records",
    },
    "90-report-claims": {
      TSL_CHECK_FRESH: "with 1 no record is read, so none stands for the comparison it adds; and it only adds one, so a green record made with it holds for a check without it",
    },
  }
  /** `env.NAME`, `env["NAME"]` and `env[CONSTANT]`, on `process.env` or on a parameter named like it. */
  const READS = /\b(?:env|\w+Env)(?:\?\.|\.|(?=\[))(?:([A-Z][A-Z0-9_]*)\b|\[\s*(?:["'](\w+)["']|([^\]]+?))\s*\])/g
  const readsOf = (text: string, constants: ReadonlyMap<string, string>): string[] =>
    [...text.matchAll(READS)].map(([, dotted, quoted, computed]) => dotted ?? quoted ?? constants.get(computed!) ?? `[${computed}]`)

  /** Whether the hash of any step depends on `variable`: asked once, because a hash reads the whole Node binary. */
  const asked = new Map<string, boolean>()
  const isHashed = (variable: string): boolean => {
    const hashOf = (given: Record<string, string>) => stepHash(step({ files: ["src"] }), { root, env: given })
    if (!asked.has(variable)) asked.set(variable, hashOf({ [variable]: "1" }) !== hashOf({}))
    return asked.get(variable)!
  }

  it("the reads of variables are found in every form", () => {
    const text = 'process.env.A1; env?.B; env["C"]; process.env[D_ENV]; hostEnv.E; env[name]; env.get(id); path.env'
    expect(readsOf(text, new Map([["D_ENV", "D"]]))).toEqual(["A1", "B", "C", "D", "E", "[name]"])
  })

  it.each(DECLARING)("%s: every variable its declared code reads is hashed, refused by the step or harmless", async (name) => {
    const declaring = await load(name)
    const given = qadiCheckout()
    const files = [declaring.path, ...codeOf(evaluate(declaring.inputs, given).files.flatMap((pattern) => globSync(pattern)).map((file) => path.resolve(file)))]
    const texts = files.map((file) => readFileSync(file, "utf8"))
    const constants = new Map(texts.flatMap((text) => [...text.matchAll(/\bconst (\w+) = "(\w+)"/g)].map(([, constant, value]) => [constant!, value!] as const)))
    const read = [...new Set(texts.flatMap((text) => readsOf(text, constants)))]
    expect(read).toContain(["14-determinism", "71-census-freshness"].includes(name) ? "EL_PARSER" : "TSL_LAKE")
    const isRefused = (variable: string) => {
      try {
        evaluate(declaring.inputs, { ...given, env: { ...given.env, [variable]: "1" } })
        return false
      } catch (error) {
        return (error as Error).message.includes(variable)
      }
    }
    expect(read.filter((variable) => !isHashed(variable) && !isRefused(variable) && !Object.hasOwn({ ...ANSWERED, ...ANSWERED_IN[name] }, variable))).toEqual([])
  })

  it("are these", async () => {
    const found = []
    for (const file of readdirSync("scripts/check-steps").filter((f) => f.endsWith(".mjs")).sort()) {
      if ((await load(file.replace(/\.mjs$/, ""))).inputs !== undefined) found.push(file.replace(/\.mjs$/, ""))
    }
    expect(found).toEqual(DECLARING)
  })

  it.each(["EL_PARSER", "QADI_SRC", "QADI_PIN"])("the determinism step throws, so nothing is recorded, under %s: it leads to files that are not declared", async (name) => {
    const { inputs } = await load("14-determinism")
    const given = qadiCheckout()
    expect(() => evaluate(inputs, { ...given, env: { ...given.env, [name]: "x" } })).toThrow(`${name} is set`)
  })

  it("the census step throws, so nothing is recorded, where it skips: no checkout, or the pin is not in it", async () => {
    const { inputs } = (await load("71-census-freshness")) as { inputs: (given: unknown) => unknown }
    expect(() => inputs({ root: ROOT, env: { QADI_ROOT: scratch } })).toThrow("the pinned qadi commit cannot be exported")
  })

  /** The directory of an installed package as Node finds it from `dir`: its real place, "" when there is none (a built-in, a word in a comment). */
  const installed = (specifier: string, dir: string): string => {
    const name = specifier.split("/").slice(0, specifier.startsWith("@") ? 2 : 1).join("/")
    for (let at = dir; at.startsWith(ROOT); at = path.dirname(at)) {
      const place = path.join(at, "node_modules", name)
      // A package of this workspace is its `src`: that is what its package.json exports.
      if (existsSync(place)) return specifier.startsWith("@ts-lean/") ? path.join(realpathSync(place), "src") : realpathSync(place)
    }
    return ""
  }
  /** The code of this repository in `covered`. */
  const codeOf = (covered: readonly string[]): string[] =>
    covered
      .flatMap((entry) => (statSync(entry).isDirectory() ? globSync("**/*.{ts,mjs}", { cwd: entry, exclude: (f) => f.includes("node_modules") }).map((f) => path.join(entry, f)) : [entry]))
      .filter((file) => /\.(?:ts|mjs)$/.test(file) && /^(?:scripts|packages|src)\//.test(path.relative(ROOT, file)) && !file.includes("node_modules"))
  const IMPORT = /(?:\bfrom\s*|\bimport\s*\(?\s*)["']([^"']+)["']/g
  it.for(DECLARING)("%s: every declared path exists, and what the declared code imports is declared", async (name, context) => {
    const step = await load(name)
    let inputs = step.inputs as Declared
    if (typeof step.inputs === "function") {
      // Without a checkout of the other repository there is nothing to state: the step skips.
      if (!existsSync(process.env.QADI_ROOT ?? path.join(ROOT, "../qadi"))) return context.skip("there is no checkout of qadi here")
      inputs = step.inputs({ root: ROOT, env: process.env })
    }
    const missing = inputs.files.filter((pattern) => globSync(pattern).length === 0)
    expect(missing).toEqual([])
    const covered = inputs.files.flatMap((pattern) => globSync(pattern)).map((file) => path.resolve(file))
    const isCovered = (file: string) => covered.some((entry) => file === entry || file.startsWith(`${entry}/`))
    const code = [step.path, ...codeOf(covered)]
    const undeclared = new Set<string>()
    for (const file of code) {
      for (const [, target] of readFileSync(file, "utf8").matchAll(IMPORT)) {
        const resolved = target!.startsWith(".") ? path.resolve(path.dirname(file), target!) : installed(target!, path.dirname(file))
        if (existsSync(resolved) && !isCovered(resolved)) undeclared.add(`${path.relative(ROOT, file)} -> ${path.relative(ROOT, resolved)}`)
      }
    }
    // pnpm puts a link to each dependency of a package beside it.
    for (const link of covered.filter((entry) => entry.includes("node_modules/.pnpm/")).flatMap((entry) => globSync(["node_modules/*", "node_modules/@*/*"], { cwd: entry }).map((f) => path.join(entry, f)))) {
      if (!isCovered(realpathSync(link))) undeclared.add(`${path.relative(ROOT, link)} -> ${path.relative(ROOT, realpathSync(link))}`)
    }
    // Hashed for every step without being declared.
    const always = `-> ${path.join("scripts", "lib", "step-record.mjs")}`
    expect([...undeclared].filter((line) => !line.endsWith(always))).toEqual([])
  })
})
