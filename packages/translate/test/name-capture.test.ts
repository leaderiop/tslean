import { readFileSync, readdirSync } from "node:fs"
import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirFunction, TsirModule, TsirProgram } from "@ts-lean/tsir"
import { decodeTsirProgram, forEachNode } from "@ts-lean/tsir"
import { translate } from "../src/index.ts"
import type { Translation } from "../src/index.ts"
import { DEFAULT_LEAN_ROOT, EMITTER_VOCABULARY, declLeanName, declarationNames, isEmitterVocabulary, namespacePrefix as prefixOf, reservingFresh, sourceLeanNames } from "../src/lean-names.ts"
import { withEmissionNames } from "../src/scoped-names.ts"
import { capturableNames, capturableTypeNames } from "./support/core-heads.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { declarationLines } from "./support/translate-one.ts"
import { ProjectErrors, recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

const namespacePrefix = (path: string): string => prefixOf(path, DEFAULT_LEAN_ROOT)

/** T-P2-40: a name the translator invents never equals a name of the source.
 *
 * Before T-P2-40 `ctx.fresh` (`add_1`, `loop_12`, `loop_12_st`, …) reserved no
 * source name, so a local spelled like a temporary was captured by it: the
 * task's `tempClash(1)` was 4 in Lean, 102 in Node, silently. And a local
 * spelled like a name the emission uses unqualified (`none`, `pure`, `ε`…)
 * captured the emission's own uses (`noneLocal(10)` returned the local).
 *
 * 1. Every generator of names, with a local spelled as the name it chose
 *    before the fix, in the real Lean compiler against a FRESH Node run.
 * 2. A validator over the whole corpus and every translator fixture: the
 *    invented names of each declaration are disjoint from its source names
 *    and the vocabulary; every binder of the emitted text is a source name, an
 *    invented name (or one derived from it) or a closed-term binder; every
 *    free identifier is a source name, an invented name or vocabulary; and
 *    the same holds after renaming each source local to each invented name
 *    of its declaration (adversarial spellings).
 * 3. Over the fixtures too (T-P6-211; the corpus is `core-name-guard.test.ts`'s):
 *    no emitted file holds a name a module can capture, and what the rest of a
 *    module's file (the type declarations, the codecs) reads unqualified is
 *    vocabulary. */

const DIR = "packages/translate/test/fixtures/name-capture"
const INPUT = `${DIR}/input.ts`
const PROBE = `${DIR}/task-probe.ts`
const MODULE_NAMES = `${DIR}/module-names.ts`

/** A JS value as a Lean term of the model, by the TS type of its slot:
 * `n` number, `o` number | undefined, `b` boolean, `s` string, `l` number
 * array, `h` Holder. */
type Slot = "n" | "o" | "b" | "s" | "l" | "h"

function num(v: number): string {
  if (!Number.isInteger(v)) throw new Error(`no exact Lean term for ${v}`)
  return `(TsLean.JsNum.int ${v < 0 ? `(${v})` : v})`
}

function term(v: unknown, slot: Slot): string {
  switch (slot) {
    case "n": return num(v as number)
    case "o": return v === undefined ? "(none : Option TsLean.JsNum)" : `(some ${num(v as number)})`
    case "b": return v ? "true" : "false"
    case "s": return `(TsLean.JsString.ofUtf16 ${JSON.stringify(v)})`
    case "l": return `[${(v as number[]).map(num).join(", ")}]`
    case "h": {
      const inner = (v as { inner: { a: number; b: number } }).inner
      const ns = namespacePrefix(INPUT)
      return `({ inner := ({ a := ${num(inner.a)}, b := ${num(inner.b)} } : ${ns}.Record_Pair) } : ${ns}.Record_Holder)`
    }
  }
}

interface Row {
  readonly module: string
  readonly fn: string
  readonly args: readonly unknown[]
  readonly slots: readonly Slot[]
  readonly result: Slot
  /** Node's documented answer (checked against the fresh run); `"throws"`
   * when the call throws. */
  readonly node: unknown
  /** What the emitted Lean did before T-P2-40 (documentation; measured). */
  readonly before: string
}

const r = (fn: string, args: readonly unknown[], slots: string, result: Slot, node: unknown, before: string, module = INPUT): Row =>
  ({ module, fn, args, slots: [...slots] as Slot[], result, node, before })

const ROWS: readonly Row[] = [
  r("tempClash", [1], "n", "n", 102, "4 (silent): `let add_1 ← add a 1` shadowed `const add_1`", PROBE),
  r("tempClash", [1], "n", "n", 102, "4 (silent)"),
  r("andClash", [1], "n", "b", false, "true (silent): `let and_4 ← …` shadowed the local"),
  r("andClash", [5], "n", "b", true, "true"),
  r("orClash", [5], "n", "b", false, "true (silent): `let or_70 ← …`"),
  r("orClash", [-5], "n", "b", true, "true"),
  r("condClash", [5], "n", "n", 16, "30 (silent): `let cond_13 ← …`"),
  r("condClash", [-1], "n", "n", 1, "0 (silent)"),
  r("calleeClash", [1], "n", "n", 16, "22 (silent): `let g_2_8 ← «g#2» a`"),
  r("narrowClash", [4], "o", "n", 7, "8 (silent): `let x_some_60 ← x.getDM …`"),
  r("narrowClash", [undefined], "o", "n", 0, "0"),
  r("nullishClash", [undefined, 2], "on", "n", 9, "6 (silent): `let nullish_65 ← match x …`"),
  r("nullishClash", [4, 2], "on", "n", 10, "8 (silent)"),
  r("eqClash", [3, 3], "on", "b", false, "true (silent): `let eq_19 ← match …`"),
  r("eqClash", [undefined, 3], "on", "b", true, "true"),
  r("loopState", [3], "n", "n", 1003, "6 (silent): `let (_, loop_46_st) ← Loop.run …`"),
  r("loopState", [0], "n", "n", 1000, "0 (silent)"),
  r("loopParam", [3], "n", "n", 21, "no elaboration: the state tuple `loop_42` in the body"),
  r("loopInit", [4], "n", "n", 54, "no elaboration: the initial state `loop_37_s0`"),
  r("loopCtl", [3], "n", "n", 3, "no elaboration: the outcome `loop_32_ctl`"),
  r("loopCtl", [10], "n", "n", 99, "no elaboration"),
  r("forOfClash", [[1, 2], [3, 200]], "ll", "n", 15, "no elaboration: `loop_24_rest`/`loop_24_xs` in the body"),
  r("retClash", [2], "n", "n", 10, "10 (a dispatch binder's scope holds no source code)"),
  r("retClash", [9], "n", "n", 400, "400"),
  r("tryClash", [1], "n", "n", 1, "no elaboration: `let try_93 ← tryCatch …`"),
  r("tryClash", [0], "n", "n", 5, "no elaboration"),
  r("idxClash", [[7], 1], "ln", "n", 17, "no elaboration: `let idx_30 ← atIndex …`"),
  r("idxClash", [[], 1], "ln", "n", 11, "no elaboration"),
  r("mapClash", [[1, 2]], "l", "n", 102, "no elaboration: `let mapM_51 ← mapM …`"),
  r("mergeClash", [{ inner: { a: 1, b: 2 } }, 3], "hn", "n", 1009, "no elaboration: `merge_57`, `let spread_53 := h.inner`"),
  r("mergeClash", [{ inner: { a: 1, b: 2 } }, 0], "hn", "n", 1002, "no elaboration"),
  r("strClash", [7], "n", "s", "v7k", "no elaboration: `let str_86 ← toJsString n`"),
  r("noneLocal", [3], "n", "o", 3, "3"),
  r("noneLocal", [10], "n", "o", undefined, "some 10 (silent): `return none` returned the local `none`"),
  r("noneLocal", [-1], "n", "o", undefined, "none"),
  r("someLocal", [4], "n", "o", 12, "no elaboration: `(some some)`"),
  r("someLocal", [200], "n", "o", undefined, "no elaboration"),
  r("pureLocal", [3], "n", "n", 14, "no elaboration: `pure add_…` applied the local"),
  r("throwJsLocal", [4], "n", "n", 5, "no elaboration: `throwJs (…)` applied the local"),
  r("throwJsLocal", [-1], "n", "n", "throws", "no elaboration"),
  r("epsilonLocal", [3], "n", "n", 6, "no elaboration: `(ε := ε)` named the local"),
  r("useNone", [3], "n", "o", undefined, "some 5 (silent): `return none` named the module constant `none`", MODULE_NAMES),
  r("useNone", [-2], "n", "o", -2, "no elaboration: `(some a)` named the module function `some`", MODULE_NAMES),
  r("optOf", [4], "n", "o", 5, "no elaboration", MODULE_NAMES),
  r("optOf", [0], "n", "o", undefined, "no elaboration", MODULE_NAMES),
  r("readNone", [], "", "o", 5, "no elaboration", MODULE_NAMES),
]

async function fixture(): Promise<{ readonly program: TsirProgram; readonly generic: ReadonlySet<string> }> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith("v:") && o.status !== "extracted")).toEqual([])
  const generic = new Set<string>()
  for (const d of translate(program.modules).declarations.values()) {
    if (d.status === "emitted" && d.kind === "function" && d.errorType === "generic") generic.add(`${d.module}#${d.id.slice(d.id.indexOf("#") + 1)}`)
  }
  return { program, generic }
}

