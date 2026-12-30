import { chmodSync, lstatSync, mkdirSync, readFileSync, readdirSync, rmSync, symlinkSync, utimesSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { runCommand } from "../../../tests/support/run-command.mjs"
import { buildKey, buildStore, giveUpStore, listOf, ownFile, storeFolder, usedStore } from "../src/lean/walled-build.ts"
import { giveUpKeptLibrary } from "../src/lean/index.ts"
import type { BuildInput, BuildStore, Listed } from "../src/lean/walled-build.ts"
import { exists, removeScratch, tempDir } from "./support/verify-run.ts"

/* T-P6-517: what was built of a package is kept for the next run. Every store here is a folder of the test. */

removeScratch()

const put = (dir: string, files: Readonly<Record<string, string>>): string => {
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(join(dir, name, ".."), { recursive: true })
    writeFileSync(join(dir, name), text)
  }
  return dir
}
const ENTRIES = ".lake/build"
const KEY = "a".repeat(64)
const OTHER = "b".repeat(64)
const BUILD = { "lib/lean/P.olean": "olean", "lib/lean/P.olean.hash": "hash", "lib/lean/P/A.trace": "trace", "ir/P/A.setup.json": "{}" }
const belongs = ownFile(new Set(["P", "P.A"]))
const store = (bound?: number): { readonly entries: string; readonly kept: BuildStore } => {
  const dir = tempDir("tsl-store-")
  mkdirSync(join(dir, ENTRIES), { recursive: true })
  return { entries: join(dir, ENTRIES), kept: buildStore(dir, bound)! }
}
const built = (files: Readonly<Record<string, string>> = BUILD): string => put(join(tempDir("tsl-built-"), "build"), files)
const target = (): string => join(tempDir("tsl-taken-"), "build")
const text = (dir: string): Readonly<Record<string, string>> => Object.fromEntries(listOf(dir)!.map(({ path }) => [path, readFileSync(join(dir, path), "utf8")]))

describe("the key of a build", () => {
  const file = (path: string, sha256 = "0"): Listed => ({ path, sha256, size: 1 })
  const none = { own: [], built: [] }
  const input: BuildInput = { wall: "rules", lean: "4.34.0, x86_64-unknown-linux-gnu, commit c", command: ["lake", "build", "P"], own: [file("P.lean"), file("lakefile.toml")], seen: new Map([["R", { own: [file("R.lean")], built: [file("R.olean")] }], ["TsLean", none]]) }
  it("is that of what a build can see, in whatever order it is named", () => {
    expect(buildKey(input)).toMatch(/^[0-9a-f]{64}$/)
    expect(buildKey({ ...input, own: [...input.own].reverse(), seen: new Map([...input.seen].reverse()) })).toBe(buildKey(input))
    const others: readonly BuildInput[] = [
      { ...input, lean: "4.34.0, x86_64-unknown-linux-gnu, commit d" },
      { ...input, lean: "4.34.0, aarch64-unknown-linux-gnu, commit c" },
      { ...input, command: ["lake", "build", "P", "Q"] },
      { ...input, own: [file("P.lean", "1"), file("lakefile.toml")] },
      { ...input, own: [file("P.lean")] },
      { ...input, own: [file("Q.lean"), file("lakefile.toml")] },
      // The compiled file alone is another one: its `.hash` can say what it likes.
      { ...input, seen: new Map([["R", { own: [file("R.lean")], built: [file("R.olean", "1")] }], ["TsLean", none]]) },
      { ...input, wall: "other rules" },
      { ...input, seen: new Map([["S", input.seen.get("R")!], ["TsLean", none]]) },
      { ...input, seen: new Map([["R", input.seen.get("R")!]]) },
    ]
    expect(new Set([input, ...others].map(buildKey)).size).toBe(others.length + 1)
  })

  it("tells where one text ends and the next begins", () => {
    const sized = (path: string, size: number): BuildInput => ({ ...input, own: [{ ...file(path), size }] })
    expect(buildKey(sized("S", 12))).not.toBe(buildKey(sized("S1", 2)))
    expect(buildKey({ ...input, command: ["lake", "build", "PQ"] })).not.toBe(buildKey({ ...input, command: ["lake", "build", "P", "Q"] }))
  })

  // One name for two files, a source and a compiled one, gave two different projects one key (a23725fad9c9aea9e).
  it("no two of all small trees have one key, whatever file is swapped, renamed or moved between sources and compiled files", () => {
    // A path in the form of another entry too.
    const slots = ["own", "source", "compiled"].flatMap((role) => ["lib/lean/S.olean", "S.olean", "S.olean1:11:0"].map((path) => ({ role, path })))
    const keys = new Set<string>()
    const trees = 3 ** slots.length
    for (let tree = 0; tree < trees; tree += 1) {
      const files = slots.flatMap(({ role, path }, i) => {
        const content = Math.floor(tree / 3 ** i) % 3
        return content === 0 ? [] : [{ role, file: file(path, String(content)) }]
      })
      const of = (role: string): readonly Listed[] => files.filter((f) => f.role === role).map((f) => f.file)
      keys.add(buildKey({ ...input, own: of("own"), seen: new Map([["R", { own: of("source"), built: of("compiled") }]]) }))
    }
    expect(keys.size).toBe(trees)
  })
})

