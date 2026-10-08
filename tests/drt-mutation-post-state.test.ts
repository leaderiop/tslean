import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import {
  POST_OPS,
  backwardDecls,
  corpusFiles,
  digest,
  emptyPostClasses,
  emptyPostMessages,
  enumeratePostState,
  judgePost,
  leanCorpus,
  postMutantTexts,
  postTargets,
} from "../scripts/drt-mutation.mjs"
import { PROGRAM_SOURCES, programLean } from "../packages/cli/test/support/drt-post-state-program.ts"

/* T-RUN-11 (T-RUN-06 follow-up, ADR-EL-012, ADR-EL-014): the post-state mutant class of `scripts/drt-mutation.mjs`.
 * PURE: no Lean is spawned. The real run (the oracle rebuilt per mutant, the DRT gate against it) is
 * `node scripts/drt-mutation.mjs --only post-` and is recorded in the task's handoff.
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
      "post-ok-stale:backward.ts#bumpGuarded:c",
      "post-throw-stale:backward.ts#bumpGuarded:c",
      "post-short:backward.ts#bumpGuarded",
      "post-ok-stale:backward.ts#drain:src",
      "post-ok-stale:backward.ts#drain:dst",
      "post-swapped:backward.ts#drain:src+dst",
      "post-short:backward.ts#drain",
      "post-ok-stale:backward.ts#setLevel:o",
      "post-short:backward.ts#setLevel",
    ])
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
    expect(messages).toHaveLength(4)
    for (const op of POST_OPS) expect(messages.find((m) => m.includes(`${op}: 0 targets`)), op).toBeDefined()
  })

  it("a class missing from the targets is reported alone", () => {
    const withoutThrow = MUTANTS.filter((m) => m.op !== "post-throw-stale")
    expect(emptyPostClasses(withoutThrow)).toEqual(["post-throw-stale"])
    expect(emptyPostMessages({ program: "synthetic", mutants: withoutThrow })).toEqual([expect.stringContaining("post-throw-stale: 0 targets")])
    expect(emptyPostMessages({ program: "synthetic", mutants: MUTANTS })).toEqual([])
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

describe("the report's corpus digest covers the synthetic program", () => {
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

  it("a change to a source file of the program changes the digest (the committed report goes stale)", () => {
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

  it("a program source that is missing is a loud error, not a smaller digest", () => {
    const root = makeRoot()
    rmSync(join(root, PROGRAM_SOURCES[0]!))
    expect(() => corpusFiles(root)).toThrow()
  })
})

describe("judgePost: a mutant is killed only by the divergence its class expects, on the mutated declaration itself", () => {
  const mutant = (op: "post-ok-stale" | "post-throw-stale" | "post-swapped" | "post-short") => byId(op === "post-ok-stale" ? "post-ok-stale:backward.ts#bump:c" : op === "post-throw-stale" ? "post-throw-stale:backward.ts#bumpGuarded:c" : op === "post-swapped" ? "post-swapped:backward.ts#drain:src+dst" : "post-short:backward.ts#bump")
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
})
