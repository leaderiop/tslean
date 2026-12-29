import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { idName, resolveShared, toJson, typeTable, valueCodec } from "@ts-lean/tsir"
import type { TslValue, TsirModule } from "@ts-lean/tsir"
import { vi } from "vitest"
import { compareValues, parseLeanLine } from "../../../drt/src/compare.ts"
import type { LeanAnswer } from "../../../drt/src/compare.ts"
import { extractTypeValid } from "../../../front/src/extract.ts"
import { translate } from "../../src/translation.ts"
import type { DeclarationOutcome, Translation } from "../../src/translation.ts"
import type { Call } from "../fixtures/unsound-programs/outside/call.ts"
import { REPO, lean } from "./lean-probe.ts"

/** T-P6-309: runs a directory of programs whose TypeScript type says something false, and judges each one: it is refused, it
 * leaves the model, or it gives Node's value. The judge knows no program and no rule of the translator. It has what Node
 * computed and what the emitted Lean term evaluates to.
 *
 * An external has no value in Lean, so a program that reaches one evaluates to nothing. Such a program is judged by what CAN
 * be true of it: the emitted `opaque` constants are replaced by definitions that answer what a `Reply` says
 * ({@link replies}), and some choice of answers must give Node's outcome. Where none does, "this program does not do what
 * Node does" holds for every value of the external, which is a false statement Lean can prove: `ext a = ext a` where
 * JavaScript has two results. An answer may also be a throw, where the type of the external has thrown values: a function that the
 * front end says throws nothing is generic in them, and no answer of its externals throws. A witness proves the opposite, so the search can only err on the loud side. */

/* ---------------- the programs ---------------- */

/** One top-level statement of a module, whole. */
interface Statement {
  readonly text: string
  readonly names: readonly string[]
  /** `from` of an import statement. */
  readonly from?: string
}

/** The words that start a top-level statement of a program, a comment, or a blank line. */
const STATEMENT = /^(?:import|export|const|let|function|async function|class|interface|type|enum)\b/

/** The top-level statements of `text`. A statement starts at the first column with a keyword and its other lines are indented or
 * close it, and it declares one name: anything else is an error, so no slice of a module misses a part. */
export function statementsOf(text: string, path: string): readonly Statement[] {
  const blocks: string[][] = []
  for (const [i, line] of text.split("\n").entries()) {
    if (line === "" || line.startsWith("//")) continue
    if (/^[\s})]/.test(line) && blocks.length > 0) blocks.at(-1)!.push(line)
    else if (STATEMENT.test(line)) blocks.push([line])
    else throw new Error(`${path}:${i + 1}: not the start of a top-level statement: ${line}`)
  }
  return blocks.map((lines) => {
    const source = lines.join("\n")
    const imported = /^import (?:type )?\{([^}]*)\} from "([^"]+)"$/.exec(source)
    if (imported !== null) return { text: source, from: imported[2]!, names: imported[1]!.split(",").map((n) => n.replace(/^\s*type\s/, "").trim()) }
    const declared = /^(?:export )?(?:async )?(?:function|const|let|class|interface|type|enum) (\w+)/.exec(source)
    if (declared === null) throw new Error(`${path}: no declared name: ${lines[0]}`)
    return { text: source, names: [declared[1]!] }
  })
}

const words = (text: string): ReadonlySet<string> => new Set(text.match(/\w+/g) ?? [])