describe("the store of built packages", () => {
  it("gives back what was put under a key, with one mode and one time, and nothing under another", () => {
    const { kept, entries } = store()
    const from = built()
    chmodSync(join(from, "lib/lean/P.olean"), 0o755)
    kept.put(KEY, from, belongs)
    expect(readdirSync(entries)).toEqual([KEY])
    const to = target()
    expect(kept.take(KEY, to, belongs)).toBe(true)
    expect(text(to)).toEqual(BUILD)
    expect(new Set(listOf(to)!.map(({ path }) => `${lstatSync(join(to, path)).mode & 0o777} ${lstatSync(join(to, path)).mtimeMs}`))).toEqual(new Set([`${0o644} ${Date.UTC(2000, 0, 1)}`]))
    // Whatever mask the user has.
    const strict = target()
    const door = join(import.meta.dirname, "../src/lean/walled-build.ts")
    const said = runCommand("node", ["--experimental-strip-types", "--no-warnings", "-e", `process.umask(0o077); import(${JSON.stringify(door)}).then((m) => console.log(m.buildStore(${JSON.stringify(join(entries, "../.."))}).take(${JSON.stringify(KEY)}, ${JSON.stringify(strict)}, () => true)))`])
    expect([said.stdout.trim(), lstatSync(join(strict, "lib/lean/P.olean")).mode & 0o777], said.stderr).toEqual(["true", 0o644])
    const none = target()
    expect([kept.take(OTHER, none, belongs), exists(none)]).toEqual([false, false])
    kept.drop(KEY)
    expect([kept.take(KEY, none, belongs), readdirSync(entries)]).toEqual([false, []])
  })

  it.each<[string, (entry: string) => void]>([
    ["a file that was changed", (entry) => writeFileSync(join(entry, "files/lib/lean/P.olean"), "forge")],
    ["a file less", (entry) => rmSync(join(entry, "files/lib/lean/P.olean.hash"))],
    ["a file more, of a module of the package", (entry) => writeFileSync(join(entry, "files/lib/lean/P/A.olean"), "more")],
    ["a link in the place of a file", (entry) => {
      writeFileSync(join(entry, "olean"), "olean")
      rmSync(join(entry, "files/lib/lean/P.olean"))
      symlinkSync(join(entry, "olean"), join(entry, "files/lib/lean/P.olean"))
    }],
    ["a folder without a file", (entry) => mkdirSync(join(entry, "files/lib/lean/TsLean"))],
    ["a list that is cut off", (entry) => writeFileSync(join(entry, "list.json"), readFileSync(join(entry, "list.json"), "utf8").slice(0, 80))],
    ["a file in the place of the folder of its files", (entry) => {
      rmSync(join(entry, "files"), { recursive: true })
      writeFileSync(join(entry, "files"), "")
    }],
    ["a file that nobody can read", (entry) => chmodSync(join(entry, "files/lib/lean/P.olean"), 0)],
    ["a folder in the place of its list", (entry) => {
      rmSync(join(entry, "list.json"))
      mkdirSync(join(entry, "list.json"))
    }],
    ["a list of nothing", (entry) => writeFileSync(join(entry, "list.json"), "null")],
    ["the list of another key", (entry) => writeFileSync(join(entry, "list.json"), readFileSync(join(entry, "list.json"), "utf8").replace(KEY, OTHER))],
  ])("an entry with %s is not used, and goes", (_, spoil) => {
    const { kept, entries } = store()
    kept.put(KEY, built(), belongs)
    spoil(join(entries, KEY))
    const to = target()
    expect([kept.take(KEY, to, belongs), exists(to), readdirSync(entries)]).toEqual([false, false, []])
  })

  it("an entry with a file of a module that the package does not have is neither written nor used", () => {
    const { kept, entries } = store()
    for (const path of ["lib/lean/TsLean/Num.olean", "lib/lean/P/B.olean", "lib/lean/P.lean/x", "lib/P.olean", "P.olean", "bin/P"]) {
      expect(kept.put(KEY, built({ ...BUILD, [path]: "x" }), belongs)).toBe(`${path} is a file of no module of the package`)
      expect(readdirSync(entries), path).toEqual([])
    }
    kept.put(KEY, built(), belongs)
    // The key says the sources, so another list of modules never meets it; it is asked all the same.
    expect(kept.take(KEY, target(), ownFile(new Set(["P"])))).toBe(false)
  })

  it("a folder with a link, a pipe or an empty folder is not kept", () => {
    const { kept, entries } = store()
    const secret = put(tempDir("tsl-secret-"), { key: "secret" })
    const spoilt: readonly ((dir: string) => void)[] = [
      (dir) => symlinkSync(join(secret, "key"), join(dir, "lib/lean/P/A.olean")),
      (dir) => symlinkSync(secret, join(dir, "lib/lean/P/B")),
      (dir) => void runCommand("mkfifo", [join(dir, "lib/lean/P/A.olean")]),
      (dir) => mkdirSync(join(dir, "lib/lean/TsLean")),
    ]
    for (const spoil of spoilt) {
      const from = built()
      spoil(from)
      kept.put(KEY, from, belongs)
      expect(readdirSync(entries)).toEqual([])
    }
  })

  it("the first of two runs with one key wins, and what a stopped run left is no entry", () => {
    const { kept, entries } = store()
    // A run that was killed between the copy and its last step.
    put(entries, { "new-1-0/files/lib/lean/P.olean": "half" })
    expect(kept.take(KEY, target(), belongs)).toBe(false)
    kept.put(KEY, built(), belongs)
    kept.put(KEY, built({ ...BUILD, "lib/lean/P.olean": "later" }), belongs)
    const to = target()
    expect(kept.take(KEY, to, belongs)).toBe(true)
    expect(text(to)).toEqual(BUILD)
    expect(readdirSync(entries).sort()).toEqual([KEY, "new-1-0"])
    // Two days by the clock of the files: this process can have another date.
    const old = new Date(lstatSync(join(entries, KEY)).mtimeMs - 2 * 86_400_000)
    utimesSync(join(entries, "new-1-0"), old, old)
    kept.put(OTHER, built(), belongs)
    expect(readdirSync(entries).sort()).toEqual([KEY, OTHER])
  })

  it.each([["ahead", 1000], ["behind", -1000]])("a run whose clock is 1000 days %s keeps what it built, and leaves what another run is making", (_, days) => {
    const { kept, entries } = store()
    put(entries, { "new-1-0/files/lib/lean/P.olean": "half" })
    const real = Date.now
    Date.now = () => real() + days * 86_400_000
    try {
      expect(kept.put(KEY, built(), belongs)).toBe(null)
    } finally {
      Date.now = real
    }
    expect(readdirSync(entries).sort()).toEqual([KEY, "new-1-0"])
    const to = target()
    expect(kept.take(KEY, to, belongs)).toBe(true)
    expect(text(to)).toEqual(BUILD)
  })

  it("stays under its bound: the entry used longest ago goes first, and one that is too large is not kept", () => {
    const { kept, entries } = store(25)
    const small = { "lib/lean/P.olean": "0123456789" }
    const key = (c: string): string => c.repeat(64)
    const used = (c: string, seconds: number): void => {
      const at = new Date(1_700_000_000_000 + seconds * 1000)
      utimesSync(join(entries, key(c), "list.json"), at, at)
    }
    for (const c of ["1", "2"]) kept.put(key(c), built(small), belongs)
    used("1", 1)
    used("2", 2)
    expect(kept.take(key("1"), target(), belongs)).toBe(true)
    kept.put(key("3"), built(small), belongs)
    expect(readdirSync(entries).sort()).toEqual([key("1"), key("3")])
    expect(kept.put(key("4"), built({ "lib/lean/P.olean": "x".repeat(26) }), belongs)).toMatch(/^it is larger than the \d+ MiB that all builds may take$/)
    expect(readdirSync(entries).sort()).toEqual([key("1"), key("3")])
  })
})

