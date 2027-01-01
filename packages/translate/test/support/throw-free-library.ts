import { readFileSync } from "node:fs"
import { join } from "node:path"
import { programTypeTable } from "@ts-lean/tsir"
import type { TsirExpr, TsirModule, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, leanNames } from "../../src/lean-names.ts"
import { libraryArgTypes } from "../../src/library-args.ts"
import { indexProgram } from "../../src/program.ts"
import { canonicalShape, isShaped, programShapes, sharedType } from "../../src/shapes.ts"
import { isStructure } from "../../src/tuple-forms.ts"
import type { Translation } from "../../src/translation.ts"
import { leanType } from "../../src/types.ts"
import { REPO } from "./lean-probe.ts"
import type { Results } from "./throw-free-results.ts"
import { scalarTerm } from "./scalar-terms.ts"
import { type PrinterOptions, type TermOf, valuePrinter } from "./value-printer.ts"

/** T-P6-705: a library function without a body in Lean answers from the record of Node.
 *
 * In Node a copy of the source notes each such call: what it got, what its callbacks were called with and gave, and what it gave. In Lean each place of
 * the source that makes such a call has a class of its own, in place of the function without a body, and every definition that reaches the place takes
 * the class. Its instance for one call of the program is the table of the record: it calls a callback as Node did, compares what comes, and gives
 * Node's answer. The emitted text is changed for the comparison only. */

type ExtCall = Extract<TsirExpr, { readonly k: "extCall" }>

/** One place of the source that calls a library function without a body. */
export interface Site {
  /** The number that the copy of the source notes; two nodes of one place have one. */
  readonly place: number
  readonly lean: string
  readonly ext: string
  /** The function without a body. */
  readonly name: string
  /** The receiver, if there is one, and the arguments. */
  readonly takes: readonly TsirType[]
  readonly result: TsirType
  /** For a `void` result: its one Lean value. The type is `Unit` for some of these functions. */
  readonly nothing: string
  readonly decl: string
}

/** What a function handed to the library got and gave. */
export interface CallbackCall {
  readonly args: readonly unknown[]
  readonly value?: unknown
  readonly threw?: true
}

export interface LibraryCall {
  readonly place: number
  readonly args: readonly ({ readonly value: unknown } | { readonly calls: readonly CallbackCall[] })[]
  readonly value?: unknown
  readonly threw?: true
  readonly noCopy?: true
  readonly seq: number
}

export interface Edit {
  readonly start: number
  readonly end: number
  readonly open: string
  readonly close: string
  /** An operand of a call, which stands around a call at the same place. */
  readonly operand: boolean
}

export interface Library {
  /** The files of the translation, with a class in place of each library function without a body. */
  readonly files: Readonly<Record<string, string>>
  /** The places that the definition `lean` reaches, or why its calls cannot be answered. */
  readonly sites: (lean: string) => readonly Site[] | string
  /** What is written into the copy of the source `path`, outer places before inner ones. */
  readonly edits: ReadonlyMap<string, readonly Edit[]>
  /** The row of a recorded call at `site`, or why it has none. */
  readonly row: (site: Site, call: LibraryCall) => Row
  /** The library function of a place, and what the call got, for a message. */
  readonly shown: (call: LibraryCall) => string
  /** The types whose equality the rows of `site` need. */
  readonly compared: (site: Site) => readonly TsirType[]
}

/** `test`: what the arguments have to be. `script`: the calls of the callbacks, as a Lean computation of whether they gave what they gave in Node. */
export interface Row {
  readonly test: string
  readonly script?: string
  readonly answer: string | null
  readonly shown: string
}

/** Why a function is not compared by value although Node's library calls are recorded. */
export class NotAnswered extends Error {}

const THEN = "Bind.bind (m := TsLean.JsResult _)"
const OPAQUE = /[\w.«»]+\.External\.(ext_\w+)/g
const stemOf = (ext: string): string => `ext_${ext.replace(/^x:/, "").replaceAll(/[^a-zA-Z0-9_]/g, "_")}`
const NOTHING = { Unit: "()", JsVoid: "(TsLean.JsVoid.of ())" } as const
const withoutHash = (name: string): string => name.replace(/_[0-9a-f]{8}$/, "")
const some = (type: TsirType): TsirType => (type.k === "option" ? type.some : type)

