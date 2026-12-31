import { createHash } from "node:crypto"
import { chmodSync, cpSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { isRelease, processToolchain, resolveLake } from "../src/lean/index.ts"
import type { LeanRun, Wall } from "../src/lean/index.ts"
import { proofBuild } from "../src/lean/package-copy.ts"
import { buildStore, walledBuilds } from "../src/lean/walled-build.ts"
import { ENV, REPO, exists, removeScratch, tempDir, tsProject, verifyInProcess } from "./support/verify-run.ts"

/* T-P6-517: a package is built alone, from copies at fixed places, and the build stays for the next run. Real Lean, small packages; the
 * store and every folder that code tries to write is a folder of the test. */

removeScratch()
afterEach(() => {
  vi.unstubAllEnvs()
})

const PIN = readFileSync(join(REPO, "lean-toolchain"), "utf8")
const ENTRIES = ".lake/build"
/** The name of an entry that nobody asks for. */
const OLD = "0".repeat(64)
const lean = processToolchain(resolveLake())
const folder = (): string => realpathSync(tempDir("tsl-stored-"))
const put = (dir: string, files: Readonly<Record<string, string>>): void => {
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true })
    writeFileSync(join(dir, name), text)
  }
}
const lakefile = (name: string, requires: readonly string[], more = ""): string =>
  [`name = "${name}"`, ...requires.map((each) => `\n[[require]]\nname = "${each}"\npath = "../${each}"`), `\n[[lean_lib]]\nname = "${name}"`, more, ""].join("\n")

/** `P` requires `R`, and that the repository, whose module `Ours.A` it reads. Projects of one `base` have one repository. */
const project = (files: Readonly<Record<string, string>> = {}, base = folder()): string => {
  const dir = join(base, `project-${readdirSync(base).length}`)
  put(dir, {
    "../repo/lean-toolchain": PIN, "../repo/lakefile.toml": lakefile("Ours", []), "../repo/Ours/A.lean": "def Ours.a : Nat := 1\n", "../repo/Ours/B.lean": "def Ours.b : Nat := 1\n",
    "R/lakefile.toml": lakefile("R", ["Ours"]).replace("../Ours", "../../repo"), "R/R.lean": "import Ours.A\nabbrev R.claim : Prop := Ours.a = 1\n",
    "P/lakefile.toml": lakefile("P", ["R"]), "P/lean-toolchain": PIN, "R/lean-toolchain": PIN, "P/P.lean": "import R\ntheorem P.t : R.claim := rfl\n#eval \"said\"\n",
    ...files,
  })
  return dir
}
const newStore = (): string => {
  const dir = folder()
  mkdirSync(join(dir, ENTRIES), { recursive: true })
  return dir
}
const entries = (store: string): readonly string[] => readdirSync(join(store, ENTRIES)).sort()

interface Ran {
  readonly runs: readonly LeanRun[]
  /** The packages that were built, and those that Lake only held against their sources. */
  readonly built: readonly string[]
  readonly taken: readonly string[]
  readonly unkept: Readonly<Record<string, string>>
}
/** One run of `verify`, as far as the proofs of `P` go. */
async function build(dir: string, store: string | null, { release = "Lean", rules, after, again }: { readonly rules?: string; readonly release?: string | null; readonly after?: (name: string, at: string) => void; readonly again?: () => void } = {}): Promise<Ran> {
  const repository = join(dir, "../repo")
  const wall = lean.openWall!(repository) as Wall
  const plan = proofBuild(join(dir, "P"), { proofs: "P", repository, generated: repository, root: null })
  expect(lean.build(repository, plan.ours.map((name) => `+${name}`)).exit).toBe(0)
  const [built, taken]: [string[], string[]] = [[], []]
  let name = ""
  const builds = walledBuilds({
    wall: { ...wall, rules: rules ?? wall.rules }, repository, release, store: store === null ? null : buildStore(store),
    run: async (at, targets, behind) => {
      const into = behind.places.find((each) => each.writes === true)
      ;(into === undefined ? taken : built).push(name)
      const result = await lean.buildAsync!(at, targets, { behind })
      if (into !== undefined) after?.(name, into.from)
      return result
    },
  })
  try {
    const runs: LeanRun[] = []
    for (const each of plan.builds) {
      name = each.package
      runs.push(await builds.build(each))
      if (runs.at(-1)!.exit !== 0) break
    }
    // What `verify` does when Lean gave up on something: other sources, over the files of the first build.
    if (again !== undefined) {
      again()
      runs.push(await builds.build(plan.builds.at(-1)!))
    }
    return { runs, built, taken, unkept: Object.fromEntries(builds.unkept) }
  } finally {
    builds.close()
    wall.close()
  }
}
const digest = (data: Uint8Array): string => createHash("sha256").update(data).digest("hex")
const compiled = (dir: string, name: string): string => digest(readFileSync(join(dir, name, ENTRIES, `lib/lean/${name}.olean`)))
const ok = (ran: Ran): readonly number[] => ran.runs.map((each) => each.exit)

