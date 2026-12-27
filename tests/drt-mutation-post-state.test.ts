import { spawn, spawnSync } from "node:child_process"
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { afterAll, describe, expect, it, vi } from "vitest"
import {
  EQUIVALENT,
  POST_OPS,
  POST_SHAPES,
  backwardDecls,
  corpusFiles,
  emptyPostClasses,
  emptyPostMessages,
  enumeratePostState,
  judgePost,
  leanCorpus,
  main,
  postMutantTexts,
  postTargets,
} from "../scripts/drt-mutation.mjs"
import { APP_PATH, PROGRAM_SOURCES, appCorpus, programLean } from "../packages/cli/test/support/drt-post-state-program.ts"

/* T-RUN-11 (T-RUN-06 follow-up, ADR-EL-012, ADR-EL-014) and T-RUN-12: the post-state mutant class of
 * `scripts/drt-mutation.mjs`.
 *
 * The first four describes are PURE: no process is spawned. The last three spawn the script as a process (T-RUN-12):
 * `main()` against a stubbed empty program and against corpus-shaped roots (cheap: nothing is built), and the real runs,
 * the oracle rebuilt per mutant and the DRT gate against it, over the synthetic program as a fallback, as an app of a
 * corpus-shaped root, and with a mutant that does not compile.
 *
 * The program is the synthetic backward program of T-RUN-06 (`packages/cli/test/support/drt-post-state-program.ts`),
 * translated in this process: its generated module and oracle are the text the mutants edit. */

const REPO = resolve(import.meta.dirname, "..")
const LEAN = programLean()
const BY_FILE = new Map(LEAN.map((f) => [f.file, f.text]))
const MODULE_FILE = LEAN[0]!.file
const ORACLE_FILE = LEAN[1]!.file
const MUTANTS = enumeratePostState(LEAN)
const byId = (id: string) => MUTANTS.find((m) => m.id === id)!

/** The lines of `after` that are not the same, in order, as those of `before` (a line-wise diff by a common prefix and
 * suffix: every mutant edits a few lines of one block). */
function changedLines(before: string, after: string): { readonly removed: string[]; readonly added: string[] } {
  const a = before.split("\n")
  const b = after.split("\n")
  let head = 0
  while (head < a.length && head < b.length && a[head] === b[head]) head += 1
  let tail = 0
  while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail += 1
  return { removed: a.slice(head, a.length - tail), added: b.slice(head, b.length - tail) }
}

const scratch: string[] = []
afterAll(() => {
  for (const d of scratch) rmSync(d, { recursive: true, force: true })
})