/** The library calls of a declaration in the order in which they are made: the operands of a call before the call. */
function callsOf(declaration: unknown): readonly ExtCall[] {
  const [out, seen] = [[] as ExtCall[], new Set<object>()]
  const walk = (part: unknown): void => {
    if (typeof part !== "object" || part === null || seen.has(part)) return
    seen.add(part)
    const call = (part as { readonly k?: unknown }).k === "extCall" ? (part as ExtCall) : undefined
    if (call !== undefined) for (const operand of operandsOf(call)) walk(operand)
    for (const [key, held] of Object.entries(part)) if (key !== "type" && key !== "span") walk(held)
    if (call !== undefined) out.push(call)
  }
  walk(declaration)
  return out
}
const operandsOf = (call: ExtCall): readonly TsirExpr[] => [...(call.receiver === undefined ? [] : [call.receiver]), ...call.args]

/** Also prints another value than the one of a literal type, which is in Lean only the text, the number or the boolean of it: that Node has another one
 * is what is compared. */
export const kindPrinter = (modules: readonly TsirModule[], part: PrinterOptions["part"]): TermOf => valuePrinter(modules, { given: (value, type) => (type.k === "lit" && typeof value === typeof type.value ? scalarTerm(value) : undefined), ...(part === undefined ? {} : { part }) })

/** A type as the emitted text of `modules` writes it, with `ε` for the type of what is thrown. */
export function typeTextOf(modules: readonly TsirModule[]): (type: TsirType) => string {
  const names = leanNames(indexProgram(modules), DEFAULT_LEAN_ROOT)
  const decls = new Map<string, TsirTypeDecl>(modules.flatMap((m) => m.types).map((d) => [d.id, d]))
  // A structure has no other text. Any other type is written out: a value can have one that the program does not name.
  const named = sharedType(programShapes(decls, names))
  const shared: typeof named = (type, ...rest) => (isStructure(type, decls) ? named(type, ...rest) : undefined)
  return (type) => leanType(type, { decls, program: decls, names, err: "ε", shared, refLean: (id) => {
    const decl = decls.get(id)
    return (decl === undefined || !isShaped(decl) ? undefined : canonicalShape(decl, decls, names)?.qualified) ?? names.ref(id, decl?.k)
  } })
}