function guardFor(row: Row, node: unknown, generic: ReadonlySet<string>): string {
  const qualified = `${namespacePrefix(row.module)}.${row.fn}`
  const call = `(${qualified}${generic.has(`${row.module}#${row.fn}`) ? " (ε := Empty)" : ""} ${row.args.map((a, i) => term(a, row.slots[i]!)).join(" ")})`
  const expected = node === "throws" ? "| some (.error _) => true" : `| some (.ok v) => decide (v = ${term(node, row.result)})`
  return `-- ${row.module.split("/").pop()} ${row.fn}(${row.args.map((a) => JSON.stringify(a) ?? "undefined").join(", ")}) — Node: ${JSON.stringify(node) ?? "undefined"}; before T-P2-40: ${row.before}\n#guard (match ${call}.run with ${expected} | _ => false)`
}

async function nodeAnswer(row: Row): Promise<unknown> {
  const exports = (await import(pathToFileURL(join(REPO, row.module)).href)) as Record<string, unknown>
  try {
    return (exports[row.fn] as (...xs: unknown[]) => unknown)(...row.args)
  } catch {
    return "throws"
  }
}

describe("a source local spelled like an invented name, in the real Lean compiler against fresh Node runs (T-P2-40)", () => {
  it("every generator of names agrees with Node", { timeout: 600000 }, async () => {
    const { program, generic } = await fixture()
    const guards: string[] = []
    for (const row of ROWS) {
      const node = await nodeAnswer(row)
      expect(node, `${row.fn}(${JSON.stringify(row.args)})`).toEqual(row.node)
      guards.push(guardFor(row, node, generic))
    }
    const modules = program.modules.filter((m) => m.path.startsWith(DIR))
    const emitted = modules.map((m) => moduleText(m).join("\n")).join("\n")
    expect(emitted).not.toMatch(/-- TSL-E5/)
    const result = await lean(`${HEADER(modules)}\n${emitted}\n${guards.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: the pre-fix answer tempClash(1) = 4 is rejected by the same probe", { timeout: 600000 }, async () => {
    const { program } = await fixture()
    const modules = program.modules.filter((m) => m.path.startsWith(DIR))
    const wrong = `#guard (match (${namespacePrefix(PROBE)}.tempClash (ε := Empty) (TsLean.JsNum.int 1)).run with | some (.ok v) => decide (v = TsLean.JsNum.int 4) | _ => false)`
    const result = await lean(`${HEADER(modules)}\n${modules.map((m) => moduleText(m).join("\n")).join("\n")}\n${wrong}\n`)
    expectRejected(result, FALSE_GUARD)
  })

  it("the emitted names: each clashing local keeps its spelling, the invented one moves", async () => {
    const { program } = await fixture()
    const probe = moduleText(program.modules.find((m) => m.path === PROBE)!).join("\n")
    expect(probe).toContain("let add_1 := (TsLean.JsNum.int 100)")
    expect(probe).not.toMatch(/let add_1 ←/)
    const input = moduleText(program.modules.find((m) => m.path === INPUT)!).join("\n")
    expect(input).toContain("let «none#0» :=")
    expect(input).toContain("let «ε#0» :=")
    expect(input).not.toMatch(/let loop_46_st\) ←|\(_, loop_46_st\)/)
    const names = moduleText(program.modules.find((m) => m.path === MODULE_NAMES)!).join("\n")
    expect(names).toContain(`def none' : (Option TsLean.JsNum) := ${namespacePrefix(MODULE_NAMES)}.inner`)
    expect(names).toContain("def some' {ε : Type}")
  })
})

