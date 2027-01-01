import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { beforeAll, describe, expect, it } from "vitest"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"
import { carry } from "../src/lean/carry.ts"
import { processToolchain, resolveLake } from "../src/lean/index.ts"
import type { LeanToolchain, Theirs } from "../src/lean/index.ts"
import { FORBIDDEN_EXTENSIONS, auditLibrary, compiledJudge, withJudge } from "../src/lean/judge.ts"
import type { Introspection } from "../src/lean/judge.ts"
import { callsOver } from "../src/lean/adapter.ts"
import { step } from "../src/pipeline/steps.ts"
import { corpusTarget } from "../src/pipeline/target.ts"
import { EMPTY_MANIFEST, runVerifyPipeline } from "../src/pipeline/verify.ts"
import { PROGRAM, instead, toolchainFolder } from "./support/carrier.ts"
import { dataOf, entriesOf, list, num, text } from "./support/plain-data.ts"
import type { Entry } from "./support/plain-data.ts"
import { REPO, removeScratch, verifyInProcess } from "./support/verify-run.ts"
import { folder, project } from "./support/walled-library.ts"

await sharedLean("TsLean", "TsLeanJudge")

/* T-P6-474: what the report says of a proof library comes from no program that opened a compiled file of it. The readers here that do not do their work
 * are small scripts of ours. */

removeScratch()

const SOURCES = {
  "lakefile.toml": `name = "carried"\n${["G", "P", "Q"].map((lib) => `\n[[lean_lib]]\nname = "${lib}"\n`).join("")}`,
  "lean-toolchain": readFileSync(join(REPO, "lean-toolchain"), "utf8"),
  "G.lean": "def G.f (n : Nat) : Nat := n + 0\n",
  "P.lean": `import G
import P.In
def P.Same (a b : Nat) : Prop := a = b
infix:50 " === " => P.Same
theorem P.t (n : Nat) : G.f n = n := rfl
theorem P.own (n : Nat) : n === n := rfl
theorem P.nobody (n : Nat) (h : n < 0) : G.f n = 1 := absurd h (Nat.not_lt_zero n)
`,
  "P/In.lean": "theorem P.In.t : 1 = 1 := rfl\n",
  "Q.lean": `import Q.In
def Q.other (n : Nat) : Nat := n
@[implemented_by Q.other] def Q.f (n : Nat) : Nat := n + 0
theorem Q.bad : Q.f 1 = 2 := sorry
`,
  "Q/In.lean": "theorem Q.In.t : 1 = 1 := rfl\n",
}