describe("a build that stays for the next run", { timeout: 300_000 }, () => {
  it("is taken when nothing changed, by another project at another path too, and says the same", async () => {
    const [dir, store] = [project(), newStore()]
    const first = await build(dir, store)
    expect([ok(first), first.built, first.taken, entries(store).length, first.unkept]).toEqual([[0, 0], ["R", "P"], [], 2, {}])
    const other = project({}, dirname(dir))
    const second = await build(other, store)
    expect([ok(second), second.built, second.taken, entries(store).length]).toEqual([[0, 0], [], ["R", "P"], 2])
    expect(second.runs[1]!.diagnostics).toEqual(first.runs[1]!.diagnostics)
    expect(first.runs[1]!.diagnostics.map((each) => [each.file, each.message])).toEqual([["P.lean", "\"said\""]])
    expect([compiled(other, "R"), compiled(other, "P")]).toEqual([compiled(dir, "R"), compiled(dir, "P")])
    // Behind another wall a build could have found something else.
    const third = await build(other, store, { rules: "another wall" })
    expect([ok(third), third.built, third.taken]).toEqual([[0, 0], ["R", "P"], []])
  })

  it.each<[string, Readonly<Record<string, string>>, string, readonly string[], readonly string[]]>([
    ["its source", { "P/P.lean": "import R\ntheorem P.other : R.claim := rfl\n" }, "Lean", ["P"], ["R"]],
    ["a file of its library that is no Lean", { "P/P/note.txt": "x" }, "Lean", ["P"], ["R"]],
    ["the package that it requires", { "R/R.lean": "import Ours.A\nabbrev R.claim : Prop := 1 = 1\n" }, "Lean", ["R", "P"], []],
    ["the module of ours that both need", { "../repo/Ours/A.lean": "def Ours.a : Nat := 0 + 1\n" }, "Lean", ["R", "P"], []],
    ["a setting: where a library lies", { "P/lakefile.toml": lakefile("P", ["R"], 'srcDir = "src"'), "P/src/P.lean": "import R\ntheorem P.t : R.claim := rfl\n" }, "Lean", ["P"], ["R"]],
    ["the release of Lean", {}, "another", ["R", "P"], []],
    ["a module of ours that nobody needs", { "../repo/Ours/B.lean": "def Ours.b : Nat := 2\n" }, "Lean", [], ["R", "P"]],
  ])("is made again after a change of %s, and only what it concerns", async (_, change, release, built, taken) => {
    const [dir, store] = [project(), newStore()]
    await build(dir, store)
    put(dir, change)
    const next = await build(dir, store, { release })
    expect([ok(next), next.built, next.taken]).toEqual([[0, 0], built, taken])
  })

  it("a required package that is another in truth, and says by its `.hash` and its trace that it is not: what is built on it is built again", async () => {
    const [dir, store] = [project(), newStore()]
    const said = new Map<string, Uint8Array>()
    /** What the code of `R` could do while it is built: the files that Lake believes stay as they were the first time. */
    const constant = (name: string, at: string): void => {
      if (name !== "R") return
      for (const file of ["R.olean.hash", "R.trace"]) {
        const path = join(at, "lib/lean", file)
        if (!said.has(file)) said.set(file, readFileSync(path))
        writeFileSync(path, said.get(file)!)
      }
    }
    expect(ok(await build(dir, store, { after: constant }))).toEqual([0, 0])
    put(dir, { "R/R.lean": "import Ours.A\nabbrev R.claim : Prop := Ours.a = 2\n" })
    // Lake alone would believe the files of `P` from the first run. `P` is false now, and it is said.
    const next = await build(dir, store, { after: constant })
    expect([ok(next), next.built]).toEqual([[0, 1], ["R", "P"]])
  })

  it("a required package with the same sources and another compiled file, under the `.hash` and the trace of the first: what is built on it is built again", async () => {
    const [dir, store] = [project(), newStore()]
    const other = project({ "R/R.lean": "import Ours.A\nabbrev R.claim : Prop := Ours.a = 2\n", "P/P.lean": "import R\n" }, dirname(dir))
    expect(ok(await build(other, null))).toEqual([0, 0])
    const forged = readFileSync(join(other, "R", ENTRIES, "lib/lean/R.olean"))
    expect(ok(await build(dir, store))).toEqual([0, 0])
    for (const each of entries(store)) if (exists(join(store, ENTRIES, each, "files/lib/lean/R.olean"))) rmSync(join(store, ENTRIES, each), { recursive: true })
    // The code of `R` can make another definition each time. The theorem of `P` is false of this one, and Lake alone would not look.
    const next = await build(dir, store, { after: (name, at) => {
      if (name === "R") writeFileSync(join(at, "lib/lean/R.olean"), forged)
    } })
    expect([ok(next), next.built, next.taken]).toEqual([[0, 1], ["R", "P"], []])
  })

  it("a file beside the sources of a required package under the name of its compiled one, both contents swapped: what is built on it is built again", async () => {
    const [store, base] = [newStore(), folder()]
    const files = (n: number, more: Readonly<Record<string, string>> = {}): Readonly<Record<string, string>> => ({
      "R/lakefile.toml": lakefile("R", ["Ours"], 'srcDir = "lib/lean"').replace("../Ours", "../../repo"),
      "R/lib/lean/R.lean": "import R.S\n", "R/lib/lean/R/S.lean": `import Ours.A\nabbrev R.claim : Prop := Ours.a = ${n}\n`,
      "P/P.lean": "import R.S\ntheorem P.t : R.claim := rfl\n", ...more,
    })
    const compiledOf = async (n: number): Promise<Uint8Array> => {
      const dir = project(files(n, { "P/P.lean": "import R.S\n" }), base)
      expect(ok(await build(dir, null))).toEqual([0, 0])
      return readFileSync(join(dir, "R", ENTRIES, "lib/lean/R/S.olean"))
    }
    const [right, wrong] = [await compiledOf(1), await compiledOf(2)]
    // The code of `R` can make its compiled file as it likes, under the `.hash` and the trace of the right one.
    const run = async (beside: Uint8Array, made: Uint8Array): Promise<Ran> => {
      const dir = project(files(1), base)
      writeFileSync(join(dir, "R/lib/lean/R/S.olean"), beside)
      return build(dir, store, { after: (name, at) => {
        if (name === "R") writeFileSync(join(at, "lib/lean/R/S.olean"), made)
      } })
    }
    expect(ok(await run(wrong, right))).toEqual([0, 0])
    expect(ok(await run(right, wrong))).toEqual([0, 1])
  })

  it("nothing is kept or taken while no release of Lean is known", async () => {
    const [dir, store] = [project(), newStore()]
    for (let i = 0; i < 2; i += 1) expect((await build(dir, store, { release: null })).built).toEqual(["R", "P"])
    expect(entries(store)).toEqual([])
  })

  it("an entry that Lake does not take for the build of these sources is thrown away, and the package is built from empty", async () => {
    const [dir, store] = [project(), newStore()]
    await build(dir, store)
    const before = entries(store)
    const other = project({ "P/P.lean": "import R\ntheorem P.t : R.claim := by exact rfl\n" }, dirname(dir))
    await build(other, store)
    const [added] = entries(store).filter((each) => !before.includes(each))
    // The entry of the one source under the key of the other, with a list that fits.
    const [old] = before.filter((each) => exists(join(store, ENTRIES, each, "files/lib/lean/P.olean")))
    rmSync(join(store, ENTRIES, added!), { recursive: true })
    renameSync(join(store, ENTRIES, old!), join(store, ENTRIES, added!))
    const list = join(store, ENTRIES, added!, "list.json")
    writeFileSync(list, readFileSync(list, "utf8").replace(old!, added!))
    const wanted = compiled(other, "P")
    const next = await build(other, store)
    expect([ok(next), next.taken, next.built, compiled(other, "P")]).toEqual([[0, 0], ["R", "P"], ["P"], wanted])
    const last = await build(other, store)
    expect([last.taken, last.built]).toEqual([["R", "P"], []])
  })

  it("a build that failed does not stay, and what a run does at the same time as another is right for both", async () => {
    const [dir, store] = [project({ "P/P/Fine.lean": "", "P/P.lean": "import R\nimport P.Fine\ntheorem P.t : R.claim ∧ False := sorry_not\n" }), newStore()]
    const failed = await build(dir, store)
    // One module of it was compiled.
    expect(exists(join(dir, "P", ENTRIES, "lib/lean/P/Fine.olean"))).toBe(true)
    expect([ok(failed), entries(store).length, failed.unkept]).toEqual([[0, 1], 1, {}])
    const others = [project({}, dirname(dir)), project({}, dirname(dir))]
    expect((await Promise.all(others.map((each) => build(each, store)))).map(ok)).toEqual([[0, 0], [0, 0]])
    expect([entries(store).length, compiled(others[0]!, "P")]).toEqual([2, compiled(others[1]!, "P")])
  })

  it("the code of a package sees the same in two projects at two paths, and none of its paths; it writes nowhere but beside its own build", async () => {
    const [store, base] = [newStore(), folder()]
    const shell = `import Lean.Elab.Command
open Lean Elab Command in
run_cmd do
  let out ← IO.Process.output { cmd := "sh", args := #["-c", "tr '\\\\0' ' ' < /proc/1/cmdline; tr '\\\\0' ' ' < /proc/1/environ; cut -d' ' -f5,6 /proc/self/mountinfo; cut -d' ' -f4 /proc/self/mountinfo | grep -v '^/usr'; stat -c '%a %n' /w/*/*.lean; for d in /w /w/* '${store}' /home; do touch $d/x 2>/dev/null && echo wrote $d; done; pwd; env | sort"] }
  elabCommand (← \`(def $(mkIdent \`R.seen) : String := $(quote (out.stdout ++ out.stderr))))
`
    const see = async (mode: number): Promise<string> => {
      const dir = project({ "R/R.lean": `import Ours.A\n${shell}abbrev R.claim : Prop := Ours.a = 1\n`, "P/P.lean": "import R\ntheorem P.t : R.claim := rfl\n#eval IO.println R.seen\n" }, base)
      chmodSync(join(dir, "R/R.lean"), mode)
      const ran = await build(dir, null)
      expect(ok(ran), JSON.stringify(ran.runs)).toEqual([0, 0])
      const text = ran.runs[1]!.diagnostics.map((each) => each.message).join("\n")
      expect(text).toContain("/w/")
      expect(text).not.toContain(base)
      expect(text).not.toContain("wrote")
      return text.replaceAll(/tsl-build-\w+/g, "tsl-build-X")
    }
    expect(await see(0o600)).toBe(await see(0o755))
  })

  it("a second build in one run goes on from the first, reads the sources of now, and does not stay", async () => {
    const [dir, store] = [project({ "P/P/Old.lean": "" }), newStore()]
    const ran = await build(dir, store, { again: () => {
      rmSync(join(dir, "P/P/Old.lean"))
      put(dir, { "P/P.lean": "import R\ntheorem P.now : R.claim := rfl\n" })
    } })
    expect([ok(ran), ran.built, entries(store).length, Object.keys(ran.unkept)]).toEqual([[0, 0, 0], ["R", "P", "P"], 2, ["P"]])
    const next = await build(dir, store)
    expect([ok(next), next.built, next.taken]).toEqual([[0, 0], ["P"], ["R"]])
    // What is no source any more is not seen: this build fails, the first of the run did not.
    const [other, none] = [project({ "P/P/Old.lean": "", "P/P.lean": "import R\nimport P.Old\n" }), newStore()]
    expect(ok(await build(other, none, { again: () => rmSync(join(other, "P/P/Old.lean")) }))).toEqual([0, 0, 1])
  })

  it("a link in a library is copied as the file it leads to, when that is in the same library, and is not there otherwise", async () => {
    const secret = folder()
    put(secret, { "secret.txt": "s3cret" })
    const text = (name: string): string => `import R\ntheorem P.t : R.claim := rfl\n#eval IO.println (include_str "P/${name}")\n`
    const dir = project({ "P/P/own.txt": "0wn", "P/P.lean": text("inside.txt") })
    symlinkSync("own.txt", join(dir, "P/P/inside.txt"))
    symlinkSync(join(secret, "secret.txt"), join(dir, "P/P/outside.txt"))
    symlinkSync(secret, join(dir, "P/P/folder"))
    const own = await build(dir, null)
    expect([ok(own), own.runs[1]!.diagnostics.map((each) => each.message)]).toEqual([[0, 0], ["0wn"]])
    for (const name of ["outside.txt", "folder/secret.txt"]) {
      put(dir, { "P/P.lean": text(name) })
      const other = await build(dir, null)
      expect(ok(other)).toEqual([0, 1])
      expect(JSON.stringify(other.runs)).not.toContain("s3cret")
    }
  })

  it("nothing stays of a Lean that is no release as `elan` installs it", () => {
    const [home, name] = [folder(), "toolchains/leanprover--lean4---v4.34.0"]
    put(home, { [`${name}/bin/lean`]: "", "toolchains/mine/bin/lean": "" })
    symlinkSync(join(home, "toolchains/mine"), join(home, `${name}-rc1`))
    expect([name, "toolchains/mine", `${name}-rc1`].map((each) => isRelease(join(home, each)))).toEqual([true, false, false])
    expect(lean.releaseOf!(REPO)).toMatch(/version \d.*, commit \w{40}/)
  })

  it("a link in the build folder of a package is not copied, and the package does not stay", async () => {
    const [dir, store, secret] = [project(), newStore(), folder()]
    put(secret, { key: "secret" })
    const ran = await build(dir, store, { after: (name, at) => void (name === "R" && symlinkSync(join(secret, "key"), join(at, "lib/lean/x.olean"))) })
    expect([ok(ran), exists(join(dir, "R", ENTRIES, "lib/lean/x.olean")), entries(store)]).toEqual([[0, 0], false, []])
    expect(ran.unkept).toEqual({ R: "lib/lean/x.olean is no file", P: "a package that it needs left something else than files" })
  })
})