/* ------------------------------------------------------------------ *
 * The validator
 * ------------------------------------------------------------------ */

/** Names bound only inside closed terms the emitter builds from invented
 * names alone (`coerceValue`'s `x`, `setValues`' `k`/`x`, a projection's `o`,
 * the `v` of a `some v` arm whose `none` arm holds the source term, the
 * oracle-free `_`): no source term is ever in their scope. */
const CLOSED_BINDERS: ReadonlySet<string> = new Set(["x", "o", "k", "v", "_"])

const LEAN_KEYWORDS = new Set(["let", "mut", "fun", "do", "if", "then", "else", "match", "with", "return", "for", "in", "break", "continue", "def", "partial_fixpoint", "monotonicity", "by", "tsl_mono", "mutual", "end", "type_of", "true", "false", "structure", "where", "abbrev", "deriving", "inductive", "namespace", "open", "Type", "unit"])

/** The completion proof of a module constant (`funs.ts#emitConstant`). Its words are the syntax of a tactic, not identifiers: a
 * declaration or a local named `decide`, `kernel` or `by` does not capture them (`constant-long-text.test.ts`, `proofWords`). Only
 * this exact text is left out, so the same words anywhere else are judged. */
const COMPLETION_PROOF = /\(by decide \+kernel\)/