export function libraryOf(modules: readonly TsirModule[], translation: Translation, results: Results, part: PrinterOptions["part"], definitionOf: (id: string) => { readonly file: string; readonly at: number; readonly end: number } | undefined, reached: (lean: string) => ReadonlySet<string>): Library {
  const table = programTypeTable(modules)
  const print = kindPrinter(modules, part)
  const typeText = typeTextOf(modules)

  const places = new Map<string, number>()
  const called: string[] = []
  const edits = new Map<string, Edit[]>()
  const refusedPlaces = new Map<number, string>()
  const sources = new Map<string, string>()
  const sourceOf = (path: string): string => sources.get(path) ?? (sources.set(path, readFileSync(join(REPO, path), "utf8")), sources.get(path)!)

  /** The number of the place of `call`, and what notes it there. */
  const placeOf = (call: ExtCall): number => {
    const { span } = call
    if (span === undefined) throw new NotAnswered("its place in the source is not known")
    const key = `${span.file} ${span.start} ${span.end}`
    const had = places.get(key)
    if (had !== undefined) return had
    const place = places.size
    places.set(key, place)
    called.push(call.ext)
    const text = sourceOf(span.file)
    const own = operandsOf(call).map((operand) => operand.span)
    const inside = own.every((at, i) => at !== undefined && at.start >= span.start && at.end <= span.end && (i === 0 || at.start >= own[i - 1]!.end))
    const why = !inside ? "an operand of it has no place of its own" : /\b(?:await|yield)\b/.test(text.slice(span.start, span.end)) ? "it waits inside" : own.some((at) => text[at!.start] === "`" && !/[(,[\s]/.test(text[at!.start - 1] ?? " ")) ? "it is a tagged template" : undefined
    if (why !== undefined) {
      refusedPlaces.set(place, why)
      return place
    }
    const list = edits.get(span.file) ?? []
    edits.set(span.file, list)
    list.push({ start: span.start, end: span.end, open: `globalThis.tslLibrary.at(${place}, ${own.length}, () => (`, close: "))", operand: false })
    own.forEach((at, slot) => {
      // `a?.b.m()` ends early where `a` is nil. The receiver is one operand here, so the call has to end early itself.
      const early = slot === 0 && call.receiver !== undefined && /\?\./.test(text.slice(at!.start, at!.end))
      const next = text.slice(at!.end).match(/^\s*(\.|\[|\?\.)/)?.[1]
      list.push({ start: at!.start, end: at!.end, open: `globalThis.tslLibrary.operand(${slot}, ${slot === 0 && call.receiver !== undefined}, (`, close: `))${early && next === "." ? "?" : early && next === "[" ? "?." : ""}`, operand: true })
    })
    return place
  }

  /** The parameters and the result of each function without a body, as its declaration has them. */
  const signatures = new Map(Object.values(translation.files).flatMap((text) => [...text.matchAll(/^opaque (ext_\w+) (.*)$/gm)].map(([, name, says]) => [name!, says!.split(/ \(p\d+ : |\) : /)] as const)))
  /** Some of these functions, `forEach` for one, have the type `Unit` where nothing is given. */
  const givesUnit = (says: string | undefined): boolean => says !== undefined && /TsLean\.JsResult ε Unit\)*$/.test(says)
  const bySite = new Map<string, Site[]>()
  const refused = new Map<string, string>()
  const inserts = new Map<string, { readonly at: number; readonly until: number; readonly text: string }[]>()
  const insert = (file: string, at: number, text: string, until = at): void => void inserts.set(file, [...(inserts.get(file) ?? []), { at, until, text }])
  let count = 0
  const declared = modules.flatMap((m) => [...m.functions, ...m.constants]).flatMap((d) => {
    const entry = translation.declarations.get(d.id)
    const found = entry?.status === "emitted" ? definitionOf(d.id) : undefined
    return entry?.status === "emitted" && found !== undefined ? [{ d, lean: entry.lean, ...found }] : []
  })
  for (const { d, lean, file, at, end } of declared) {
    const body = translation.files[file]!.slice(at, end)
    const found = [...body.matchAll(OPAQUE)]
    if (found.length === 0) continue
    const own: Site[] = []
    const changes: { readonly at: number; readonly until: number; readonly text: string }[] = []
    try {
      const calls = Map.groupBy(callsOf(d), (call) => stemOf(call.ext))
      for (const [stem, texts] of Map.groupBy(found, ([, name]) => withoutHash(name!))) {
        const nodes = calls.get(stem) ?? []
        if (nodes.length !== texts.length) throw new NotAnswered("the text does not say which call of the source it is")
        for (const [i, call] of nodes.entries()) {
          const place = placeOf(call)
          const why = refusedPlaces.get(place)
          if (why !== undefined) throw new NotAnswered(why)
          const takes = [...(call.receiver === undefined ? [] : [some(call.receiver.type)]), ...libraryArgTypes(call, table)]
          for (const type of takes) {
            const not = type.k === "fn" ? type.params.map((p) => results.without(p)).find((x) => x !== undefined) : results.without(type)
            if (not !== undefined && type.k !== "void") throw new NotAnswered(not.replace("its result holds", "an operand holds"))
          }
          const without = call.type.k === "void" ? undefined : results.without(call.type)
          if (without !== undefined) throw new NotAnswered(without.replace("its result", "what the library gives"))
          const name = `TslLibrary${count++}`
          const says = signatures.get(texts[i]![1]!) ?? []
          const unit = call.type.k === "void" && givesUnit(says.at(-1))
          const typed = takes.map((type, slot) => (type.k === "fn" && type.result.k === "void" && givesUnit(says[slot + 1]) ? typeText(type).replace(/TsLean\.JsVoid(\)*)$/, "Unit$1") : typeText(type)))
          const decl = `class _root_.${name} where\n  run : {ε : Type} → ${[...typed, `TsLean.JsResult ε ${unit ? "Unit" : typeText(call.type)}`].join(" → ")}`
          own.push({ place, lean: name, ext: call.ext, name: texts[i]![1]!, takes, result: call.type, nothing: NOTHING[unit ? "Unit" : "JsVoid"], decl })
          const text = texts[i]!
          changes.push({ at: at + text.index, until: at + text.index + text[0].length, text: `${name}.run` })
        }
      }
    } catch (error) {
      if (!(error instanceof NotAnswered)) throw error
      refused.set(lean, error.message)
      continue
    }
    bySite.set(lean, own)
    for (const change of changes) insert(file, change.at, change.text, change.until)
    insert(file, blockStart(translation.files[file]!, at), own.map(({ decl }) => `${decl}\n`).join(""))
  }

  const sitesOf = new Map<string, readonly Site[] | string>()
  const sites = (lean: string): readonly Site[] | string => {
    const had = sitesOf.get(lean)
    if (had !== undefined) return had
    const all = [...reached(lean)]
    const why = all.flatMap((name) => refused.get(name) ?? [])[0]
    const out = why ?? all.flatMap((name) => bySite.get(name) ?? [])
    sitesOf.set(lean, out)
    return out
  }
  /** Also what a definition beside a refused one takes: the text has to hold for it too. */
  for (const { lean, file, at } of declared) {
    const own = [...reached(lean)].flatMap((name) => bySite.get(name) ?? [])
    if (own.length === 0) continue
    const text = translation.files[file]!
    const after = at + /^[^\n]*?\bdef (?:«[^»]*»|[^\s:{(«])+/.exec(text.slice(at))![0].length
    insert(file, after, own.map(({ lean: name }) => ` [${name}]`).join(""))
  }
  const files = Object.fromEntries(Object.entries(translation.files).map(([file, text]) => {
    const own = (inserts.get(file) ?? []).toSorted((a, b) => b.at - a.at || b.until - a.until)
    return [file, own.reduce((out, { at, until, text: put }) => out.slice(0, at) + put + out.slice(until), text)]
  }))

  const said = (value: unknown): string => (JSON.stringify(value) ?? "undefined").slice(0, 120)
  const termOf = (value: unknown, type: TsirType): string => {
    try {
      return print(value, type)
    } catch {
      throw new NotAnswered("a value of a library call is not of its type")
    }
  }
  const script = (slot: number, type: Extract<TsirType, { readonly k: "fn" }>, calls: readonly CallbackCall[]): readonly ((rest: string) => string)[] => calls.map(({ args, value, threw }, i) => {
    const got = type.params.map((param, k) => ` (${termOf(type.rest === true && k === type.params.length - 1 ? args.slice(k) : args[k], param)})`)
    const called = `p${slot}${got.length === 0 ? " ()" : got.join("")}`
    const seen = `r${slot}_${i}`
    // Where it threw, that ends the call of the library too: nothing comes after it.
    if (threw === true) return () => `${THEN} (${called}) fun _ => pure false`
    if (type.result.k === "void" || results.without(type.result) !== undefined) return (rest) => `${THEN} (${called}) fun _ => ${rest}`
    const wanted = termOf(value, type.result)
    return (rest) => `${THEN} (${called}) fun ${seen} => if ${seen} == (${wanted} : type_of% ${seen}) then ${rest} else pure false`
  })
  const shown: Library["shown"] = ({ place, args }) => `${called[place]!.replace(/^x:es\//, "")} of ${args.map((arg) => ("calls" in arg ? "a function" : said(arg.value))).join(", ")}`
  const row: Library["row"] = (site, call) => {
    if (call.noCopy === true) throw new NotAnswered("a value of a library call has no copy")
    const [tests, steps] = [[] as string[], [] as ((rest: string) => string)[]]
    site.takes.forEach((type, slot) => {
      const got = call.args[slot]
      if (type.k === "fn") {
        if (got === undefined || !("calls" in got)) throw new NotAnswered("a value of a library call is not of its type")
        steps.push(...script(slot, type, got.calls))
      } else if (type.k !== "void") {
        if (got !== undefined && "calls" in got) throw new NotAnswered("a value of a library call is not of its type")
        tests.push(`p${slot} == (${termOf(got?.value, type)} : type_of% p${slot})`)
      }
    })
    return {
      test: tests.length === 0 ? "true" : tests.join(" && "),
      ...(steps.length === 0 ? {} : { script: steps.reduceRight((rest, step) => step(`(${rest})`), "pure true") }),
      answer: call.threw === true ? null : site.result.k === "void" ? `pure ${site.nothing}` : `pure (${termOf(call.value, site.result)})`,
      shown: shown(call),
    }
  }
  const compared: Library["compared"] = ({ takes }) => takes.flatMap((type) => (type.k === "fn" ? (results.without(type.result) === undefined ? [type.result] : []) : type.k === "void" ? [] : [type]))
  return { files, sites, edits, row, shown, compared }
}

/** Where the block of the definition at `at` starts: before its comment and its attributes, and before the `mutual` that it stands in. */
function blockStart(text: string, at: number): number {
  const before = text.slice(0, at)
  const mutual = before.lastIndexOf("\nmutual\n")
  if (mutual >= 0 && !/\nend\n/.test(before.slice(mutual))) return blockStart(text, mutual + 1)
  let start = at
  for (;;) {
    const line = text.lastIndexOf("\n", start - 2) + 1
    if (start === 0 || line >= start) return start
    const own = text.slice(line, start)
    if (/^(?:@\[|\/--|set_option .* in$)/.test(own.trimEnd())) start = line
    else if (/-\/\s*$/.test(own) && text.lastIndexOf("/--", start) > text.lastIndexOf("\ndef ", start)) start = text.lastIndexOf("\n", text.lastIndexOf("/--", start)) + 1
    else return start
  }
}

/** Lean's side of the order of the calls. `upTo`: so many calls of the record are known; the next one ends the program, and any other is a failure of
 * the model. `all`: every call of the record is known, and any other ends the program.
 *
 * Before a call of the library the model runs the callback itself, and takes one without a result for a failure of its own, as it does with a loop
 * that does not end: no result would not come out. So the end is a failure with a name, and `tslSaid` asks twice, with two names: a failure that is
 * not this end keeps its name. */
export const RUNS = `structure TslRun where
  upTo : Nat
  all : Bool
  mark : Bool
def tslEnd {ε α : Type} (run : TslRun) : TsLean.JsResult ε α := ExceptT.mk (some (.error (.model (if run.mark then .unsafeNumber else .nonIntegral))))
def tslOther {ε α : Type} (run : TslRun) : TsLean.JsResult ε α := if run.all then tslEnd run else ExceptT.mk (some (.error (.model .unsupported)))
def tslRow {ε α : Type} (run : TslRun) (i : Nat) (answer : TsLean.JsResult ε α) : TsLean.JsResult ε α :=
  if run.all || i < run.upTo then answer else if i == run.upTo then tslEnd run else ExceptT.mk (some (.error (.model .unsupported)))
def tslSaid (ask : TslRun → String) (upTo : Nat) (all : Bool) : String :=
  let first := ask { upTo, all, mark := true }
  if first == "unsafeNumber" && ask { upTo, all, mark := false } == "nonIntegral" then "no end"
  else if first == "unsafeNumber" || first == "nonIntegral" then "model" else first
`

/** The instance of `site` for the Lean variable `run`. `rows`: in the order of Node, each with its number. */
export function instanceOf(site: Site, rows: readonly (Row & { readonly at: number })[]): string {
  const names = site.takes.map((_, i) => `p${i}`)
  const body = rows.toReversed().reduce((next, { test, script, answer, at }) => {
    const gives = `tslRow run ${at} (${answer ?? "tslEnd run"})`
    if (script === undefined) return `if ${test} then ${gives} else ${next}`
    return `let next := fun (_ : Unit) => ${next}; if ${test} then ${THEN} (${script}) fun (same : Bool) => (if same then ${gives} else next ()) else next ()`
  }, "tslOther run")
  return `letI : ${site.lean} := ⟨${names.length === 0 ? body : `fun ${names.join(" ")} => ${body}`}⟩; `
}

/** What the copy of the source calls. It has to be there before the program loads. */
export const RECORDER = `const MOST = 400
let calls = [], stack = []
const copy = (value, onto) => {
  try { return structuredClone(value) } catch { onto.noCopy = true; return undefined }
}
globalThis.tslLibrary = {
  next: 0,
  take() { const had = calls; calls = []; stack = []; return had },
  at(place, operands, run) {
    const frame = { place, args: [], left: operands }
    stack.push(frame)
    const done = () => {
      stack.splice(stack.lastIndexOf(frame))
      // An operand that throws, or a receiver that is nil: the library is not called.
      if (frame.nil === true || frame.left > 0) return
      frame.seq = globalThis.tslLibrary.next++
      if (calls.length <= MOST) calls.push(frame)
    }
    let value
    try { value = run() } catch (error) { frame.threw = true; done(); throw error }
    frame.value = copy(value, frame)
    done()
    return value
  },
  operand(slot, receiver, value) {
    const frame = stack.at(-1)
    frame.left--
    if (receiver && (value === undefined || value === null)) frame.nil = true
    if (typeof value !== "function") { frame.args[slot] = { value: copy(value, frame) }; return value }
    const own = []
    frame.args[slot] = { calls: own }
    return function (...args) {
      const one = { args: args.map((arg) => copy(arg, {})) }
      own.push(one)
      let given
      try { given = value.apply(this, args) } catch (error) { one.threw = true; throw error }
      one.value = copy(given, {})
      return given
    }
  },
}
`
export const MOST_CALLS = 400

/** `text` with what `edits` open and close. */
export function edited(text: string, edits: readonly Edit[]): string {
  const marks = edits.flatMap(({ start, end, open, close, operand }) => [{ at: start, last: 1, other: -end, inner: operand ? 0 : 1, put: open }, { at: end, last: 0, other: -start, inner: operand ? 1 : 0, put: close }])
  let [out, from] = ["", 0]
  // At one place what ends there comes first, the inner before the outer, then what starts there, the outer before the inner.
  for (const { at, put } of marks.toSorted((a, b) => a.at - b.at || a.last - b.last || a.other - b.other || a.inner - b.inner)) {
    out += text.slice(from, at) + put
    from = at
  }
  return out + text.slice(from)
}