/** A module constant or variable that holds data. */
const holdsData = (s: Statement): boolean => /^(?:export )?(?:const|let) /.test(s.text) && !/^(?:export )?const \w+ = (?:async )?(?:<[^>]*>)?\(/.test(s.text)

/** `name` and every statement of the module it needs, in source order. Data of the module comes with every statement that names
 * it, since what the others do to it is part of the program. A word that only looks like a use adds a statement, never drops
 * one. */
export function sliceOf(statements: readonly Statement[], name: string): readonly Statement[] {
  const kept = new Set<Statement>()
  const visit = (n: string): void => {
    for (const s of statements) {
      if (!s.names.includes(n) || kept.has(s)) continue
      kept.add(s)
      if (s.from !== undefined) continue
      for (const w of words(s.text)) visit(w)
      if (holdsData(s)) for (const user of statements) if (user.from === undefined && words(user.text).has(n)) user.names.forEach(visit)
    }
  }
  visit(name)
  return statements.filter((s) => kept.has(s))
}

export interface Suite {
  /** The directory of the project, relative to `root`. */
  readonly dir: string
  readonly root: string
  readonly files: ReadonlyMap<string, readonly Statement[]>
}

export function readSuite(dir: string, root = REPO): Suite {
  const src = join(root, dir, "src")
  return { dir, root, files: new Map(readdirSync(src).sort().map((f) => [f, statementsOf(readFileSync(join(src, f), "utf8"), f)])) }
}

/** `<file>#<name>` of `name` and of all it reaches in the suite. */
export function reachOf(suite: Suite, file: string, name: string, seen = new Set<string>()): ReadonlySet<string> {
  if (seen.has(`${file}#${name}`)) return seen
  seen.add(`${file}#${name}`)
  const slice = sliceOf(suite.files.get(file)!, name)
  const used = words(slice.filter((s) => s.from === undefined).map((s) => s.text).join("\n"))
  for (const s of slice) {
    if (s.from === undefined) s.names.forEach((n) => seen.add(`${file}#${n}`))
    else if (s.from.startsWith("./")) for (const n of s.names) if (used.has(n)) reachOf(suite, s.from.slice(2), n, seen)
  }
  return seen
}

/** The name of the module that holds one program alone. */
export const aloneFile = (file: string, name: string): string => `${file.replace(/\.ts$/, "")}__${name}.ts`

/** Writes a project in which each exported function of the suite is a module of its own, with the statements it needs and no
 * other. A module that others import (`shared`) stays whole. */
export function writeAlone(suite: Suite, shared: readonly string[]): { readonly root: string; readonly remove: () => void } {
  const root = mkdtempSync(join(tmpdir(), "unsound-alone-"))
  mkdirSync(join(root, "src"), { recursive: true })
  symlinkSync(join(REPO, "node_modules"), join(root, "node_modules"))
  writeFileSync(join(root, "tsconfig.json"), readFileSync(join(suite.root, suite.dir, "tsconfig.json"), "utf8"))
  for (const [file, statements] of suite.files) {
    if (shared.includes(file)) {
      writeFileSync(join(root, "src", file), `${statements.map((s) => s.text).join("\n")}\n`)
      continue
    }
    for (const name of exportedFunctions(statements)) writeFileSync(join(root, "src", aloneFile(file, name)), `${sliceOf(statements, name).map((s) => s.text).join("\n")}\n`)
  }
  return { root, remove: () => rmSync(root, { recursive: true, force: true }) }
}

/** The exported functions of a module, each once (an overload has several statements). */
export const exportedFunctions = (statements: readonly Statement[]): readonly string[] => [
  ...new Set(statements.filter((s) => /^export (?:async function|function|const \w+ = (?:async )?(?:<[^>]*>)?\()/.test(s.text)).map((s) => s.names[0]!)),
]

/* ---------------- Node ---------------- */

export type NodeOutcome = { readonly k: "ok"; readonly value: TslValue } | { readonly k: "threw"; readonly name: string; readonly value: TslValue }

const codec = valueCodec(typeTable([]))

/** The module at `path`, from the root of the repository. */
export const load = <M>(path: string): Promise<M> => import(pathToFileURL(join(REPO, path)).href) as Promise<M>

/** Settled when the run that was asked for last has ended. */
let last: Promise<unknown> = Promise.resolve()

/** What `call` does in Node with the module at `path`. Each run has modules of its own: a program may write to an object of its
 * module, and the test files of one worker share what `import()` loaded (`isolate: false`), so a second run would start from
 * what the first one left. The runs take turns, since two that load at the same time would share modules again. */
export function inNode<M>(path: string, call: (module: M) => unknown): Promise<NodeOutcome> {
  const run = last.then(() => outcomeOf(async () => {
    vi.resetModules()
    return call(await load<M>(path))
  }))
  last = Promise.allSettled([run])
  return run
}

/** A call from outside the project. Only `node` runs it, in modules of its own. */
export type OutsideCall = Omit<Call, "node"> & { readonly key: string; readonly node: () => Promise<NodeOutcome> }

/** The calls of a module that exports `CALLS`. */
export async function callsOf(path: string): Promise<readonly OutsideCall[]> {
  type Callers = { readonly CALLS: readonly Call[] }
  const { CALLS } = await load<Callers>(path)
  return CALLS.map((c, i) => ({ ...c, key: `${c.file}#${c.name} called`, node: () => inNode<Callers>(path, (callers) => callers.CALLS[i]!.node()) }))
}

async function outcomeOf(run: () => Promise<unknown>): Promise<NodeOutcome> {
  try {
    return { k: "ok", value: codec.encodeUntyped(await run()) }
  } catch (error) {
    if (error instanceof Error) return { k: "threw", name: error.name, value: codec.encodeUntyped({ name: error.name, message: error.message }) }
    return { k: "threw", name: typeof error, value: codec.encodeUntyped(error) }
  }
}

/* ---------------- Lean ---------------- */

/** One run of an emitted function: with no argument, with values that cross the boundary of the oracle, or with Lean terms
 * (a function has no other form). */
export interface Run {
  readonly key: string
  readonly file: string
  readonly name: string
  readonly args?: readonly unknown[]
  readonly lean?: string
  readonly node: NodeOutcome
}

export type LeanOutcome =
  | { readonly k: "refused"; readonly code: string }
  /** `extract` and `translate` accept it, and Lean does not. */
  | { readonly k: "rejected" }
  | { readonly k: "answer"; readonly answer: LeanAnswer }
  /** It reaches an external: what it does for each choice of answers. */
  | { readonly k: "open"; readonly answers: readonly LeanAnswer[] }

const str = (s: string): string => `(TsLean.JsString.ofUnits #[${Array.from({ length: s.length }, (_, i) => s.charCodeAt(i)).join(", ")}])`

/** An answer for each record of the program, from an answer for each of its fields. `shapes` is the text of Shapes.lean. A record with a field that
 * has no answer, as a function, has none either. */
export function recordAnswers(shapes: string): string {
  return [...shapes.matchAll(/^structure (\S+) where\n((?: {2}.*\n)*)/gm)].map(([, name, body]) => {
    const fields = [...body!.matchAll(/^ {2}(«[^»]*»|[^\s:]+) : /gm)].map((m) => m[1]!)
    const made = fields.map((f) => `${f} := (← Answer.make c (t ++ ${JSON.stringify(` ${f}`)}))`)
    return `instance : Answer TsLeanCorpus.Shapes.${name} := ⟨fun c t => if c.fields then do return { ${made.join(", ")} } else none⟩`
  }).join("\n")
}

/** The definitions that stand for the externals. `Reply` is an instance parameter of every definition below it (Lean adds a
 * section variable of a class to each definition), so one text is evaluated under each choice, and the emitted terms stay as
 * they are. `Tell` is what an answer may depend on: everything Lean can print of an operand. */
const replies = (shapes: string): string => `namespace UnsoundPrograms
structure Choice where
  salt : Option Nat
  str : TsLean.JsString
  num : TsLean.JsNum
  bool : Bool
  length : Nat
  raised : Option TsLean.TslValue
  /-- Whether a record of the program is answered field by field. Without it an operand of the type of the result can be the answer. -/
  fields : Bool
class Reply where
  choice : Option Choice
class Tell (α : Type) where
  tell : α → String
instance (priority := low) {α : Type} : Tell α := ⟨fun _ => "?"⟩
instance {α : Type} [Repr α] : Tell α := ⟨reprStr⟩
class Answer (α : Type) where
  make : Choice → String → Option α
instance (priority := low) {α : Type} : Answer α := ⟨fun _ _ => none⟩
def mixed (salt : Nat) (operands : String) : Nat := (mixHash (hash operands) (hash salt)).toNat / 8
instance : Answer TsLean.JsString := ⟨fun c t => some (match c.salt with | some _ => TsLean.JsString.ofString t | none => c.str)⟩
instance : Answer TsLean.JsNum := ⟨fun c t => some (match c.salt with | some n => .int (mixed n t % 1000003) | none => c.num)⟩
instance : Answer Bool := ⟨fun c t => some (match c.salt with | some n => mixed n t % 2 == 0 | none => c.bool)⟩
instance {α : Type} [Answer α] : Answer (List α) := ⟨fun c t => (List.range c.length).mapM fun i => Answer.make c (t ++ " at " ++ toString i)⟩
instance {α : Type} [Answer α] : Answer (Option α) := ⟨fun c t => if c.length == 0 then some none else (Answer.make c t).map some⟩
${recordAnswers(shapes)}
class Raise (ε : Type) where
  raise : TsLean.TslValue → Option ε
instance (priority := low) {ε : Type} : Raise ε := ⟨fun _ => none⟩
instance : Raise TsLean.TslValue := ⟨some⟩
def answer {ε α : Type} [r : Reply] [Answer α] [Raise ε] (given : Option α) (operands : List String) : TsLean.JsResult ε α :=
  match r.choice with
  | none => (none : Option _)
  | some c => match c.raised.bind Raise.raise with
    | some e => TsLean.throwJs e
    | none => match (Answer.make c (toString operands) : Option α) <|> given with
      | some a => pure a
      | none => (none : Option _)
class Enc (α : Type) where
  enc : α → TsLean.TslValue
instance : Enc TsLean.JsNum := ⟨TsLean.Oracle.encNum⟩
instance : Enc TsLean.JsString := ⟨TsLean.Oracle.encStr⟩
instance : Enc Bool := ⟨TsLean.Oracle.encBool⟩
instance : Enc Unit := ⟨TsLean.Oracle.encUnit⟩
instance {α : Type} [Enc α] : Enc (List α) := ⟨fun xs => .arr (xs.map Enc.enc)⟩
def observe {α : Type} [Enc α] (run : TsLean.JsResult TsLean.TslValue α) : TsLean.Oracle.Outcome := TsLean.Oracle.observe Enc.enc id false run
def decoded (args : List String) : List TsLean.TslValue := args.filterMap TsLean.TslValue.fromJsonString
def choices (strs : List TsLean.JsString) (nums : List TsLean.JsNum) (raised : TsLean.TslValue) : List Choice :=
  ⟨none, TsLean.JsString.ofString "", .int 0, true, 0, some raised, false⟩ :: ([false, true].flatMap fun fields => (List.range 4).flatMap fun length =>
    (strs.flatMap fun s => nums.flatMap fun n => [⟨none, s, n, true, length, none, fields⟩, ⟨none, s, n, false, length, none, fields⟩])
    ++ (List.range 16).map fun salt => ⟨some salt, TsLean.JsString.ofString "", .int 0, true, length, none, fields⟩)
def report (key : String) (strs : List TsLean.JsString) (nums : List TsLean.JsNum) (raised : TsLean.TslValue) (run : Reply → TsLean.Oracle.Outcome) : String :=
  let line (o : TsLean.Oracle.Outcome) : String := o.toJson.compress
  match run ⟨none⟩ with
  | .bottom _ => "OPEN\\t" ++ key ++ "\\t" ++ String.intercalate "\\t" (((choices strs nums raised).map fun c => line (run ⟨some c⟩)).eraseDups)
  | o => "DONE\\t" ++ key ++ "\\t" ++ line o
end UnsoundPrograms
section
variable [UnsoundPrograms.Reply]`

/** A file as a part of the one text: its imports are above, and so is its `open TsLean`. (Lean searches every open namespace for each
 * name, so 700 repeated commands cost three times the rest.) */
export const part = (text: string): string => text.split("\n").filter((l) => !l.startsWith("import ") && l !== "open TsLean").join("\n")

/** External.lean with a definition in place of each `opaque`. The name of the constant is one of the things its answer depends
 * on: two constants may differ. */
export function answeredExternals(text: string): string {
  const out = part(text).split("\n").map((line) => {
    if (!line.startsWith("opaque ")) return line
    const m = /^opaque (\S+) (.*) : TsLean\.JsResult ε (.*)$/.exec(line)
    if (m === null) throw new Error(`an external of another form: ${line}`)
    const [, name, binders, result] = m as unknown as [string, string, string, string]
    const operands = [...binders.matchAll(/\((p\d+) : /g)].map((p) => p[1]!)
    const variables = new Set(binders.match(/α\d+/g) ?? [])
    const needs = ["[UnsoundPrograms.Raise ε]", ...[...variables].flatMap((v) => [`[UnsoundPrograms.Tell ${v}]`, ...(result.includes(v) ? [`[UnsoundPrograms.Answer ${v}]`] : [])])]
    // `freeze(o: T): T`: an operand of the result's own type is an answer where no other is known.
    const given = [...binders.matchAll(/\((p\d+) : (α\d+)\)/g)].find((p) => p[2] === result)?.[1]
    return `def ${name} ${binders} ${needs.join(" ")} : TsLean.JsResult ε ${result} := UnsoundPrograms.answer ${given === undefined ? "none" : `(some ${given})`} [${[JSON.stringify(name), ...operands.map((p) => `UnsoundPrograms.Tell.tell ${p}`)].join(", ")}]`
  })
  return out.join("\n")
}

const oracleFile = (file: string): string => file.replace(/\.lean$/, "/Oracle.lean")

/** The emitted files that `needed` (names of modules of the suite) reach, as parts of one Lean text, in the order of their
 * imports. `externals` makes the text of External.lean, and `prelude` stands before it. */
export function emittedText({ translation }: Extracted, needed: readonly string[], externals: (text: string) => string, prelude = ""): { readonly text: string; readonly files: readonly string[] } {
  const { root, files } = translation
  const byLean = new Map([...translation.modules.values()].map((m) => [m.lean, m]))
  const order: string[] = []
  const seen = new Set<string>()
  const visit = (name: string): void => {
    const m = byLean.get(name)
    if (m === undefined || seen.has(name)) return
    seen.add(name)
    m.imports.forEach(visit)
    order.push(m.file)
  }
  // A module that no run needs is left out.
  for (const file of needed) visit(translation.modules.get(pathOf(translation, file))!.lean)
  const text = ["import TsLean", "import TsLean.Value", "import TsLean.Oracle", "open TsLean", part(files[`${root}/Shapes.lean`] ?? ""), prelude, externals(files[`${root}/External.lean`]!), ...order.map((f) => part(files[f]!))].join("\n")
  return { text, files: order }
}

/** The program as one Lean text, the emitted files, and the terms that say what each run gives. */
export function leanText(extracted: Extracted, runs: readonly Run[]): { readonly text: string; readonly prints: readonly string[] } {
  const emitted = emittedText(extracted, runs.map((r) => r.file), answeredExternals, replies(extracted.translation.files[`${extracted.translation.root}/Shapes.lean`] ?? ""))
  // A module with no function has no oracle.
  const oracles = emitted.files.map((file) => extracted.translation.files[oracleFile(file)]).filter((text) => text !== undefined)
  return { text: [emitted.text, ...oracles.map(part), "end", ""].join("\n"), prints: runs.map((r) => runTerm(extracted, r)) }
}

function runTerm({ translation, declaration }: Extracted, run: Run): string {
  const d = declaration(run.file, run.name)!
  let call: string
  if (run.lean !== undefined) call = `UnsoundPrograms.observe (${d.lean} ${run.lean})`
  else {
    // The entries of a module are numbered in the order of the table.
    const table = translation.oracle.filter((o) => o.module === d.module)
    const index = table.findIndex((o) => o.key === d.id)
    if (index < 0 || table[index]!.refused !== null) throw new Error(`the oracle has no entry for ${d.id}: ${table[index]?.refused}`)
    const namespace = /^namespace (\S+)$/m.exec(translation.files[oracleFile(translation.modules.get(d.module)!.file)]!)![1]!
    const args = (run.args ?? []).map((a) => JSON.stringify(JSON.stringify(toJson(codec.encodeUntyped(a)))))
    call = `${namespace}.entry_${index} (UnsoundPrograms.decoded [${args.join(", ")}])`
  }
  const { strs, nums } = leavesOf(run.node.value)
  // An external throws what the program throws in Node; where that is nothing, the value is one no program looks at.
  const raised = run.node.k === "threw" ? `((UnsoundPrograms.decoded [${JSON.stringify(JSON.stringify(toJson(run.node.value)))}]).headD (.str (TsLean.JsString.ofString "raised")))` : `(.str (TsLean.JsString.ofString "raised"))`
  return `UnsoundPrograms.report ${JSON.stringify(run.key)} [${["", "a", ...strs].map(str).join(", ")}] [${["0", "1", "2", ...nums].map((n) => `(.int (${n}))`).join(", ")}] ${raised} fun [UnsoundPrograms.Reply] => ${call}`
}

/** The texts and the integers in a value: answers an external may well give. */
function leavesOf(value: TslValue): { readonly strs: readonly string[]; readonly nums: readonly string[] } {
  const strs: string[] = []
  const nums: string[] = []
  const visit = (v: TslValue): void => {
    if (v.k === "str") strs.push(v.value)
    else if (v.k === "int") nums.push(v.digits)
    else if (v.k === "arr") v.items.forEach(visit)
    else if (v.k === "rec") v.fields.forEach(([, f]) => visit(f))
  }
  visit(value)
  return { strs: [...new Set(strs)], nums: [...new Set(nums)] }
}

const pathOf = (translation: Translation, file: string): string => {
  const path = [...translation.modules.keys()].find((p) => p.endsWith(`/${file}`) || p === file)
  if (path === undefined) throw new Error(`no module ${file}`)
  return path
}

type Emitted = Extract<DeclarationOutcome, { readonly status: "emitted" }>

/** `code`: what the readers of that state, or of that built-in, are refused with. */
export interface Writer {
  readonly by: string
  readonly code: "TSL-E217" | "TSL-E244"
}

export interface Extracted {
  readonly translation: Translation
  readonly modules: readonly TsirModule[]
  /** `<file>#<name>` → what the front end or the translator answers: a code, or `undefined` when both accept it. */
  readonly refusal: (file: string, name: string) => string | undefined
  /** The emitted declaration of a function, `undefined` when it is refused; the first instance of a generic function. */
  readonly declaration: (file: string, name: string) => Emitted | undefined
  /** Is an assumption recorded for the module of `file`, with this start of an id and this note? */
  readonly assumes: (file: string, id: string, says: RegExp) => boolean
  /** The code that can write the module state `name` of `file`, or the place that changes a built-in which the function uses, as their refusal names it (TSL-E244). */
  readonly writerOf: (file: string, name: string) => Writer | undefined
}

/** Extracts and translates a project of the suite. */
export async function translated(tsconfig: string, repoRoot: string): Promise<Extracted> {
  const { program, outcomes } = await extractTypeValid(tsconfig, { repoRoot })
  const translation = translate(program.modules)
  if (translation.projectRefusals.length > 0) throw new Error(translation.projectRefusals.map((r) => r.message).join("\n"))
  const fileOf = (id: string): string => id.slice(id.indexOf(":") + 1, id.lastIndexOf("#")).split("/").at(-1)!
  const front = new Map(outcomes.filter((o) => o.decl.startsWith("v:")).map((o) => [`${fileOf(o.decl)}#${idName(o.decl)}`, o]))
  const functions = [...translation.declarations.values()].filter((d) => d.kind === "function")
  // A generic function has a declaration for each instance: the first stands for it.
  const emitted = new Map([...functions].reverse().map((d) => [`${fileOf(d.id)}#${d.instanceOf ?? idName(d.id)}`, d]))
  return {
    translation,
    modules: program.modules,
    refusal: (file, name) => {
      const key = `${file}#${name}`
      const d = emitted.get(key)
      if (d?.status === "emitted") return undefined
      if (d !== undefined) return d.code
      const o = front.get(key)
      if (o === undefined || o.status !== "refused" || o.codes.length === 0) throw new Error(`${key} is neither emitted nor refused (${o?.status ?? "no outcome"})`)
      return o.codes[0]!
    },
    declaration: (file, name) => {
      const d = emitted.get(`${file}#${name}`)
      return d?.status === "emitted" ? d : undefined
    },
    assumes: (file, id, says) => program.modules.some((m) => m.path.endsWith(`/${file}`) && m.assumptions.some((a) => a.id.startsWith(id) && says.test(a.note))),
    writerOf: (file, name) => {
      const said = program.diagnostics.filter((d) => d.code === "TSL-E244" && d.span?.file.endsWith(`/${file}`) === true).map((d) => d.message)
      const byOf = (form: RegExp): string | undefined => said.map((text) => form.exec(text)).find((found) => found?.[1] === name)?.[2]
      const ofState = byOf(/: (\S+) holds module state that the (.+), which is not extracted/)
      if (ofState !== undefined) return { by: ofState, code: "TSL-E217" }
      const ofBuiltIn = byOf(/: (\S+) uses .+ in line \d+, and (?:\S+\/)?([^\s/]+) changes it$/)
      return ofBuiltIn === undefined ? undefined : { by: ofBuiltIn, code: "TSL-E244" }
    },
  }
}

/** Evaluates the runs, all in one Lean process. */
export async function evaluate(extracted: Extracted, runs: readonly Run[], name: string): Promise<ReadonlyMap<string, LeanOutcome>> {
  const out = new Map<string, LeanOutcome>()
  const accepted = runs.filter((r) => {
    const code = extracted.refusal(r.file, r.name)
    if (code !== undefined) out.set(r.key, { k: "refused", code })
    return code === undefined
  })
  if (accepted.length === 0) return out
  const { text, prints } = leanText(extracted, accepted)
  const { output } = await lean(text, { name, prints, runTimeoutMs: 600000 })
  for (const line of output.split("\n")) {
    const m = /(?:^|: info: )(DONE|OPEN)\t(.*)$/.exec(line)
    if (m === null) continue
    const [key, ...answers] = m[2]!.split("\t") as [string, ...string[]]
    const parsed = answers.map(parseLeanLine)
    out.set(key, m[1] === "DONE" ? { k: "answer", answer: parsed[0]! } : { k: "open", answers: parsed })
  }
  // No answer: the term, or a definition it needs, is not Lean. An error elsewhere is a defect of this file.
  const missing = accepted.filter((r) => !out.has(r.key))
  if (missing.length > 0 && !/: error/.test(output)) throw new Error(`no answer and no error for ${missing.map((r) => r.key).join(", ")}:\n${output.slice(0, 2000)}`)
  for (const r of missing) out.set(r.key, { k: "rejected" })
  return out
}

/* ---------------- the verdict ---------------- */

/** Why a program is not right: a value of a closed term that Node does not give; a statement that is false in Node and holds for
 * every answer of the externals; Lean that does not compile. */
export type Fault = "wrong value" | "false statement" | "rejected by Lean"

const NO_TYPES = typeTable([])

const agrees = (node: NodeOutcome, answer: LeanAnswer): boolean =>
  (answer.k === "ok" && node.k === "ok" && answer.post === undefined && compareValues(node.value, answer.value, null, NO_TYPES) === null) ||
  (answer.k === "throw" && node.k === "threw" && answer.post === undefined && compareValues(node.value, answer.value, null, NO_TYPES) === null)

/** The rule of the suite: refused, a fault of the model, or Node's value. */
export function judge(node: NodeOutcome, lean: LeanOutcome): Fault | undefined {
  switch (lean.k) {
    case "refused":
      return undefined
    case "rejected":
      return "rejected by Lean"
    case "open":
      // Every answer leads to a fault of the model: that is the outcome, as for a term with no external.
      return lean.answers.some((a) => agrees(node, a)) || lean.answers.every((a) => a.k === "fail") ? undefined : "false statement"
    case "answer": {
      const { answer } = lean
      if (answer.k === "fail") return undefined
      if (answer.k !== "ok" && answer.k !== "throw") throw new Error(`the run did not take place: ${JSON.stringify(answer)}`)
      return agrees(node, answer) ? undefined : "wrong value"
    }
  }
}

const shownValue = (v: TslValue): string => JSON.stringify(toJson(resolveShared(v)))

export const shownNode = (n: NodeOutcome): string => (n.k === "ok" ? shownValue(n.value) : `throws ${n.name}`)

export function shownLean(o: LeanOutcome): string {
  const one = (a: LeanAnswer): string => (a.k === "ok" ? shownValue(a.value) : a.k === "throw" ? `throws ${shownValue(a.value)}` : a.k === "fail" ? `fault ${a.reason}` : JSON.stringify(a))
  return o.k === "refused" ? `refused ${o.code}` : o.k === "rejected" ? "rejected by Lean" : o.k === "answer" ? one(o.answer) : `one of ${o.answers.slice(0, 6).map(one).join(" | ")}`
}

/** One program: what Node does, and what the emitted term does in a module with the others and alone. */
export interface Row {
  readonly key: string
  readonly node: NodeOutcome
  readonly together: LeanOutcome
  /** A call from outside has no second run: its function is one of the programs. */
  readonly alone: LeanOutcome | undefined
  /** The refused code that can write module state the program reaches. */
  readonly writer?: Writer | undefined
  /** The caller breaks an assumption that is recorded for the function: its value is no claim. */
  readonly excused: boolean
}

export function verdictOf({ node, together, alone, excused }: Row): Fault | "another outcome alone" | undefined {
  const faults = [together, ...(alone === undefined ? [] : [alone])].map((o) => judge(node, o))
  const fault = faults.find((f) => f !== undefined && !(excused && f !== "rejected by Lean"))
  if (fault !== undefined) return fault
  return alone !== undefined && outcomeKey(alone) !== outcomeKey(together) ? "another outcome alone" : undefined
}

/** The writer that a program is refused beside, where the program gives Node's value alone: there the writer is gone. No other
 * difference between the two runs is excused. */
export function refusedBeside({ node, together, alone, writer }: Row): string | undefined {
  if (writer === undefined || together.k !== "refused" || together.code !== writer.code || alone === undefined) return undefined
  const answers = alone.k === "answer" ? [alone.answer] : alone.k === "open" ? alone.answers : []
  return answers.some((a) => a.k !== "error" && a.k !== "fail" && agrees(node, a)) ? writer.by : undefined
}

/** What must not depend on the other programs of the module. The answers of an open program are a search, not a result. */
const outcomeKey = (o: LeanOutcome): string => (o.k === "open" ? "open" : shownLean(o))

/** The rows that are wrong and not in `expected` (task → keys), those of `refusedBeside` left out, and the entries of `expected` that no wrong row has. */
export function wrongRows(rows: readonly Row[], expected: Readonly<Record<string, readonly string[]>>): { readonly unlisted: readonly string[]; readonly passing: readonly string[] } {
  const listed = Object.entries(expected).flatMap(([task, keys]) => keys.map((key) => ({ task, key })))
  const keys = new Set(listed.map((l) => l.key))
  if (keys.size !== listed.length) throw new Error("a program is listed twice in the expected failures")
  const wrong = rows.filter((r) => verdictOf(r) !== undefined && refusedBeside(r) === undefined)
  const wrongKeys = new Set(wrong.map((r) => r.key))
  return {
    unlisted: wrong.filter((r) => !keys.has(r.key)).map((r) => `${r.key}: ${verdictOf(r)}. Node: ${shownNode(r.node)}. Lean: ${shownLean(r.together)}${r.alone === undefined ? "" : `. Alone: ${shownLean(r.alone)}`}`),
    passing: listed.filter((l) => !wrongKeys.has(l.key)).map((l) => `${l.task}: ${l.key}`),
  }
}