/** One component of a Lean name: quoted (`«…»`, which may hold any text but `»`) or plain. */
const COMPONENT = "(?:«[^»]*»|[\\p{L}_][\\p{L}\\p{N}_'!?]*)"

/** What is read whole in emitted Lean: a quoted name, a string literal, a comment and {@link COMPLETION_PROOF}. */
const LEXEME = new RegExp(`«[^»]*»|"(?:[^"\\\\]|\\\\[\\s\\S])*"|--[^\\n]*|/-[\\s\\S]*?-/|${COMPLETION_PROOF.source}`, "g")

/** Emitted Lean with its quoted names kept, its string literals emptied, and without its comments and completion proofs. The
 * name of a generic instance holds its type arguments (`«lit__lit("a -- b")»`), so it may hold a quote or the mark of a
 * comment, as a string may hold that mark or a `«`: the text is read once, and what opens first decides (T-P6-309). */
const codeOf = (text: string): string =>
  text.replace(LEXEME, (part) => (part.startsWith("«") ? part : part.startsWith('"') ? '""' : " "))

/** Tokens of emitted Lean, read by {@link codeOf}: each is an identifier
 * (`«…»` kept whole) with whether it follows a `.` (a
 * projection or a qualified name's tail, never a variable). */
function tokens(text: string): { readonly name: string; readonly dotted: boolean; readonly field: boolean }[] {
  const clean = codeOf(text)
  const out: { name: string; dotted: boolean; field: boolean }[] = []
  const re = new RegExp(`«[^»]*»|${COMPONENT}(?:\\.${COMPONENT})*`, "gu")
  for (let m = re.exec(clean); m !== null; m = re.exec(clean)) {
    const before = clean[m.index - 1]
    // A structure-instance field (`{ f := v }`, `{ b with f := v }`) is a
    // field name, not a variable; a `let f :=` is a binder (checked apart).
    const after = clean.slice(m.index + m[0].length)
    const preceding = clean.slice(Math.max(0, m.index - 8), m.index)
    const field = /^\s*:=/.test(after) && !/(?:let|mut) $/.test(preceding)
    out.push({ name: m[0].startsWith("«") ? m[0] : m[0].split(".")[0]!, dotted: before === ".", field })
  }
  return out
}

/** The binders the emitted text introduces: `let x ←|:=`, `let mut x`,
 * `let (a, b) ←`, `let x :: rest :=`, `fun (x : T)`, `fun x =>`, `fun () =>`,
 * `for x in`, `| .ret x`, `| some x, some y`, `| some x =>`. */
function binders(text: string): string[] {
  // The patterns below read the punctuation between the names, so a quoted name stands as its number: what it holds
  // (`«f__lit("let x := 1")»`) introduces nothing, and a `=` in the name of a type ends no annotation.
  const quoted: string[] = []
  const clean = codeOf(text).replace(/«[^»]*»/g, (name) => `«${quoted.push(name) - 1}»`)
  const out: string[] = []
  const id = `(${COMPONENT})`
  const add = (source: RegExp): void => {
    const re = new RegExp(source.source, "gu")
    for (const m of clean.matchAll(re)) for (const g of m.slice(1)) if (g !== undefined) out.push(g.startsWith("«") ? quoted[Number(g.slice(1, -1))]! : g)
  }
  add(new RegExp(`let (?:mut )?${id}(?: :[^=←]*)? (?:←|:=)`, "g"))
  add(new RegExp(`let \\(${id}, ${id}\\) ←`, "g"))
  add(new RegExp(`let ${id} :: ${id} :=`, "g"))
  add(new RegExp(`fun \\(${id} :`, "g"))
  add(new RegExp(`fun ${id} =>`, "g"))
  add(new RegExp(`for ${id} in`, "g"))
  add(new RegExp(`\\| \\.ret ${id} =>`, "g"))
  add(new RegExp(`\\| some ${id}, some ${id} =>`, "g"))
  add(new RegExp(`\\| some ${id} =>`, "g"))
  add(new RegExp(`\\| \\.[A-Za-z_]+ ${id} =>`, "g"))
  return out
}

/** The first component of every name `text`, declarations of a module, declares. */
const declaredHeads = (text: string): ReadonlySet<string> =>
  new Set([...codeOf(text).matchAll(new RegExp(`^\\s*(?:structure|abbrev|inductive|opaque|def) (${COMPONENT})`, "gmu"))].map((m) => m[1]!))

interface Checked {
  readonly declarations: number
  readonly invented: number
}

/** The local of each `l:` id in `value`, once for each place. A type that several paths lead to is read once: the text of a whole
 * declaration writes it out for each path, which for `fixtures/shared-types/deep.ts` is 2^31 parts. */