describe("the store beside a run without a wall, whose code can write there", () => {
  it("is none while that run is at work, empty after it, and an entry copied while one came is not used", () => {
    const dir = tempDir("tsl-store-")
    mkdirSync(join(dir, ENTRIES), { recursive: true })
    const kept = buildStore(dir)!
    kept.put(KEY, built(), belongs)
    const end = giveUpKeptLibrary(dir) as () => void
    expect(buildStore(dir)).toBeNull()
    // A run that opened the store before.
    const to = target()
    expect([kept.take(KEY, to, belongs), exists(to)]).toEqual([false, false])
    end()
    expect(buildStore(dir)!.take(KEY, target(), belongs)).toBe(false)
    // Nor does it keep what it built meanwhile: that code could change it. The folder is there again by now.
    expect(kept.put(KEY, built(), belongs)).toBe("a run with --trust-proof-build, or one that cleans up after it, came in")
    expect(readdirSync(join(dir, ENTRIES))).toEqual([])
  })

  it("a stopped one costs the entries that were there, and the next run keeps what it builds", () => {
    const { entries, kept } = store()
    kept.put(OTHER, built(), belongs)
    // A mark whose process has ended.
    put(join(entries, "../ts-lean-trusted"), { stopped: "" })
    const next = buildStore(join(entries, "../.."))!
    expect(next.take(OTHER, target(), belongs)).toBe(false)
    expect([next.put(KEY, built(), belongs), next.put(KEY, built(), belongs)]).toEqual([null, null])
    rmSync(entries, { recursive: true })
    expect(next.put(OTHER, built(), belongs)).toMatch(/^ENOENT/)
    const last = buildStore(join(entries, "../.."))!
    last.put(KEY, built(), belongs)
    expect(last.take(KEY, target(), belongs)).toBe(true)
    expect(lstatSync(entries).mode & 0o777).toBe(0o700)
  })

  it("several such runs can be there at once, since none of them reads it: it is closed until the last has ended", () => {
    const dir = tempDir("tsl-store-")
    mkdirSync(join(dir, ENTRIES), { recursive: true })
    const [first, second] = [0, 1].map(() => giveUpStore(() => dir) as () => void)
    first!()
    expect(buildStore(dir)).toBeNull()
    second!()
    expect(buildStore(dir)).not.toBeNull()
  })
})