describe("the post-state mutants of the synthetic backward program (enumeration by structure)", () => {
  it("finds exactly the expected sites: one per class and target, none for a forward declaration", () => {
    expect(MUTANTS.map((m) => m.id)).toEqual([
      "post-ok-stale:backward.ts#bump:c",
      "post-short:backward.ts#bump",
      "post-long:backward.ts#bump",
      "post-ok-stale:backward.ts#bumpGuarded:c",
      "post-throw-stale:backward.ts#bumpGuarded:c",
      "post-short:backward.ts#bumpGuarded",
      "post-long:backward.ts#bumpGuarded",
      "post-ok-stale:backward.ts#drain:src",
      "post-ok-stale:backward.ts#drain:dst",
      "post-swapped:backward.ts#drain:src+dst",
      "post-short:backward.ts#drain",
      "post-long:backward.ts#drain",
      "post-ok-stale:backward.ts#setLevel:o",
      "post-short:backward.ts#setLevel",
      "post-long:backward.ts#setLevel",
    ])
    expect(POST_OPS).toEqual(["post-ok-stale", "post-throw-stale", "post-swapped", "post-short", "post-long"])
    expect(new Set(MUTANTS.map((m) => m.id)).size).toBe(MUTANTS.length)
    // `peek` (reads only) and `useBump` (a forward caller whose own variable is written back) are not targets.
    expect(MUTANTS.filter((m) => /#(peek|useBump)\b/.test(m.id))).toEqual([])
    for (const op of POST_OPS) expect(MUTANTS.filter((m) => m.op === op).length, op).toBeGreaterThan(0)
    expect(emptyPostClasses(MUTANTS)).toEqual([])
  })

  it("the throw path: only a declaration with a post-state `throwJs` gets a post-throw-stale mutant", () => {
    expect(MUTANTS.filter((m) => m.op === "post-throw-stale").map((m) => m.id)).toEqual(["post-throw-stale:backward.ts#bumpGuarded:c"])
    // `bump` and `drain` never throw; `bumpGuarded` has both paths.
    expect(MUTANTS.filter((m) => m.op === "post-ok-stale" && m.decl === "bumpGuarded")).toHaveLength(1)
  })

  it("every mutant records its declaration key and the kinds that kill it", () => {
    for (const m of MUTANTS) {
      expect(m.key, m.id).toBe(`v:backward.ts#${m.decl}`)
      expect(m.target, m.id).toBe(`backward.ts#${m.decl}`)
      expect(m.expected, m.id).toEqual(m.op === "post-ok-stale" ? ["post/ok"] : m.op === "post-throw-stale" ? ["post/throw"] : m.op === "post-swapped" ? ["post/ok", "post/throw"] : ["harness"])
    }
  })

  it("the mutated texts differ from the original at exactly the intended site", () => {
    const text = (id: string, file: string) => postMutantTexts(byId(id), BY_FILE).get(file)!
    const orig = (file: string) => BY_FILE.get(file)!

    // post-ok-stale: the entry value is bound before the parameter is re-bound, and the ok tuple reads it.
    let d: ReturnType<typeof changedLines>
    expect(postMutantTexts(byId("post-ok-stale:backward.ts#bump:c"), BY_FILE).size).toBe(1)
    const bump = text("post-ok-stale:backward.ts#bump:c", MODULE_FILE)
    expect(bump).toContain("    let stale_c := c\n    let mut c := c\n    let add_1")
    expect(bump).toContain("    return (c.n, stale_c)")
    expect(bump.split("\n")).toHaveLength(orig(MODULE_FILE).split("\n").length + 1)

    // The same mutant leaves the throw path of the same declaration alone, and vice versa.
    const guardedOk = text("post-ok-stale:backward.ts#bumpGuarded:c", MODULE_FILE)
    expect(guardedOk).toContain("    return (c.n, stale_c)")
    expect(guardedOk).toContain("limit\")), c)")
    const guardedThrow = text("post-throw-stale:backward.ts#bumpGuarded:c", MODULE_FILE)
    expect(guardedThrow).toContain("\"limit\")), stale_c)")
    expect(guardedThrow).not.toBe(guardedOk)
    d = changedLines(orig(MODULE_FILE), guardedThrow)
    expect(d.removed.filter((l) => l.includes("throwJs"))).toHaveLength(1)
    expect(d.added.filter((l) => l.includes("throwJs"))).toEqual([expect.stringContaining("stale_c)")])
    // The ok-path return of that mutant is untouched.
    expect(guardedThrow).toContain("    return (c.n, c)")

    // post-ok-stale of ONE parameter of a pair: the other keeps its post-state.
    expect(text("post-ok-stale:backward.ts#drain:src", MODULE_FILE)).toContain("    return (dst.n, (stale_src, dst))")
    expect(text("post-ok-stale:backward.ts#drain:dst", MODULE_FILE)).toContain("    return (dst.n, (src, stale_dst))")

    // post-swapped: exactly the one post tuple changes, two names exchanged; no line is added.
    const swapped = text("post-swapped:backward.ts#drain:src+dst", MODULE_FILE)
    d = changedLines(orig(MODULE_FILE), swapped)
    expect(d).toEqual({ removed: ["    return (dst.n, (src, dst))"], added: ["    return (dst.n, (dst, src))"] })
    expect(swapped).not.toBe(orig(MODULE_FILE))

    // post-short: the oracle's post list loses its last value; the generated module is not touched.
    const short = postMutantTexts(byId("post-short:backward.ts#drain"), BY_FILE)
    expect([...short.keys()]).toEqual([ORACLE_FILE])
    d = changedLines(orig(ORACLE_FILE), short.get(ORACLE_FILE)!)
    expect(d.removed).toHaveLength(1)
    expect(d.removed[0]).toContain("(fun (p0, p1) => [TsLeanProject.Backward.Codec.enc_Record_Counter p0, TsLeanProject.Backward.Codec.enc_Record_Counter p1])")
    expect(d.added[0]).toContain("(fun (p0, p1) => [TsLeanProject.Backward.Codec.enc_Record_Counter p0])")
    d = changedLines(orig(ORACLE_FILE), postMutantTexts(byId("post-short:backward.ts#bump"), BY_FILE).get(ORACLE_FILE)!)
    expect(d.added[0]).toContain("(fun p0 => [])")

    // post-long (T-RUN-12): the oracle's post list gains one value (the last again); the generated module is not touched,
    // and the line differs from the original at exactly that site (the list grows, nothing else moves).
    const enc = "TsLeanProject.Backward.Codec.enc_Record_Counter"
    const long = postMutantTexts(byId("post-long:backward.ts#drain"), BY_FILE)
    expect([...long.keys()]).toEqual([ORACLE_FILE])
    d = changedLines(orig(ORACLE_FILE), long.get(ORACLE_FILE)!)
    expect(d.removed).toHaveLength(1)
    expect(d.added).toEqual([d.removed[0]!.replace(`${enc} p1])`, `${enc} p1, ${enc} p1])`)])
    expect(d.added[0]).toContain(`(fun (p0, p1) => [${enc} p0, ${enc} p1, ${enc} p1])`)
    d = changedLines(orig(ORACLE_FILE), postMutantTexts(byId("post-long:backward.ts#bump"), BY_FILE).get(ORACLE_FILE)!)
    expect(d.added[0]).toContain(`(fun p0 => [${enc} p0, ${enc} p0])`)
    // The value count of the entry grows by exactly one, whatever the declaration.
    const values = (line: string) => line.match(/enc_Record_/g)!.length
    for (const m of MUTANTS.filter((x) => x.op === "post-long")) {
      expect(m.edits, m.id).toHaveLength(1)
      expect(values(m.edits[0]!.mutated), m.id).toBe(values(m.edits[0]!.original) + 1)
    }
  })

  it("every mutant changes the text of every file it edits, and only those files", () => {
    for (const m of MUTANTS) {
      const texts = postMutantTexts(m, BY_FILE)
      expect([...texts.keys()].sort(), m.id).toEqual([...new Set(m.edits.map((e) => e.file))].sort())
      for (const [file, text] of texts) expect(text, m.id).not.toBe(BY_FILE.get(file))
      for (const e of m.edits) expect(e.mutated, m.id).not.toBe(e.original)
    }
  })

  it("a swap exchanges two DIFFERENT components (never a parameter with itself), and only parameters of one type", () => {
    const m = byId("post-swapped:backward.ts#drain:src+dst")
    expect(m.params[0]).not.toBe(m.params[1])
    expect(m.edits).toHaveLength(1)
    expect(m.edits[0]!.mutated).not.toBe(m.edits[0]!.original)
    // Two mutated parameters of different types: the exchange would not compile, so there is no swapped mutant.
    const text = [
      "namespace Demo",
      "-- generated from demo.ts — do not edit",
      "def two (a : T.A) (b : T.B) : TsLean.JsResult (Empty × T.A × T.B) (TsLean.JsNum × T.A × T.B) :=",
      "  do",
      "    let mut a := a",
      "    let mut b := b",
      "    return (x, (a, b))",
      "end Demo",
    ].join("\n")
    expect(enumeratePostState([{ file: "Demo.lean", text }]).map((x) => x.op)).toEqual(["post-ok-stale", "post-ok-stale"])
  })

  it("a swap of names of different lengths exchanges both ranges of the same line (offsets do not drift)", () => {
    const text = [
      "namespace Demo",
      "-- generated from demo.ts — do not edit",
      "def two (a : T) (longer_name : T) : TsLean.JsResult (E × T × T) (TsLean.JsNum × T × T) :=",
      "  do",
      "    let mut a := a",
      "    let mut longer_name := longer_name",
      "    return (v, (a, longer_name))",
      '    throwJs ((enc "x"), (a, longer_name))',
      "end Demo",
    ].join("\n")
    const swapped = enumeratePostState([{ file: "Demo.lean", text }]).find((m) => m.op === "post-swapped")!
    const out = postMutantTexts(swapped, new Map([["Demo.lean", text]])).get("Demo.lean")!
    expect(out).toContain("    return (v, (longer_name, a))")
    expect(out).toContain('    throwJs ((enc "x"), (longer_name, a))')
    expect(swapped.edits.map((e) => e.line)).toEqual([7, 8])
  })

  it("a tuple followed by more text is not the post-state of a return", () => {
    const text = [
      "namespace Demo",
      "-- generated from demo.ts — do not edit",
      "def tail (c : T) : TsLean.JsResult (E × T) (TsLean.JsNum × T) :=",
      "  do",
      "    let mut c := c",
      "    return (c.n, c).fst",
      "end Demo",
    ].join("\n")
    expect(enumeratePostState([{ file: "Demo.lean", text }])).toEqual([])
  })

  it("a name is not a site: renaming the declarations and parameters changes no site count", () => {
    const renamed = LEAN.map((f) => ({ file: f.file, text: f.text.replaceAll("bump", "rename_a").replaceAll("drain", "rename_b").replaceAll(/\bc\b/g, "cc").replaceAll(/\bsrc\b/g, "from_").replaceAll("setLevel", "zz") }))
    const found = enumeratePostState(renamed)
    expect(found.map((m) => m.op)).toEqual(MUTANTS.map((m) => m.op))
    expect(found.some((m) => m.id.includes("rename_a"))).toBe(true)
  })

  it("reads a flat post tuple, a string with brackets in the thrown value, and picks a name the declaration does not use", () => {
    const text = [
      "namespace Demo",
      "-- generated from demo.ts — do not edit",
      "def three (a : T) (b : T) (c : T) : TsLean.JsResult (X × T × T × T) (Y × T × T × T) :=",
      "  do",
      "    let mut a := a",
      "    let mut b := b",
      "    let mut c := c",
      "    let stale_a := 1",
      '    if x then throwJs (enc ")),(" , a, b, c)',
      "    return (v, a, (b, c))",
      "end Demo",
    ].join("\n")
    const decls = backwardDecls(text)
    expect(decls.map((d) => [d.decl, d.mutated.map((p) => p.name)])).toEqual([["three", ["a", "b", "c"]]])
    const found = enumeratePostState([{ file: "Demo.lean", text }])
    expect(found.filter((m) => m.op === "post-throw-stale").map((m) => m.params)).toEqual([["a"], ["b"], ["c"]])
    const a = postMutantTexts(found.find((m) => m.id === "post-ok-stale:demo.ts#three:a")!, new Map([["Demo.lean", text]])).get("Demo.lean")!
    // `stale_a` is taken by the declaration: the entry value gets another name.
    expect(a).toContain("let stale_a_ := a")
    expect(a).toContain("return (v, stale_a_, (b, c))")
    expect(found.filter((m) => m.op === "post-swapped").map((m) => m.params)).toEqual([["a", "b"], ["a", "c"], ["b", "c"]])
  })

  it("a declaration that rebinds no parameter, or whose result is not a JsResult, or whose tuple is not its post-state, is not a target", () => {
    const text = [
      "namespace Demo",
      "-- generated from demo.ts — do not edit",
      "def forward {ε : Type} (c : T) : TsLean.JsResult ε TsLean.JsNum :=",
      "  do",
      "    let mut local := 1",
      "    return (c.n, c)",
      "def pureFn (c : T) : TsLean.JsNum :=",
      "  do",
      "    let mut c := c",
      "    return (c.n, c)",
      "def computed (c : T) : TsLean.JsResult (E × T) (TsLean.JsNum × T) :=",
      "  do",
      "    let mut c := c",
      "    return (c.n, { c with n := 1 })",
      "end Demo",
    ].join("\n")
    expect(enumeratePostState([{ file: "Demo.lean", text }])).toEqual([])
    expect(backwardDecls(text).map((d) => d.decl)).toEqual(["computed"])
  })

  it("a stale site is refused (the file moved since the enumeration)", () => {
    const m = byId("post-swapped:backward.ts#drain:src+dst")
    const moved = new Map(BY_FILE)
    moved.set(MODULE_FILE, BY_FILE.get(MODULE_FILE)!.replace("return (dst.n, (src, dst))", "return (dst.n, (src, dst)) -- moved"))
    expect(() => postMutantTexts(m, moved)).toThrow(/stale site post-swapped/)
    expect(() => postMutantTexts(m, new Map())).toThrow(/no text for/)
  })
})

describe("an empty post class fails loudly (never a silent pass)", () => {
  const forward = [
    "namespace Demo",
    "-- generated from demo.ts — do not edit",
    "def peek {ε : Type} (c : T) : TsLean.JsResult ε TsLean.JsNum :=",
    "  do",
    "    return c.n",
    "end Demo",
  ].join("\n")

  it("a text without a backward function has no site", () => {
    expect(enumeratePostState([{ file: "Demo.lean", text: forward }])).toEqual([])
    expect(backwardDecls(forward)).toEqual([])
  })

  it("no target in the corpus AND none in the program: every class is named, with `0 targets`", () => {
    const post = postTargets({ corpus: [{ file: "Demo.lean", text: forward }], synthetic: [] })
    expect(post).toEqual({ program: "synthetic", mutants: [] })
    expect(emptyPostClasses(post.mutants)).toEqual([...POST_OPS])
    const messages = emptyPostMessages(post)
    expect(messages).toHaveLength(5)
    for (const op of POST_OPS) expect(messages.find((m) => m.includes(`${op}: 0 targets`)), op).toBeDefined()
  })

  it("a class missing from the targets is reported alone", () => {
    const withoutThrow = MUTANTS.filter((m) => m.op !== "post-throw-stale")
    expect(emptyPostClasses(withoutThrow)).toEqual(["post-throw-stale"])
    expect(emptyPostMessages({ program: "synthetic", mutants: withoutThrow })).toEqual([expect.stringContaining("post-throw-stale: 0 targets")])
    expect(emptyPostMessages({ program: "synthetic", mutants: MUTANTS })).toEqual([])
  })

  it("a corpus that has backward functions but no throwing one keeps the corpus as the target: the class stays EMPTY (T-RUN-12, option (a))", () => {
    // The fallback rule: the synthetic program stands in for the corpus as a whole, never for one class.
    const app = appCorpus((name) => name !== "bumpGuarded").lean
    const corpus = [
      { file: "lean/TsLeanCorpus/Apps/Backward.lean", text: app["TsLeanCorpus/Apps/Backward.lean"]! },
      { file: "lean/TsLeanCorpus/Apps/Backward/Oracle.lean", text: app["TsLeanCorpus/Apps/Backward/Oracle.lean"]! },
    ]
    const post = postTargets({ corpus, synthetic: LEAN })
    expect(post.program).toBe("corpus")
    expect(post.mutants.every((m) => m.program === "corpus")).toBe(true)
    expect(emptyPostClasses(post.mutants)).toEqual(["post-throw-stale"])
    expect(post.mutants.some((m) => m.op === "post-throw-stale")).toBe(false)
    // The synthetic program HAS a throwing function, and it is not used for that class.
    expect(MUTANTS.some((m) => m.op === "post-throw-stale")).toBe(true)
    const messages = emptyPostMessages(post)
    expect(messages).toEqual([expect.stringContaining("post-throw-stale: 0 targets in the corpus")])
    expect(messages[0]).toContain(POST_SHAPES["post-throw-stale"])
    expect(messages[0]).toContain("synthetic program does not stand in")
  })

  it("every class names the shape of function it needs", () => {
    expect(Object.keys(POST_SHAPES)).toEqual([...POST_OPS])
    expect(new Set(Object.values(POST_SHAPES)).size).toBeGreaterThan(2)
    for (const op of POST_OPS) expect(POST_SHAPES[op].length, op).toBeGreaterThan(20)
    expect(emptyPostMessages({ program: "corpus", mutants: [] }).map((m) => POST_OPS.some((op) => m.includes(`${op}: 0 targets in the corpus`)))).toEqual([true, true, true, true, true])
  })

  it("the corpus is the target while it has a backward function; the synthetic program only while it has none", () => {
    expect(postTargets({ corpus: LEAN, synthetic: [] })).toMatchObject({ program: "corpus" })
    expect(postTargets({ corpus: LEAN, synthetic: [] }).mutants.every((m) => m.program === "corpus")).toBe(true)
    const fallback = postTargets({ corpus: [{ file: "Demo.lean", text: forward }], synthetic: LEAN })
    expect(fallback.program).toBe("synthetic")
    expect(fallback.mutants.map((m) => m.id)).toEqual(MUTANTS.map((m) => m.id))
    expect(fallback.mutants.every((m) => m.program === "synthetic")).toBe(true)
  })

  it("on the committed corpus (no backward function today) the synthetic program is the target and every class has one", () => {
    expect(emptyPostMessages(postTargets({ corpus: leanCorpus(corpusFiles(REPO)), synthetic: LEAN }))).toEqual([])
  })
})

describe("the files the report depends on cover the synthetic program", () => {
  const digest = (files: ReturnType<typeof corpusFiles>): string => JSON.stringify(files)

  /** A repository-shaped root: one corpus file and the program's source files. */
  function makeRoot(): string {
    const root = mkdtempSync(join(tmpdir(), "tsl-drt-mutation-digest-"))
    scratch.push(root)
    mkdirSync(join(root, "lean/TsLeanCorpus/Apps"), { recursive: true })
    writeFileSync(join(root, "lean/TsLeanCorpus/Apps/A.lean"), "-- generated from apps/a.ts\n")
    for (const rel of PROGRAM_SOURCES) {
      mkdirSync(dirname(join(root, rel)), { recursive: true })
      cpSync(join(REPO, rel), join(root, rel))
    }
    return root
  }

  it("PROGRAM_SOURCES is every file of the fixture directory (the program is defined by nothing else)", () => {
    expect(PROGRAM_SOURCES).toEqual([
      "packages/cli/test/fixtures/drt-post-state/backward.ts",
      "packages/cli/test/fixtures/drt-post-state/module.ts",
      "packages/cli/test/fixtures/drt-post-state/tsconfig.json",
    ])
    expect(readdirSync(join(REPO, "packages/cli/test/fixtures/drt-post-state")).sort()).toEqual(PROGRAM_SOURCES.map((f) => f.split("/").pop()!).sort())
  })

  it("corpusFiles lists the program's sources and its generated Lean, marked, after the corpus; leanCorpus drops them", () => {
    const root = makeRoot()
    const files = corpusFiles(root)
    expect(files.map((f) => f.file)).toEqual([
      "lean/TsLeanCorpus/Apps/A.lean",
      ...PROGRAM_SOURCES,
      ...LEAN.map((f) => `generated:${f.file}`),
    ])
    expect(files.filter((f) => f.program === true).map((f) => f.file)).toEqual(files.slice(1).map((f) => f.file))
    expect(leanCorpus(files).map((f) => f.file)).toEqual(["lean/TsLeanCorpus/Apps/A.lean"])
  })

  it("a change to a source file of the program changes them (its results go stale)", () => {
    const root = makeRoot()
    const before = digest(corpusFiles(root))
    expect(digest(corpusFiles(root))).toBe(before)
    for (const rel of PROGRAM_SOURCES) {
      const file = join(root, rel)
      const text = readFileSync(file, "utf8")
      writeFileSync(file, `${text}\n// changed\n`)
      expect(digest(corpusFiles(root)), rel).not.toBe(before)
      writeFileSync(file, text)
      expect(digest(corpusFiles(root)), `${rel} restored`).toBe(before)
    }
    // The corpus itself still counts.
    writeFileSync(join(root, "lean/TsLeanCorpus/Apps/A.lean"), "-- generated from apps/a.ts\n-- changed\n")
    expect(digest(corpusFiles(root))).not.toBe(before)
  })

  it("a program source that is missing is a loud error, not fewer files", () => {
    const root = makeRoot()
    rmSync(join(root, PROGRAM_SOURCES[0]!))
    expect(() => corpusFiles(root)).toThrow()
  })
})

describe("judgePost: a mutant is killed only by the divergence its class expects, on the mutated declaration itself", () => {
  const mutant = (op: "post-ok-stale" | "post-throw-stale" | "post-swapped" | "post-short" | "post-long") => byId(op === "post-ok-stale" ? "post-ok-stale:backward.ts#bump:c" : op === "post-throw-stale" ? "post-throw-stale:backward.ts#bumpGuarded:c" : op === "post-swapped" ? "post-swapped:backward.ts#drain:src+dst" : op === "post-short" ? "post-short:backward.ts#bump" : "post-long:backward.ts#bump")
  const div = (key: string, kind: string, status = "confirmed", caseIndex = 3) => ({ key, kind, status, caseIndex, occurrences: 2, input: [1], detail: `${kind} detail`, minimal: null })
  const report = (divergences: ReturnType<typeof div>[], harness: { key: string; caseIndex: number; input: unknown; detail: string }[] = []) => ({ divergences, harness })

  it("post-ok-stale: a confirmed post/ok of the declaration kills it; the first by case index, kind and case recorded", () => {
    const j = judgePost(mutant("post-ok-stale"), report([div("v:backward.ts#bump", "post/ok", "confirmed", 9), div("v:backward.ts#bump", "post/ok", "confirmed", 2)]))
    expect(j).toMatchObject({ status: "killed", killedBy: { key: "v:backward.ts#bump", kind: "post/ok", casesToDetect: 3, occurrences: 2 } })
  })

  it("the wrong kind, an unconfirmed (flaky) divergence, or only a caller's divergence is not a kill", () => {
    const m = mutant("post-ok-stale")
    expect(judgePost(m, report([div("v:backward.ts#bump", "post/throw")])).status).toBe("survived")
    expect(judgePost(m, report([div("v:backward.ts#bump", "post/ok", "flaky")])).status).toBe("survived")
    // `useBump` reads the stale post-state through its own variable (ok/ok): nothing proves the post channel compares it.
    const caller = judgePost(m, report([div("v:backward.ts#useBump", "ok/ok"), div("v:backward.ts#bump", "ok/ok")]))
    expect(caller.status).toBe("survived")
    expect(caller.detail).toContain("saw: confirmed ok/ok")
    expect(judgePost(m, report([])).status).toBe("survived")
  })

  it("a divergence of the right kind on ANOTHER declaration, or a harness record on a class that expects a divergence, is not a kill", () => {
    expect(judgePost(mutant("post-ok-stale"), report([div("v:backward.ts#useBump", "post/ok")])).status).toBe("survived")
    expect(judgePost(mutant("post-ok-stale"), report([div("v:backward.ts#bump", "post/throw"), div("v:backward.ts#peek", "post/ok")])).status).toBe("survived")
    const record = { key: "v:backward.ts#bump", caseIndex: 0, input: [], detail: "harness" }
    for (const op of ["post-ok-stale", "post-throw-stale", "post-swapped"] as const) {
      const m = mutant(op)
      expect(judgePost(m, report([], [{ ...record, key: m.key }])).status, op).toBe("survived")
    }
  })

  it("post-throw-stale needs post/throw; post-swapped accepts either post kind", () => {
    expect(judgePost(mutant("post-throw-stale"), report([div("v:backward.ts#bumpGuarded", "post/ok")])).status).toBe("survived")
    expect(judgePost(mutant("post-throw-stale"), report([div("v:backward.ts#bumpGuarded", "post/throw")])).status).toBe("killed")
    expect(judgePost(mutant("post-swapped"), report([div("v:backward.ts#drain", "post/throw")])).status).toBe("killed")
    expect(judgePost(mutant("post-swapped"), report([div("v:backward.ts#drain", "post/ok")])).status).toBe("killed")
    expect(judgePost(mutant("post-swapped"), report([div("v:backward.ts#drain", "ok/ok")])).status).toBe("survived")
  })

  it("post-short is killed by a harness failure of the declaration and by nothing else: agreement is a survivor", () => {
    const m = mutant("post-short")
    const harness = [{ key: "v:backward.ts#bump", caseIndex: 0, input: [{ n: 1 }], detail: "the oracle answered a post-state of 0 value(s) for 1 declared-mutated parameter(s)" }]
    const killed = judgePost(m, report([], harness))
    expect(killed).toMatchObject({ status: "killed", killedBy: { key: "v:backward.ts#bump", kind: "harness", casesToDetect: 1 } })
    expect(killed.killedBy!.detail).toContain("post-state")
    expect(judgePost(m, report([], [{ ...harness[0]!, key: "v:backward.ts#peek" }])).status).toBe("survived")
    expect(judgePost(m, report([div("v:backward.ts#bump", "post/ok")])).status).toBe("survived")
    expect(judgePost(m, report([], [])).status).toBe("survived")
  })

  it("post-long (T-RUN-12) is killed by a harness failure of the declaration and by nothing else: a divergence alone, or agreement, is a survivor", () => {
    const m = mutant("post-long")
    expect(m.expected).toEqual(["harness"])
    const harness = [{ key: "v:backward.ts#bump", caseIndex: 1, input: [{ n: 1 }], detail: "post-state of the wrong size: 1 declared-mutated parameter(s), the oracle answered 2 value(s), Node captured 1" }]
    const killed = judgePost(m, report([], harness))
    expect(killed).toMatchObject({ status: "killed", killedBy: { key: "v:backward.ts#bump", kind: "harness", casesToDetect: 2, occurrences: 1 } })
    expect(killed.killedBy!.detail).toContain("wrong size")
    // A divergence (of any kind, even the expected post kinds of the other classes) never kills a post-long mutant.
    for (const kind of ["post/ok", "post/throw", "ok/ok"]) expect(judgePost(m, report([div("v:backward.ts#bump", kind)])).status, kind).toBe("survived")
    expect(judgePost(m, report([div("v:backward.ts#bump", "post/ok")])).detail).toContain("no harness of v:backward.ts#bump was reported")
    // Another declaration's harness record, or no record at all, is agreement (the harness took the extra value).
    expect(judgePost(m, report([], [{ ...harness[0]!, key: "v:backward.ts#peek" }])).status).toBe("survived")
    expect(judgePost(m, report([], [])).status).toBe("survived")
  })
})

const CORPUS_GOLDENS = "fixtures/golden/tsir"
const CORPUS_SOURCE_ROOT = "fixtures"
const CORPUS_LEAN_DIR = "lean"

/** `from` copied to `to` (an APFS clone where there is one: the Lean tree and its build are large). */
function cloneTree(from: string, to: string): void {
  mkdirSync(dirname(to), { recursive: true })
  if (process.platform === "darwin" && spawnSync("cp", ["-cR", from, to]).status === 0) return
  cpSync(from, to, { recursive: true })
}

/** A repository-shaped root (a fresh directory of the system temp dir, the caller removes it) whose corpus is
 * {@link appCorpus} `(keep)`: `lean/TsLeanCorpus/**` and the program's source files (what `scripts/drt-mutation.mjs --root`
 * reads). `heavy` also makes it a root a real run can use: the Lean library and its warm build cloned from `repository`
 * (the committed corpus replaced by the program's), the lake files, the TSIR goldens and the TypeScript source of the app.
 * `poison` adds a Lean token `stale_c` to the module, so that the `post-ok-stale` / `post-throw-stale` mutants of the
 * parameter `c` (which bind that name) no longer parse while the unmutated module still builds. */
function makeAppRoot(options: { readonly keep?: (name: string) => boolean; readonly heavy?: boolean; readonly poison?: boolean; readonly repository?: string } = {}): string {
  const repository = options.repository ?? REPO
  const root = mkdtempSync(join(tmpdir(), "tsl-drt-app-root-"))
  const app = appCorpus(options.keep)
  if (options.heavy === true) {
    for (const entry of ["lean", "lakefile.toml", "lean-toolchain", "lake-manifest.json", ".lake"]) {
      if (existsSync(join(repository, entry))) cloneTree(join(repository, entry), join(root, entry))
    }
    rmSync(join(root, "lean/TsLeanCorpus"), { recursive: true, force: true })
    rmSync(join(root, "lean/TsLeanCorpus.lean"), { force: true })
    for (const [name, text] of Object.entries(app.goldens)) {
      mkdirSync(join(root, CORPUS_GOLDENS), { recursive: true })
      writeFileSync(join(root, CORPUS_GOLDENS, name), text)
    }
    mkdirSync(join(root, CORPUS_SOURCE_ROOT, "apps"), { recursive: true })
    writeFileSync(join(root, CORPUS_SOURCE_ROOT, APP_PATH), app.source)
  }
  for (const [rel, text] of Object.entries(app.lean)) {
    const file = join(root, CORPUS_LEAN_DIR, rel)
    mkdirSync(dirname(file), { recursive: true })
    const poisoned = options.poison === true && rel === "TsLeanCorpus/Apps/Backward.lean" ? text.replace(/^namespace /m, 'syntax "stale_c" : term\n\nnamespace ') : text
    writeFileSync(file, poisoned)
  }
  for (const rel of PROGRAM_SOURCES) {
    mkdirSync(dirname(join(root, rel)), { recursive: true })
    cpSync(join(repository, rel), join(root, rel))
  }
  return root
}

/* ------------------------------------------------------------------------------------------------------------------ */
/* T-RUN-12: the script as a process.                                                                                  */
/* ------------------------------------------------------------------------------------------------------------------ */

const SCRIPT = join(REPO, "scripts/drt-mutation.mjs")
const SUPPORT = join(REPO, "packages/cli/test/support/drt-post-state-program.ts")

interface Ran {
  readonly code: number | null
  readonly stdout: string
  readonly stderr: string
}

/** Runs `node <script> <args>` (or, with `program`, a wrapper that calls the script's `main(argv, { program })` with a
 * stub of the synthetic program: `empty` has no function and no source file, `broken` is the real program whose
 * generated module has a Lean error appended, so every mutant of that module fails to compile while the unmutated
 * program, built from the real translation, does not). `tmp` is the child's TMPDIR: whatever the script makes (a
 * scratch tree for a build) lands there. */
function runScript(args: readonly string[], options: { readonly program?: "empty" | "broken"; readonly tmp?: string } = {}): Promise<Ran> {
  const wrapperDir = options.program === undefined ? null : mkdtempSync(join(tmpdir(), "tsl-drt-mutation-wrapper-"))
  if (wrapperDir !== null) {
    scratch.push(wrapperDir)
    writeFileSync(join(wrapperDir, "run.mjs"), [
      `import { main } from ${JSON.stringify(SCRIPT)}`,
      `import * as real from ${JSON.stringify(SUPPORT)}`,
      "const stub = " + (options.program === "empty"
        ? "{ ...real, PROGRAM_SOURCES: [], programLean: () => [] }"
        : '{ ...real, programLean: () => real.programLean().map((f, i) => (i === 0 ? { ...f, text: `${f.text}\\ndef broken : Nat := "not a number"\\n` } : f)) }'),
      "process.exit(await main(process.argv.slice(2), { program: stub }))",
      "",
    ].join("\n"))
  }
  return new Promise((done) => {
    const child = spawn(process.execPath, [wrapperDir === null ? SCRIPT : join(wrapperDir, "run.mjs"), ...args], { env: { ...process.env, ...(options.tmp === undefined ? {} : { TMPDIR: options.tmp }) }, stdio: ["ignore", "pipe", "pipe"] })
    let stdout = ""
    let stderr = ""
    child.stdout.on("data", (c) => { stdout += c })
    child.stderr.on("data", (c) => { stderr += c })
    child.on("close", (code) => done({ code, stdout, stderr }))
  })
}

const lines = (text: string, re: RegExp): string[] => text.split("\n").filter((l) => re.test(l))
const privateTmp = (): string => {
  const dir = mkdtempSync(join(tmpdir(), "tsl-drt-mutation-tmp-"))
  scratch.push(dir)
  return dir
}
/** A light corpus-shaped root (nothing to build) holding the program's functions `keep` selects as an app. */
const lightRoot = (keep?: (name: string) => boolean): string => {
  const root = makeAppRoot(keep === undefined ? {} : { keep })
  scratch.push(root)
  return root
}
/** A root a real run can use (the Lean library and its warm build cloned). */
const heavyRoot = (options: { readonly keep?: (name: string) => boolean; readonly poison?: boolean } = {}): string => {
  const root = makeAppRoot({ ...options, heavy: true })
  scratch.push(root)
  return root
}

describe("main(): a post class with 0 targets fails before any build, also under --list (T-RUN-12)", () => {
  // A corpus with no backward function (one forward app function) and a stubbed program with no function and no source.
  const root = lightRoot((name) => name === "peek")

  it("--list exits 1 and names EVERY empty class with `0 targets`; the mutants are still listed", async () => {
    const ran = await runScript(["--root", root, "--list"], { program: "empty" })
    expect(ran.code).toBe(1)
    const messages = lines(ran.stderr, /drt-mutation: post-/)
    expect(messages).toHaveLength(POST_OPS.length)
    for (const op of POST_OPS) expect(messages.find((m) => m.startsWith(`drt-mutation: ${op}: 0 targets`)), op).toBeDefined()
    expect(ran.stdout).toMatch(/^drt-mutation: \d+ mutant\(s\)$/m)
    expect(lines(ran.stdout, /^post-/)).toEqual([])
  })

  it("a run exits 1 with the same messages and starts NOTHING: no banner, no scratch tree, no build", async () => {
    const tmp = privateTmp()
    // `--keep` leaves every scratch tree in place, so a tree made before the check would still be there.
    const ran = await runScript(["--root", root, "--only", "post-", "--jobs", "2", "--out", ".reports/partial.json", "--keep"], { program: "empty", tmp })
    expect(ran.code).toBe(1)
    const messages = lines(ran.stderr, /drt-mutation: post-/)
    expect(messages.map((m) => /^drt-mutation: (post-[a-z-]+): 0 targets/.exec(m)?.[1])).toEqual([...POST_OPS])
    // The banner and every record come after the check, and the check is before makeScratch: nothing was created in the
    // child's temp dir (a scratch Lean tree, a program workspace, a report directory) and nothing in the root.
    expect(ran.stdout).toBe("")
    expect(readdirSync(tmp)).toEqual([])
    expect(existsSync(join(root, ".lake"))).toBe(false)
    expect(existsSync(join(root, ".reports"))).toBe(false)
  })

  it("the control: the real program (unstubbed) fills every class, so the same root lists the synthetic mutants and exits 0", async () => {
    const ran = await runScript(["--root", root, "--list"])
    expect(ran.code).toBe(0)
    expect(ran.stderr).toBe("")
    const post = lines(ran.stdout, /^post-/)
    expect(post).toHaveLength(MUTANTS.length)
    expect(post.every((l) => l.endsWith("(synthetic)"))).toBe(true)
    expect(post.map((l) => l.split(/\s/)[0])).toEqual(MUTANTS.map((m) => m.id))
    expect(lines(ran.stdout, /^post-long:/)).toHaveLength(4)
  })

  it("a class that is selected out is still checked: --only post-long on an empty program exits 1 for all five", async () => {
    const ran = await runScript(["--root", root, "--list", "--only", "post-long"], { program: "empty" })
    expect(ran.code).toBe(1)
    expect(lines(ran.stderr, /0 targets/)).toHaveLength(POST_OPS.length)
  })
})

describe("main(): --root chooses the corpus (T-RUN-12)", () => {
  it("a directory that is not a repository-shaped tree is refused with exit 2, before anything is read", async () => {
    const empty = privateTmp()
    const ran = await runScript(["--root", empty, "--list"])
    expect(ran.code).toBe(2)
    expect(ran.stderr).toContain("not a repository-shaped tree")
    expect(ran.stderr).toContain(empty)
    expect(ran.stdout).toBe("")
  })

  it("--root without a value is a usage error (exit 2)", async () => {
    const ran = await runScript(["--list", "--root"])
    expect(ran.code).toBe(2)
    expect(ran.stderr).toContain("--root needs a directory")
  })

  it("the corpus read is the one under --root: a root whose corpus holds the program as an app lists its mutants as `(corpus)`, not `(synthetic)`", async () => {
    const ran = await runScript(["--root", lightRoot(), "--list"])
    expect(ran.code).toBe(0)
    const post = lines(ran.stdout, /^post-/)
    expect(post).toHaveLength(MUTANTS.length)
    expect(post.every((l) => l.endsWith("(corpus)"))).toBe(true)
    expect(post.map((l) => l.split(/\s/)[0])).toEqual(MUTANTS.map((m) => m.id.replace("backward.ts", "apps/backward.ts")))
    // The edits are the corpus files' lines.
    expect(post.every((l) => l.includes("lean/TsLeanCorpus/Apps/Backward"))).toBe(true)
  })

  it("the equivalence claims are the repository's: a stale claim fails a run of the DEFAULT root (exit 1) and is no claim of another root; the real claims are all current", async () => {
    const run = async (argv: readonly string[], deps?: { readonly equivalent?: Record<string, string> }) => {
      const out = join(privateTmp(), "report.json")
      const log = vi.spyOn(console, "log").mockImplementation(() => {})
      const error = vi.spyOn(console, "error").mockImplementation(() => {})
      try {
        const code = await main([...argv, "--only", "no-mutant-has-this-id", "--out", out], deps)
        return { code, totals: (JSON.parse(readFileSync(out, "utf8")) as { totals: { mutants: number; staleEquivalenceClaims: number } }).totals, stdout: log.mock.calls.map((c) => String(c[0])).join("\n") }
      } finally {
        log.mockRestore()
        error.mockRestore()
      }
    }
    expect(Object.keys(EQUIVALENT).length).toBeGreaterThan(0)
    // Nothing is selected, so nothing is built; the claims are still checked against the whole enumeration.
    const real = await run([])
    expect(real).toMatchObject({ code: 0, totals: { mutants: 0, staleEquivalenceClaims: 0 } })
    const stale = { ...EQUIVALENT, "bogus:stale-claim": "stale on purpose" }
    const onRepository = await run([], { equivalent: stale })
    expect(onRepository.code).toBe(1)
    expect(onRepository.totals.staleEquivalenceClaims).toBe(1)
    expect(onRepository.stdout).toContain("STALE EQUIVALENCE CLAIM: bogus:stale-claim")
    // Another root has no claims: the same deps change nothing there, and it does not fail on the repository's claims.
    const elsewhere = await run(["--root", lightRoot()], { equivalent: stale })
    expect(elsewhere).toMatchObject({ code: 0, totals: { mutants: 0, staleEquivalenceClaims: 0 } })
  })

  it("the default root is this repository (its corpus has no backward function today: the synthetic program is the target)", async () => {
    const ran = await runScript(["--list", "--only", "post-long"])
    // Whatever the repository's corpus holds, the class is listed and nothing is refused as a root.
    expect(ran.code).toBe(0)
    expect(lines(ran.stdout, /^post-long:/).length).toBeGreaterThan(0)
  })
})

describe("the fallback rule: the corpus is authoritative, an empty class of a non-empty corpus fails loudly (T-RUN-12, option (a))", () => {
  it("a corpus with backward functions but none that throws: --list exits 1 on `post-throw-stale` alone, and no class falls back to the synthetic program", async () => {
    const ran = await runScript(["--root", lightRoot((name) => name !== "bumpGuarded"), "--list"])
    expect(ran.code).toBe(1)
    const messages = lines(ran.stderr, /drt-mutation: post-/)
    expect(messages).toHaveLength(1)
    expect(messages[0]).toContain("post-throw-stale: 0 targets in the corpus")
    expect(messages[0]).toContain(POST_SHAPES["post-throw-stale"])
    const post = lines(ran.stdout, /^post-/)
    expect(post.length).toBeGreaterThan(0)
    expect(post.every((l) => l.endsWith("(corpus)"))).toBe(true)
    expect(post.some((l) => l.startsWith("post-throw-stale"))).toBe(false)
    expect(ran.stdout).not.toContain("(synthetic)")
  })

  it("a run of that corpus exits 1 before any build, with the same message", async () => {
    const tmp = privateTmp()
    const ran = await runScript(["--root", lightRoot((name) => name !== "bumpGuarded"), "--only", "post-", "--jobs", "2", "--out", ".reports/partial.json", "--keep"], { tmp })
    expect(ran.code).toBe(1)
    expect(lines(ran.stderr, /drt-mutation: post-/)).toEqual([expect.stringContaining("post-throw-stale: 0 targets in the corpus")])
    expect(ran.stdout).toBe("")
    expect(readdirSync(tmp)).toEqual([])
  })
})

describe("the real runs of the post-state class (T-RUN-12; each builds the oracle once per mutant)", () => {
  const HEAVY = 900_000
  const report = (path: string) => JSON.parse(readFileSync(path, "utf8")) as {
    postState: { program: string; targets: Record<string, number> }
    totals: { mutants: number; killed: number; survived: number; errors: number; stillborn: number }
    mutants: { id: string; op: string; status: string; program: string; modules?: string[]; detail?: string; killedBy?: { kind: string; key: string } }[]
  }
  const outFile = (): string => join(privateTmp(), "mutation.json")
  const KILLERS: Record<string, string[]> = { "post-ok-stale": ["post/ok"], "post-throw-stale": ["post/throw"], "post-swapped": ["post/ok", "post/throw"], "post-short": ["harness"], "post-long": ["harness"] }

  it("the synthetic program (a corpus with no backward function): every post mutant, the four post-long among them, is killed, by the kind its class expects", async () => {
    const out = outFile()
    const ran = await runScript(["--root", heavyRoot({ keep: (name) => name === "peek" }), "--only", "post-", "--jobs", "2", "--out", out])
    expect(ran.stderr).toBe("")
    expect(ran.code).toBe(0)
    const r = report(out)
    expect(r.postState).toEqual({ program: "synthetic", targets: { "post-ok-stale": 5, "post-throw-stale": 1, "post-swapped": 1, "post-short": 4, "post-long": 4 } })
    expect(r.totals).toMatchObject({ mutants: 15, killed: 15, survived: 0, errors: 0, stillborn: 0 })
    expect(r.mutants.every((m) => m.program === "synthetic" && m.status === "killed")).toBe(true)
    for (const m of r.mutants) expect(KILLERS[m.op], m.id).toContain(m.killedBy!.kind)
    expect(r.mutants.filter((m) => m.op === "post-long").map((m) => m.killedBy!.kind)).toEqual(["harness", "harness", "harness", "harness"])
  }, HEAVY)

  it("the corpus path: the program as an app of a corpus-shaped root; every post mutant is killed through runMutant (multi-file edits, judgePost)", async () => {
    const out = outFile()
    const ran = await runScript(["--root", heavyRoot(), "--only", "post-", "--jobs", "2", "--out", out])
    expect(ran.stderr).toBe("")
    expect(ran.code).toBe(0)
    const r = report(out)
    expect(r.postState).toEqual({ program: "corpus", targets: { "post-ok-stale": 5, "post-throw-stale": 1, "post-swapped": 1, "post-short": 4, "post-long": 4 } })
    expect(r.totals).toMatchObject({ mutants: 15, killed: 15, survived: 0, errors: 0, stillborn: 0 })
    expect(r.mutants.every((m) => m.program === "corpus" && m.status === "killed")).toBe(true)
    expect(r.mutants.map((m) => m.id)).toEqual(MUTANTS.map((m) => m.id.replace("backward.ts", "apps/backward.ts")))
    for (const m of r.mutants) expect(KILLERS[m.op], m.id).toContain(m.killedBy!.kind)
    // A post mutant is run on the module of its own declaration: the oracle edits (post-short / post-long) reach no module
    // through the import graph, which holds the module files only (they would run the whole corpus, and with only those
    // selected no unmutated baseline would run at all).
    expect(r.mutants.map((m) => m.modules)).toEqual(r.mutants.map(() => ["apps/backward.ts"]))
    // The two-file mutants really ran: the oracle edits (post-short / post-long) are judged by their own declaration.
    expect(r.mutants.filter((m) => m.op === "post-long").every((m) => m.killedBy!.kind === "harness" && m.killedBy!.key.startsWith("v:apps/backward.ts#"))).toBe(true)
  }, HEAVY)

  it("a single oracle-only class on the corpus path runs (its edit reaches no module through the import graph: the mutant's own module is the run)", async () => {
    const out = outFile()
    const ran = await runScript(["--root", heavyRoot(), "--only", "post-long", "--jobs", "1", "--out", out])
    expect(ran.stderr).toBe("")
    expect(ran.code).toBe(0)
    const r = report(out)
    expect(r.totals).toMatchObject({ mutants: 4, killed: 4, errors: 0 })
    expect(r.mutants.map((m) => m.modules)).toEqual(r.mutants.map(() => ["apps/backward.ts"]))
  }, HEAVY)

  it("a post mutant that does not compile is status `error` (never `stillborn`) and fails the run (exit 1), on the corpus path", async () => {
    const out = outFile()
    // `stale_c` is a Lean token of this module: the unmutated module builds, every mutant that binds `stale_c` does not parse.
    const ran = await runScript(["--root", heavyRoot({ poison: true }), "--only", "post-ok-stale:apps/backward.ts#bump:c", "--out", out])
    expect(ran.code).toBe(1)
    const r = report(out)
    expect(r.mutants).toHaveLength(1)
    expect(r.mutants[0]).toMatchObject({ id: "post-ok-stale:apps/backward.ts#bump:c", status: "error" })
    expect(r.mutants[0]!.detail).toContain("the mutant does not compile")
    expect(r.totals).toMatchObject({ mutants: 1, killed: 0, survived: 0, errors: 1, stillborn: 0 })
    expect(ran.stdout).toContain(", 0 stillborn, 1 errors; ")
  }, HEAVY)

  it("... and on the synthetic path (the generated module of the program does not compile once edited)", async () => {
    const out = outFile()
    const ran = await runScript(["--root", heavyRoot({ keep: (name) => name === "peek" }), "--only", "post-ok-stale:backward.ts#bump:c", "--out", out], { program: "broken" })
    expect(ran.code).toBe(1)
    const r = report(out)
    expect(r.mutants).toHaveLength(1)
    expect(r.mutants[0]).toMatchObject({ id: "post-ok-stale:backward.ts#bump:c", status: "error", program: "synthetic" })
    expect(r.mutants[0]!.detail).toContain("the mutant does not compile")
    expect(r.totals).toMatchObject({ errors: 1, stillborn: 0, killed: 0 })
  }, HEAVY)
})