describe("with the real Lean", { timeout: 900_000 }, () => {
  let dir = ""
  let judging: LeanToolchain
  const data = new Map<string, Uint8Array>()
  const theirs = (lib: string, program: string): Theirs => ({ program, modules: [lib, `${lib}.In`], packages: [dir], known: ["G"], counted: FORBIDDEN_EXTENSIONS.map(([name]) => name) })

  beforeAll(async () => {
    dir = folder()
    for (const [name, source] of Object.entries(SOURCES)) {
      mkdirSync(dirname(join(dir, name)), { recursive: true })
      writeFileSync(join(dir, name), source)
    }
    const lean = processToolchain(resolveLake())
    judging = withJudge(lean, await compiledJudge(lean, REPO))
    const run = lean.build(dir, ["G", "P", "Q"])
    expect(run.exit, run.diagnostics.map((d) => d.message).join("\n")).toBe(0)
  }, 900_000)

  /** What the kernel audit says of `lib`, read by `program`. */
  const audited = (lib: string, program: string) => {
    const audit = auditLibrary({ ...judging, inspect: (workspace, asked, options) => judging.inspect(workspace, asked, { ...options, theirs: theirs(lib, program) }) }, dir, lib)
    return { clean: audit.clean, findings: audit.findings.map((f) => `${f.kind} ${"decl" in f ? f.decl ?? "" : ""}`.trim()).sort(), why: audit.findings.flatMap((f) => (f.kind === "incomplete" ? [f.detail] : [])).join("\n") }
  }
  /** The data of `lib`, as our own program gives it. */
  const given = (lib: string): Uint8Array => {
    const kept = data.get(lib)
    if (kept !== undefined) return kept
    const copy = join(folder(), "data")
    audited(lib, instead({ take: `cp "$2" '${copy}'` }))
    const bytes = readFileSync(copy) as unknown as Uint8Array
    data.set(lib, bytes)
    return bytes
  }
  /** A reader that says `bytes`. */
  const saying = (bytes: Uint8Array): string => {
    const file = join(folder(), "said")
    writeFileSync(file, bytes)
    return instead({ give: `exec cat '${file}'` })
  }
  /** The data of `lib` with other entries. */
  const changed = (lib: string, change: (entries: readonly Entry[], names: readonly string[]) => readonly (Entry | readonly number[])[]): string => {
    const { entries, names } = entriesOf(given(lib))
    const made = change(entries, names)
    return saying(dataOf(made))
  }
  /** The data of `P` with a theorem of the name `path` more, in its last module, that says `type` and has the proof `value`. */
  const claiming = (path: string, type: string, value: string): string =>
    changed("P", (entries, all) => {
      const terms = entries.filter((each) => each.kind >= 10 && each.kind <= 27).length
      const levels = entries.filter((each) => each.kind >= 3 && each.kind <= 6).length + 1
      const more: (readonly number[])[] = []
      let names = all.length
      const name = (dotted: string): number => dotted.split(".").reduce((under, part) => (more.push([1, ...num(under), ...text(part)]), names++), 0)
      const [own, t, v] = [path, type, value].map(name) as [number, number, number]
      more.push([12, ...num(t), ...list([])], [12, ...num(v), ...list([])], [32, ...num(own), ...list([]), ...num(terms), ...list([num(own)]), ...num(terms + 1)])
      return [...entries.slice(0, -1), ...more, [50, ...[2, names, levels, terms + 2].flatMap(num)]]
    })

  async function verified(program: string | null, wrap: (tc: LeanToolchain) => LeanToolchain = (tc) => tc) {
    const { buildAsync: _, ...toolchain } = processToolchain(resolveLake())
    const base = corpusTarget(dir, { lakeRoot: dir, proofs: "P" })
    const MAP = { version: "tsl-map/1" as const, module: "g.ts", entries: [{ tsirId: "v:g.ts#f", lean: "G.f", kind: "function" as const, leanLine: 1, ts: null, spanSource: null }], refused: [] }
    const evidence = await runVerifyPipeline({
      ...base,
      repository: REPO,
      layout: { ...base.layout, leanRoot: "G" },
      translateNeedsExtract: false,
      extract: async () => step("extract", "pass", "fixed", [], { tsirDir: "/unused" }),
      translate: () => step("translate", "pass", "fixed", [], { manifest: EMPTY_MANIFEST, modules: [], maps: [MAP], leanModules: new Map([[MAP.module, "G"]]), leanImports: new Map(), operations: new Map(), declarationsAt: null }),
      builds: ["G", "P"].map((lib) => ({ cwd: dir, targets: [lib] })),
      audits: ["G", "P"].map((lib) => ({ cwd: dir, lib })),
      proofs: "P",
    }, { toolchain: wrap({ ...toolchain, ...(program === null ? {} : { carrier: async () => program }) }) })
    return {
      steps: evidence.steps.map((s) => s.status).join(" "),
      said: evidence.steps.map((s) => s.detail),
      failures: evidence.steps.flatMap((s) => s.failures.map((f) => f.message)),
      theorems: (evidence.introspection as Introspection | null)?.theorems ?? [],
    }
  }
  let kept: ReturnType<typeof verified> | undefined
  const unaltered = (): ReturnType<typeof verified> => (kept ??= verified(null))
  const PASS = "pass pass pass pass pass"

  it("the judge opens no compiled file of the library: it says the same when they are gone. A statement is printed without the library's own notation, as before", async () => {
    const files = ["P", "P/In"].map((each) => join(dir, `.lake/build/lib/lean/${each}.olean`))
    const gone = instead({ take: files.map((file) => `mv '${file}' '${file}.gone'`).join("\n") })
    const back = (tc: LeanToolchain): LeanToolchain => ({
      ...tc,
      inspect(...args) {
        try {
          return tc.inspect(...args)
        } finally {
          for (const file of files) renameSync(`${file}.gone`, file)
        }
      },
    })
    const plain = await unaltered()
    const without = await verified(gone, back)
    expect(plain.steps).toBe(PASS)
    expect({ ...without, said: [] }).toEqual({ ...plain, said: [] })
    expect(plain.said[2]).toMatch(/^lake build G P: ok; \d+ declarations of 2 modules read as plain data, without what \d+ extensions say there for tactics, the compiler and the printer$/)
    const direct = await verified(null, ({ carrier: _, ...tc }) => tc)
    expect(direct.said[2]).toBe("lake build G P: ok")
    expect({ ...plain, said: [] }).toEqual({ ...direct, said: [] })
    expect(Object.fromEntries(plain.theorems.map((t) => [t.name, t.statement]))).toEqual({ "P.t": "∀ (n : Nat), G.f n = n", "P.own": "∀ (n : Nat), P.Same n n", "P.nobody": "∀ (n : Nat), n < 0 → G.f n = 1", "P.In.t": "1 = 1" })
    // Nobody can give the premise of this one (T-P6-848). That is asked last, in a process of its own, which finds no file of the library either.
    for (const run of [plain, without, direct]) expect(run.theorems.filter((t) => t.never !== undefined).map((t) => [t.name, t.never])).toEqual([["P.nobody", 1]])
  })

  it("a reader that fails when the verdict stands takes only the remark away", async () => {
    const calls = join(folder(), "calls")
    const plain = await unaltered()
    const once = await verified(instead({ take: `[ -e '${calls}' ] && exit 7\n: > '${calls}'` }))
    expect(once.steps).toBe(PASS)
    expect(once.failures).toEqual([])
    expect(once.theorems).toEqual(plain.theorems.map(({ never: _, ...t }) => t))
  })

  it("a reader that crashes: the step fails with its reason, and nothing is claimed", async () => {
    const calls = join(folder(), "calls")
    const r = await verified(instead({ give: `echo asked >> '${calls}'\nkill -s SEGV $$` }))
    expect(r.steps).toBe("pass pass pass fail fail")
    // It is asked once, and the reason is said once.
    expect(r.failures.filter((each) => each.startsWith("the declarations of the proof library could not be read, so nothing is known of it"))).toHaveLength(1)
    expect(readFileSync(calls, "utf8")).toBe("asked\n")
    expect(r.theorems).toEqual([])
  })

  it("a module that the reader says nobody imports: it was built, so the audit fails", async () => {
    const r = await verified(changed("P", (entries, names) => entries.map((each) => (each.kind === 40 && names[each.of] === "P" ? [40, ...num(each.of), ...list([num(names.indexOf("G"))])] : each))))
    expect(r.steps.split(" ")[3]).toBe("fail")
    expect(r.failures).toContain("the module P.In of the proof library was built, and the audit did not find it among what the library imports")
  })

  it("a module that the reader says to import what nobody knew: the audit fails and names it, and no such file is opened", () => {
    // Each of these names comes before the second module in the data.
    const importing = (name: string): string => changed("P", (entries, names) => entries.map((each) => (each.kind === 40 && names[each.of] === "P.In" ? [40, ...num(each.of), ...list([num(names.indexOf(name))])] : each)))
    expect(() => audited("P", importing("P.Same"))).toThrow("a module of it imports P.Same, which is no module of the library or of Lean, and none that its sources lead to")
    expect(audited("P", importing("G"))).toEqual({ clean: true, findings: [], why: "" })
    expect(audited("P", importing("Init"))).toEqual({ clean: true, findings: [], why: "" })
  })

  it("a false claim in the true form: the kernel refuses it", () => {
    expect(audited("P", claiming("P.more", "True", "True.intro"))).toEqual({ clean: true, findings: [], why: "" })
    expect(audited("P", claiming("P.more", "False", "True.intro"))).toEqual({ clean: false, findings: ["replay P.more"], why: "" })
  })

  it.each(["Nat.add_comm", "G.f"])("a declaration with a name that is taken, %s, is refused", (name) => {
    const { clean, why } = audited("P", claiming(name, "True", "True.intro"))
    expect(clean).toBe(false)
    expect(why).toContain(`environment already contains '${name}'`)
  })

  it("the reader says other lines: no theorem is more or less proved for it", async () => {
    const plain = await unaltered()
    const r = await verified(changed("P", (entries) => entries.map((each) => (each.kind === 47 ? [47, ...num(each.of), ...[7, 0, 7, 9, 7, 0, 7, 9, 0, 9, 0, 9].flatMap(num)] : each))))
    const unplaced = (of: typeof r) => of.theorems.map(({ line: _, ...said }) => said)
    expect([r.steps, r.failures, unplaced(r)]).toEqual([plain.steps, plain.failures, unplaced(plain)])
    expect(new Set(r.theorems.map((t) => t.line))).toEqual(new Set([7]))
  })

  it("the reader says that an unproved theorem is of another module, or that no extension is filled: the library is as little clean as before", () => {
    const honest = audited("Q", PROGRAM)
    expect(honest).toEqual({ clean: false, findings: ["extension", "source-attribute", "source-token", "source-token", "uses-axiom Q.bad"], why: "" })
    const moved = changed("Q", (entries, names) => {
      const bad = entries.find((each) => each.kind === 32 && names[each.of] === "Q.bad")!
      return [...entries.filter((each) => each !== bad).slice(0, -1), bad, entries.at(-1)!]
    })
    expect(audited("Q", moved)).toEqual(honest)
    // The word that fills it is in the source, and is found there.
    const unfilled = changed("Q", (entries) => entries.filter((each) => each.kind !== 48))
    expect(audited("Q", unfilled)).toEqual({ ...honest, findings: honest.findings.filter((each) => each !== "extension") })
  })

  describe("the two calls themselves", () => {
    const { run } = callsOver({ start: () => null, ended: () => {} }, resolveLake())
    const why = (program: string, more: Partial<Theirs> = {}, limitMs = 60_000): string => {
      try {
        carry({ theirs: { ...theirs("P", program), ...more }, ours: [join(REPO, ".lake/build/lib/lean")], toolchain: toolchainFolder(), wall: null, env: {}, run, limitMs }).remove()
        return "carried"
      } catch (error) {
        return (error as Error).message.replace(/^the declarations of the proof library could not be read, so nothing is known of it: /, "").replace(/ \(tsl-carry\)$/, "")
      }
    }
    it("each of them ends in time, whole and without an error, or nothing is known", () => {
      expect(why(PROGRAM)).toBe("carried")
      expect(why(instead({ give: "exec sleep 60" }), {}, 1500)).toBe("tsl-carry give did not end within 1500 ms")
      // Its giver has nothing to do: a loaded machine does not get through the real one in this time.
      expect(why(instead({ give: "exit 0", take: "exec sleep 60" }), {}, 1500)).toBe("tsl-carry take did not end within 1500 ms")
      expect(why(instead({ give: "echo no >&2; exit 3" }))).toBe("tsl-carry give ended with code 3: no")
      expect(why(instead({ give: "exit 0" }))).toBe("tsl-carry take ended with code 1: uncaught exception: at byte 0: it does not begin as this form does")
      expect(why(instead({ give: "echo something else; exit 0" }))).toBe("tsl-carry take ended with code 1: uncaught exception: at byte 0: it does not begin as this form does")
      expect(why(join(dir, "nothing"))).toMatch(/nothing/)
    })
    it("modules that are not there, or are named as ours or Lean's, or have another file than their build made", () => {
      expect(why(PROGRAM, { modules: ["P", "P.No"] })).toContain("the compiled file of the module P.No is in none of")
      expect(why(PROGRAM, { modules: ["TsLean.More"] })).toContain("its modules are named TsLean…, as those in")
      expect(why(PROGRAM, { modules: ["Lean.More"] })).toContain("its modules are named Lean…, as those in")
      const file = join(dir, ".lake/build/lib/lean/P/In.olean")
      const bytes = readFileSync(file) as unknown as Uint8Array
      try {
        writeFileSync(file, bytes.subarray(0, bytes.length - 8))
        expect(why(PROGRAM)).toContain(`${file} is not the file that the build of P.In made`)
      } finally {
        writeFileSync(file, bytes)
      }
      expect(why(PROGRAM)).toBe("carried")
    })
  })
})

it("behind the wall: the reader finds the compiled files and no source, and the judge finds neither", { timeout: 900_000 }, async () => {
  const { dir, args } = project("")
  const lean = processToolchain(resolveLake())
  const seen: string[] = []
  const r = await verifyInProcess(args, {
    ...lean,
    carrier: async () => instead({ give: `ls '${dir}/out/workspace/tsl-proofs' >&2; [ -e '${dir}/out/workspace/tsl-proofs/P.lean' ] && exit 9\n(: > '${dir}/written') 2>/dev/null && exit 8\nexit 7` }),
    inspect(workspace, program, options) {
      seen.push(...(options?.reads ?? []), ...(options?.folders ?? []))
      return lean.inspect(workspace, program, options)
    },
  })
  expect(r.code).toBe(1)
  expect(r.stdout).toContain("tsl-carry give ended with code 7")
  expect(seen.length).toBeGreaterThan(0)
  expect(seen.filter((each) => each.includes("tsl-proofs"))).toEqual([])
})