it("a store that the code of such a run made, where there could be none before, is emptied", () => {
  const dir = tempDir("tsl-store-")
  let there = false
  const end = giveUpStore(() => (there ? dir : null)) as () => void
  put(dir, { [`${ENTRIES}/${KEY}/list.json`]: "forged" })
  there = true
  end()
  expect(exists(join(dir, ENTRIES))).toBe(false)
})

describe("the folder of the store", () => {
  const uid = lstatSync(import.meta.dirname).uid
  it("lies in the home that the system names, for nobody else", () => {
    const homedir = tempDir("tsl-home-")
    expect(storeFolder({ homedir, uid })).toBe(join(homedir, ".cache/ts-lean/builds"))
    expect(lstatSync(join(homedir, ".cache/ts-lean/builds/.lake/build")).mode & 0o777).toBe(0o700)
    expect(storeFolder({ homedir, uid })).not.toBeNull()
  })

  it("a variable does without it, and nothing is made then; no test uses that of the user", () => {
    const homedir = tempDir("tsl-home-")
    const folder = (): string | null => storeFolder({ homedir, uid })
    expect([usedStore(folder, { TSL_BUILD_STORE: "off" }), readdirSync(homedir)]).toEqual([null, []])
    expect(usedStore(folder, {})).toBe(join(homedir, ".cache/ts-lean/builds"))
    expect(usedStore(folder)).toBeNull()
  })

  it("is none where a link leads elsewhere, where others can write, of another user, or where nothing can be made", () => {
    const link = tempDir("tsl-home-")
    symlinkSync(tempDir("tsl-elsewhere-"), join(link, ".cache"))
    const open = tempDir("tsl-home-")
    mkdirSync(join(open, ".cache/ts-lean"), { recursive: true })
    chmodSync(join(open, ".cache/ts-lean"), 0o777)
    const closed = tempDir("tsl-home-")
    chmodSync(closed, 0o555)
    const theirs = tempDir("tsl-home-")
    const file = tempDir("tsl-home-")
    put(file, { ".cache/ts-lean/builds/.lake/build": "" })
    expect([
      storeFolder({ homedir: link, uid }), storeFolder({ homedir: open, uid }), storeFolder({ homedir: closed, uid }),
      storeFolder({ homedir: theirs, uid: uid + 1 }), storeFolder({ homedir: "", uid }), storeFolder({ homedir: join(theirs, "not/there"), uid }), storeFolder({ homedir: file, uid }),
    ]).toEqual([null, null, null, null, null, null, null])
    chmodSync(closed, 0o755)
  })
})