function localsIn(value: unknown): readonly string[] {
  const out: string[] = []
  forEachNode(value, (node) => {
    for (const field of Object.values(node).flat(Infinity)) if (typeof field === "string" && field.startsWith("l:")) out.push(field.slice(2))
  })
  return out
}

/** Check the invariants on every declaration of `mod`, which `translation` (a translation of a program holding it)
 * emitted; returns the counts. A declaration's chunk is its lines in the module file (`leanLine` to the next
 * declaration); the names its supply invented are its outcome's `invented`. */
function checkModule(mod: TsirModule, translation: Translation, problems: string[], label: string): Checked {
  const identity = translation.modules.get(mod.path)!
  const text = translation.files[identity.file]!
  const lines = text.split("\n")
  const typeBlock = lines.slice(lines.findIndex((l) => l.startsWith("namespace ")) + 2, lines.indexOf(`end ${identity.lean}`)).join("\n")
  const typeNames = declaredHeads(typeBlock)
  const moduleNames = declarationNames(null, mod, DEFAULT_LEAN_ROOT)
  let declarations = 0
  let inventedCount = 0
  for (const outcome of translation.declarations.values()) {
    if (outcome.module !== mod.path || outcome.kind === "type" || outcome.status !== "emitted") continue
    declarations++
    inventedCount += outcome.invented.length
    // The lemma of a function that a recursive one is given to (T-P6-358) names that function, and binds nothing the source can meet.
    const written = declarationLines(translation, outcome, text)
    const lemma = new RegExp(`^tsl_monotone (?:${COMPONENT})(?: \\{ε\\})? \\([f_](?: [f_])*\\)$`, "u")
    const chunk = written.filter((line) => !lemma.test(line)).join("\n")
    const head = new RegExp(`^\\s*def (${COMPONENT}(?:\\.${COMPONENT})*)`, "u").exec(chunk)
    if (head === null) {
      problems.push(`${label} ${outcome.id}: its text starts with no \`def\`, so no name of it is judged`)
      continue
    }
    const name = head[1]!
    const fn = outcome.kind === "function" ? mod.functions.find((f) => f.id === outcome.id) : undefined
    const constant = outcome.kind === "constant" ? mod.constants.find((c) => c.id === outcome.id) : undefined
    const source = fn !== undefined ? sourceLeanNames(withEmissionNames(fn, (n) => isEmitterVocabulary(n, DEFAULT_LEAN_ROOT)), DEFAULT_LEAN_ROOT) : constant !== undefined ? sourceLeanNames(constant.value, DEFAULT_LEAN_ROOT) : new Set<string>()
    // Every LOCAL name the renaming kept: never vocabulary.
    const renamed = fn !== undefined ? withEmissionNames(fn, (n) => isEmitterVocabulary(n, DEFAULT_LEAN_ROOT)) : constant?.value
    for (const local of localsIn(renamed)) {
      if (isEmitterVocabulary(local, DEFAULT_LEAN_ROOT)) problems.push(`${label} ${name}: local \`${local}\` is emitter vocabulary`)
    }
    const invented = new Set(outcome.invented)
    for (const g of invented) {
      if (source.has(g) || moduleNames.has(g) || EMITTER_VOCABULARY.has(g)) problems.push(`${label} ${name}: invented \`${g}\` is a source/module/vocabulary name`)
      for (const s of [...source, ...moduleNames]) if (s.startsWith(`${g}_`)) problems.push(`${label} ${name}: source name \`${s}\` extends invented \`${g}\``)
    }
    const isInvented = (t: string): boolean => invented.has(t) || [...invented].some((g) => t.startsWith(`${g}_`))
    const own = new Set([...binders(chunk)])
    for (const b of own) {
      if (source.has(b) || isInvented(b) || CLOSED_BINDERS.has(b) ) continue
      problems.push(`${label} ${name}: binder \`${b}\` is neither a source name, an invented name nor a closed binder`)
    }
    for (const t of tokens(chunk)) {
      if (t.dotted || LEAN_KEYWORDS.has(t.name) || t.field) continue
      if (source.has(t.name) || moduleNames.has(t.name) || isInvented(t.name) || CLOSED_BINDERS.has(t.name) || EMITTER_VOCABULARY.has(t.name) || typeNames.has(t.name)) continue
      if (/^(?:Record|Enum|Alias|Union)_/.test(t.name)) continue
      problems.push(`${label} ${name}: free identifier \`${t.name}\` is not source, invented, closed or vocabulary`)
    }
  }
  return { declarations, invented: inventedCount }
}

/** `translation` holds `mod`, translated inside its program `modules`. */
function translateWith(modules: readonly TsirModule[]): Translation {
  const translation = translate(modules)
  if (translation.projectRefusals.length > 0) throw new Error(translation.projectRefusals.map((r) => r.message).join("; "))
  return translation
}