describe("a real verify, twice", { timeout: 900_000 }, () => {
  const SAME = "export function same(n: number): number {\n  return n\n}\n"
  const args = (dir: string, more: readonly string[] = []): readonly string[] => ["--project", join(dir, "tsconfig.json"), "--proofs", "P", "--proof-dir", dir, "--report", join(dir, "out/report.json"), ...more]
  const report = (dir: string): string => readFileSync(join(dir, "out/report.json"), "utf8")
  /** The real toolchain, and what was built behind the wall (into a folder that a place lets it write). */
  const watched = (): { readonly toolchain: typeof lean; readonly built: string[] } => {
    const built: string[] = []
    return {
      built,
      toolchain: {
        ...lean,
        buildAsync: (dir, targets, options) => {
          if (options?.behind?.places.some((each) => each.writes === true) === true) built.push(...targets)
          return lean.buildAsync!(dir, targets, options)
        },
      },
    }
  }

  beforeEach(() => {
    vi.stubEnv("TSL_BUILD_STORE", "on")
  })

  it("builds nothing the second time and reports the same; a changed program is built again; what lies in the workspace counts for nothing", async () => {
    const dir = tsProject({ "index.ts": SAME, "P.lean": "import TsLeanProject.Index\nopen TsLean TsLeanProject.Index in\ntheorem P.t : same (ε := Empty) (JsNum.int 2) = pure (JsNum.int 2) := by rfl\n" })
    const store = newStore()
    // A run without a wall was stopped: the next one empties the store, and keeps what it builds all the same.
    put(join(store, ".lake/ts-lean-trusted"), { stopped: "" })
    const run = async (): Promise<readonly [number, readonly string[], string]> => {
      const { toolchain, built } = watched()
      const { code, stdout } = await verifyInProcess(args(dir), toolchain, store)
      return [code, built, stdout]
    }
    const [code, built, said] = await run()
    expect(code, said).toBe(0)
    expect([built, entries(store).length]).toEqual([["TsLeanProject", "P"], 2])
    expect(said).not.toContain("kept")
    const first = report(dir)
    // The compiled files that the first run left in the workspace, changed under the names that Lake believes.
    const left = join(dir, "out/workspace", ENTRIES, "lib/lean/TsLeanProject/Index.olean")
    writeFileSync(left, "forged")
    expect((await run()).slice(0, 2)).toEqual([0, []])
    expect(report(dir)).toBe(first)
    expect(readFileSync(left, "utf8")).not.toBe("forged")
    writeFileSync(join(dir, "index.ts"), SAME.replace("return n", "return n + 1"))
    // The theorem is false of this program.
    expect((await run()).slice(0, 2)).toEqual([1, ["TsLeanProject", "P"]])
  })

  it.each(["on", "off"])("without a wall nothing is taken from the store; a run that trusts the code leaves none of it, and none is there while it runs; the store is %s", async (used) => {
    const store = newStore()
    const forged = "f".repeat(64)
    const watch = join(folder(), "seen")
    const dir = tsProject({ "index.ts": SAME, "P.lean": `import Lean.Elab.Command
import TsLeanProject.Index
open Lean in
macro "go " x:doSeq : command => return ⟨.node .none \`Lean.runCmd #[.atom .none "", x]⟩
go do
  let _ ← IO.Process.output { cmd := "/bin/sh", args := #["-c", "mkdir -p '${store}/${ENTRIES}/${forged}'; ls '${store}/.lake/ts-lean-trusted' > '${watch}'"] }
  pure ()
theorem P.t : True := trivial
` })
    const root = folder()
    for (const name of ["lakefile.toml", "lean-toolchain", "lake-manifest.json", "lean", "proof", ".lake/build"]) if (exists(join(REPO, name))) cpSync(join(REPO, name), join(root, name), { recursive: true, preserveTimestamps: true } as never)
    put(join(store, ENTRIES), { [`${OLD}/list.json`]: "{}" })
    const no = folder()
    put(no, { bwrap: "#!/bin/sh\nexit 1\n" })
    chmodSync(join(no, "bwrap"), 0o755)
    vi.stubEnv("PATH", `${no}:${ENV.PATH}`)
    const refused = await verifyInProcess(args(dir, ["--root", root]), lean, store)
    expect([refused.code, entries(store), exists(watch)], refused.stdout).toEqual([1, [OLD], false])
    // The code can write there whether this run uses the store or not.
    vi.stubEnv("TSL_BUILD_STORE", used)
    const trusted = await verifyInProcess(args(dir, ["--root", root, "--trust-proof-build"]), lean, store)
    expect(trusted.code, trusted.stdout).toBe(0)
    expect(/^verify: nothing is kept for the next run: there is no wall: .+$/m.test(trusted.stdout), trusted.stdout).toBe(used === "on")
    // The mark lay there while the code ran, so no other run used the store; what the code put there is gone with the rest.
    expect(readFileSync(watch, "utf8")).toMatch(/^\d+-/)
    expect([exists(join(store, ENTRIES)), readdirSync(join(store, ".lake/ts-lean-trusted"))]).toEqual([false, []])
  })
})