/** `fn` with the local `id` (every binding of its spelling) respelled `to`. */
function respell(fn: TsirFunction, from: string, to: string): TsirFunction {
  const json = JSON.stringify(fn).replaceAll(`"l:${from}"`, `"l:${to}"`).replaceAll(new RegExp(`"l:${from.replace(/[$]/g, "\\$")}#(\\d+)"`, "g"), `"l:${to}#$1"`)
  return JSON.parse(json) as TsirFunction
}

/** Every module of the committed TSIR goldens, decoded as the corpus
 * generator decodes them (`scripts/gen-corpus-lean.mjs`). */
function goldens(): TsirModule[] {
  const root = join(REPO, "fixtures/golden/tsir")
  const manifest = JSON.parse(readFileSync(join(root, "manifest.json"), "utf8")) as { readonly schemaVersion: string }
  return readdirSync(root).filter((f) => f.endsWith(".tsir.json")).sort().flatMap((name) => decodeTsirProgram({
    schemaVersion: manifest.schemaVersion,
    project: { tsconfig: "tsconfig.json", compilerOptions: {}, typescriptVersion: "7.0.2" },
    dependencies: {},
    modules: [JSON.parse(readFileSync(join(root, name), "utf8"))],
    diagnostics: [],
    contentHash: "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
  }).modules)
}

/** `mod` and every module of `all` its text names, transitively (a TSIR id carries its module's path). */
function closureOf(mod: TsirModule, all: readonly TsirModule[]): TsirModule[] {
  const kept = new Set<TsirModule>()
  const visit = (m: TsirModule): void => {
    if (kept.has(m)) return
    kept.add(m)
    const text = JSON.stringify(m)
    for (const other of all) if (text.includes(`:${other.path}#`)) visit(other)
  }
  visit(mod)
  return all.filter((m) => kept.has(m))
}

/** What `translation` says of `path`: the emitted text and every outcome (its status, its invented names). */
const emissionOf = (translation: Translation, path: string): unknown => ({
  text: translation.files[translation.modules.get(path)!.file],
  outcomes: [...translation.declarations.values()].filter((d) => d.module === path),
})

/** Every translator fixture project (a directory with a `tsconfig.json`). Each is read from its recording, which the
 * test of the fixture asks for. */
const FIXTURE_DIRS = readdirSync(join(REPO, "packages/translate/test/fixtures"))
  .filter((d) => {
    try {
      readFileSync(join(REPO, "packages/translate/test/fixtures", d, "tsconfig.json"), "utf8")
      return true
    } catch {
      return false
    }
  })
  .sort()

/** The fixture projects TypeScript itself rejects, extracted by the untyped door (T-PIPE-07, owner decision (2) of
 * `scripts/check-extract-callers.mjs`): `string-literal-receiver` holds `s.split()` with no separator (TS2554), valid
 * JavaScript the declaration refuses, and the form `facade.test.ts` judges against Node and Lean. Every other fixture
 * project is extracted type-valid; the test below pins this list against the type-valid door. */
const TS_REJECTED = ["string-literal-receiver"]

describe("the fixture projects extracted by the untyped door are exactly the ones TypeScript rejects (T-PIPE-07)", () => {
  for (const dir of TS_REJECTED) {
    it(`${dir}: the type-valid door refuses it`, async () => {
      await expect(recorded(`packages/translate/test/fixtures/${dir}/tsconfig.json`)).rejects.toBeInstanceOf(ProjectErrors)
    })
  }
})

describe("validator: invented names never meet source names (T-P2-40)", () => {
  it("the supply skips a name of the declaration, every name a declaration name extends, and the vocabulary", () => {
    const supply = (reserved: readonly string[]): ((b: string) => string) => {
      let counter = 0
      return reservingFresh((b) => `${b}_${++counter}`, new Set(reserved), DEFAULT_LEAN_ROOT)
    }
    expect(supply(["add_1"])("add")).toBe("add_2")
    // `loop_1_st` names nothing invented, but `loop_1` would derive it.
    expect(supply(["loop_1_st"])("loop")).toBe("loop_2")
    expect(supply(["g_2_1", "g_2_2"])("g_2")).toBe("g_2_3")
    // A declaration without a clash keeps the counter's names.
    expect([supply(["x", "add"])("add"), supply([])("loop")]).toEqual(["add_1", "loop_1"])
    // The vocabulary can only be hit by an exact spelling; `Record_X` bases
    // (a function named so) still get names.
    expect(supply([])("Record_X")).toBe("Record_X_1")
  })

  describe("a quoted name, a string and a comment are read in one pass (T-P6-309)", () => {
    const names = (text: string): readonly string[] => tokens(text).map((t) => t.name)

    it.each([
      ["a quoted name that holds a string", 'f «lit("a")» b', ["f", '«lit("a")»', "b"]],
      ["one that holds a string with a quote in it", 'f «lit("a\\"b")» b', ["f", '«lit("a\\"b")»', "b"]],
      ["one that holds the mark of a line comment", "f «a -- b» c", ["f", "«a -- b»", "c"]],
      ["one that holds the marks of a block comment", "f «a /- b» c «d -/ e» g", ["f", "«a /- b»", "c", "«d -/ e»", "g"]],
      ["one that holds the proof of a constant", "f «(by decide +kernel)» c", ["f", "«(by decide +kernel)»", "c"]],
      ["the proof of a constant", "f (by decide +kernel) c (by decide)", ["f", "c", "by", "decide"]],
      ["a string that holds the mark of a line comment", 'f "a -- b" c', ["f", "c"]],
      ["a string that holds the marks of a block comment", 'f "a /- b" c "d -/ e" g', ["f", "c", "g"]],
      ["a string that holds a quoted name, whole or in part", 'f "«a»" b "«" c "»" d', ["f", "b", "c", "d"]],
      ["a string that holds a quote", 'f "a \\" b" c', ["f", "c"]],
      ["a line comment that holds a quote and a `«`", 'f -- a " b « c\ng "h" i', ["f", "g", "i"]],
      ["a block comment that holds a quote, a `«` and a line comment", 'f /- a " b « c\n-- d -/ g "h" i', ["f", "g", "i"]],
      ["two block comments, with a name between them", "f /- a -/ b /- c -/ d", ["f", "b", "d"]],
      ["a comment between two names, with no space", "f/- a -/b", ["f", "b"]],
      ["a qualified name with a quoted component: its head, once", 'M.«f("a -- b.c")».g h', ["M", "h"]],
    ])("tokens: %s", (_, text, expected) => {
      expect(names(text)).toEqual(expected)
    })

    it.each([
      ["a quoted name that holds the mark of a line comment", 'let «a -- b» := f\nlet c ← g', ["«a -- b»", "c"]],
      ["a quoted name that holds a binder", 'g «f("let x := 1; fun y => for z in")» a', []],
      ["a type with a quoted name that holds a `=`", 'let x : «T("a=b")» := f', ["x"]],
      ["a string that holds the mark of a line comment, before a binder", 'f "a -- b"; let c := g', ["c"]],
      ["a string that holds a binder", 'f "let x := 1"', []],
      ["a comment that holds a binder", "f /- let x := 1 -/ g -- let y := 2", []],
      ["two quoted names of one pattern", "| some «a.b», some «c d» => e", ["«a.b»", "«c d»"]],
      ["a plain name with a mark", "let x? := f", ["x?"]],
    ])("binders: %s", (_, text, expected) => {
      expect(binders(text)).toEqual(expected)
    })

    it("the names a module declares", () => {
      const text = 'structure Record_P where\ndef Union_U.«tsAs_b c» := x\n  def «f("a b.c")» := y\n/- a comment\nstructure Word -/\ndef g := z'
      expect([...declaredHeads(text)]).toEqual(["Record_P", "Union_U", '«f("a b.c")»', "g"])
    })

    it("over a generic instance whose type argument is a hard text: the emission is right, and a wrong name in it is reported", { timeout: 600000 }, async () => {
      const path = "packages/translate/test/fixtures/unsound-programs/src/h19.ts"
      const { program } = await recorded("packages/translate/test/fixtures/unsound-programs/tsconfig.json")
      const lib = "packages/translate/test/fixtures/unsound-programs/src/lib.ts"
      const modules = program.modules.filter((m) => m.path === path || m.path === lib)
      const judged = (instance: string, edit: (text: string) => string = (text) => text): { readonly text: string; readonly problems: readonly string[] } => {
        // The instance of `lit("a")` under another type argument, in every place its id stands.
        const asText = (s: string): string => JSON.stringify(s).slice(1, -1)
        const renamed = JSON.parse(JSON.stringify(modules).replaceAll(asText('lit__lit("a")'), asText(instance))) as TsirModule[]
        const translation = translateWith(renamed)
        const file = translation.modules.get(path)!.file
        const text = edit(translation.files[file]!)
        const problems: string[] = []
        checkModule(renamed.find((m) => m.path === path)!, { ...translation, files: { ...translation.files, [file]: text } }, problems, "h19")
        return { text, problems }
      }
      for (const instance of ['lit__lit("a")', 'lit__lit("a -- b")', 'lit__lit("a /- b")', 'lit__lit("let x := 1")', 'lit__lit("fun q => q")']) {
        const { text, problems } = judged(instance)
        expect(text, instance).toContain(`def «${instance}»`)
        expect(problems, instance).toEqual([])
        // Its two calls, written with one component (a qualified name is not judged), name another instance: the name
        // differs from the right one only inside the string, after the mark of a comment where it holds one.
        const wrong = `${instance.slice(0, -2)}!")`
        const after = judged(instance, (t) => t.replace(/[\w.]+\.(«[^»]*»)/g, (whole, name: string) => (name === `«${instance}»` ? `«${wrong}»` : whole)))
        expect(after.problems, instance).toHaveLength(2)
        for (const problem of after.problems) expect(problem).toContain(`free identifier \`«${wrong}»\` is not source`)
        // A wrong name in the instance itself is reported under its whole name.
        const inside = judged(instance, (t) => t.replace(`def «${instance}»`, `def «${instance}» wrongName`))
        expect(inside.problems, instance).toEqual([`h19 «${instance}»: free identifier \`wrongName\` is not source, invented, closed or vocabulary`])
        // So is a wrong binder.
        const bound = judged(instance, (t) => t.replace(`def «${instance}»`, `def «${instance}» fun «wrong -- b» => 1`))
        expect(bound.problems, instance).toContain(`h19 «${instance}»: binder \`«wrong -- b»\` is neither a source name, an invented name nor a closed binder`)
      }
    })
  })

  it("over every TSIR golden of the corpus, and adversarially respelled", { timeout: 600000 }, () => {
    const problems: string[] = []
    let declarations = 0
    let invented = 0
    let respelled = 0
    const all = goldens()
    const base = translateWith(all)
    for (const mod of all) {
      // T-P6-119: a respelling is translated with the modules its module names, not with the whole corpus. The two emit the
      // same module, pinned here for the module as it is and below for its first respelling.
      const closure = closureOf(mod, all)
      expect(emissionOf(translateWith(closure), mod.path), mod.path).toEqual(emissionOf(base, mod.path))
      let whole = false
      const c = checkModule(mod, base, problems, mod.path)
      declarations += c.declarations
      invented += c.invented
      // Adversarial: each function's first source local respelled as each
      // name the supply handed out in its module (bounded).
      const targets = [...new Set([...base.declarations.values()].filter((d) => d.module === mod.path && d.status === "emitted").flatMap((d) => (d.status === "emitted" ? d.invented : [])))].sort().slice(0, 12)
      for (const fn of mod.functions) {
        const local = [...new Set(JSON.stringify(fn.body).match(/"l:[A-Za-z_$][\w$]*"/g) ?? [])].map((m) => m.slice(3, -1))[0]
        if (local === undefined) continue
        for (const to of targets) {
          const variant: TsirModule = { ...mod, functions: mod.functions.map((f) => (f === fn ? respell(f, local, to) : f)) }
          const within = (modules: readonly TsirModule[]): Translation => translateWith(modules.map((m) => (m === mod ? variant : m)))
          const translation = within(closure)
          if (!whole) {
            expect(emissionOf(translation, mod.path), `${mod.path} [${fn.name}: ${local}→${to}]`).toEqual(emissionOf(within(all), mod.path))
            whole = true
          }
          checkModule(variant, translation, problems, `${mod.path} [${fn.name}: ${local}→${to}]`)
          respelled++
        }
      }
    }
    expect(problems).toEqual([])
    expect(declarations).toBeGreaterThan(100)
    expect(invented).toBeGreaterThan(100)
    expect(respelled).toBeGreaterThan(100)
  })

  it("over every translator fixture", { timeout: 600000 }, async () => {
    const problems: string[] = []
    for (const dir of FIXTURE_DIRS) {
      const tsconfig = `packages/translate/test/fixtures/${dir}/tsconfig.json`
      // One without a recording is a problem like the others, so that a run names them all.
      const read = await recorded(tsconfig, { walked: true, ...(TS_REJECTED.includes(dir) ? { illTyped: true } : {}) }).catch((error: unknown) => String(error))
      if (typeof read === "string") {
        problems.push(read)
        continue
      }
      const { program } = read
      const translation = translateWith(program.modules)
      for (const mod of program.modules) checkModule(mod, translation, problems, mod.path)
      const locals = new Set([...sourceLeanNames(program.modules, DEFAULT_LEAN_ROOT)].filter((name) => !isEmitterVocabulary(name, DEFAULT_LEAN_ROOT)))
      for (const [file, text] of Object.entries(translation.files)) for (const name of capturableNames(text, DEFAULT_LEAN_ROOT, locals)) problems.push(`${dir} ${file}: \`${name}\` is not written from \`_root_\``)
      for (const path of translation.modules.keys()) for (const name of capturableTypeNames(translation, path)) problems.push(`${dir} ${path}: a type declaration or a codec reads \`${name}\`, which is not vocabulary`)
    }
    expect(problems, problems.join("\n")).toEqual([])
  })
})
