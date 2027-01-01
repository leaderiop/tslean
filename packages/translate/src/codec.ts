import { isShared, mentionsUnknown, metAgain, namedOnce, ONE_NODE, pushAll, someType, unaliased, writtenOf } from "@ts-lean/tsir"
import { EFFECT_NO_CODEC, mentionsEffect } from "./types.ts"
import { addReaching, declEdges, declarationGroups, mentionedFirst, settle } from "@ts-lean/tsir"
import type { KeyForm, MemberKind, TsirModule, TypeId, TsirType, TsirTypeDecl, ValueCodec, ValueForm, VariantTag, Written } from "@ts-lean/tsir"
import { FORM_REFUSALS, tagsLeftOut, typeofOfKind, variantName } from "@ts-lean/tsir"
import { largeDeclaration } from "./large-types.ts"
import type { LayoutProblem, LeanNames } from "./lean-names.ts"
import { moduleNamespace } from "./lean-names.ts"
import { typeText } from "./shapes.ts"
import { structureNames } from "./tuple-forms.ts"
import { projName } from "./names.ts"
import { TEXT_WHOLE, docCommentText, isWellFormedUtf16, leanNumLiteral, leanStringLiteral, lineCommentText } from "./print.ts"
import type { ProgramIndex } from "./program.ts"
import { idModule } from "@ts-lean/tsir"
import { blamed, endingAt } from "./defects.ts"
import { typeofCtorName } from "./typeof-unions.ts"
import { mentionsRegExp } from "./regex-term.ts"
import { ctorIdent, tagTerm } from "./unions.ts"

/* ------------------------------------------------------------------ *
 * Lean codecs rendered from value forms (T-VAL-05, D-04 Decision 5,
 * EL-COMP-009 §7.3).
 *
 * The translator does not decide which types have a `tsl-value/0` encoding:
 * `ValueCodec.form` (`@ts-lean/tsir`) does, once. This module only RENDERS a
 * form into `TsLean.Oracle` combinator terms (`leanCodec`, `leanKeyKind`) and
 * the per-declaration record and union codecs into the declaring module's own
 * file (`codecBlock`, namespace `<Module>.Codec`). The DRT oracle
 * (`oracle.ts`) and a thrown value under the opaque error carrier
 * (`stmt.ts`) use the same terms, so the value a thrown record is encoded to
 * is the value the oracle decodes and observes.
 *
 * This module adds three refusals to the form's own. A type that holds a
 * `RegExp` or an Effect value has a form (`raw`) but a
 * Lean carrier that is no `TslValue`: `noCodecReason` decides that, for the
 * record codecs here, the oracle and a thrown value alike, and each asks it
 * before `ValueCodec.form` (T-TRK-55). An `unknown` has a codec
 * (`encUnknown`, T-P6-412), but no structural encoder: a value thrown under the
 * opaque error carrier that holds one is refused. And a Lean `String` cannot hold a lone
 * surrogate, so a record field name, a union tag or a literal /
 * enum member holding one has no Lean codec term (`lone surrogate`). It is
 * closed over references exactly like the form's refusals.
 * ------------------------------------------------------------------ */

const O = "TsLean.Oracle"
const DATE = "TsLean.JsDate"

/** A form (or declaration) that has no Lean codec term, and why. */
export class CodecRefused extends Error {}

/** A Lean string literal for `s`; a lone surrogate has no Lean `Char`, so it is refused. */
function leanLit(s: string): string {
  if (!isWellFormedUtf16(s)) throw new CodecRefused(`the name ${JSON.stringify(s)} contains a lone surrogate`)
  return leanStringLiteral(s)
}

/** The module path of a TSIR type id (`t:apps/x.ts#N` → `apps/x.ts`). */
function ownerPath(id: string): string {
  const path = idModule(id)
  if (path === undefined) throw new Error(`ts-lean internal error: ${id} is not a declaration id`)
  return path
}

type CodecDecl = Extract<TsirTypeDecl, { k: "record" | "union" }>
const hasCodec = (d: TsirTypeDecl): d is CodecDecl => d.k === "record" || d.k === "union"

/** What rendering needs of a program: the codec, the names and the declarations the Lean cannot hold a codec of. */
interface RenderView {
  readonly codec: ValueCodec
  readonly names: LeanNames
  readonly decls: ReadonlyMap<string, TsirTypeDecl>
  /** Declarations with a form but no Lean codec term (a lone surrogate in a name), closed over references. */
  readonly refused: Pick<ReadonlyMap<string, string>, "get">
  /** Strongly connected components of the declaration graph (`@ts-lean/tsir` `groups.ts`). */
  readonly groups: ReadonlyMap<string, readonly string[]>
  /** The declarations that also get a structural encoder `encS_<site>`: every union, every record with a constant its structure leaves out
   * ({@link constantFields}) or with a string-keyed plain object ({@link holdsPlain}), and every record that holds one of these (through fields, tuples, lists, maps, options and other records), but for those of `holdUnknown`. */
  readonly structural: ReadonlySet<string>
  /** The declarations that hold a value typed `unknown`: no structural encoder reads one ({@link UNKNOWN_THROWN}, T-P6-412). */
  readonly holdUnknown: ReadonlySet<string>
}
export interface CodecView extends RenderView {
  readonly refused: ReadonlyMap<string, string>
}

/** Work on the codec of the declaration `id`: an error of ours in it is the defect of that type (T-P6-772). */
const blamedCodec = <T>(id: string, run: () => T): T => blamed(id, idModule(id) ?? id, run, (error) => error instanceof CodecRefused)

const views = new WeakMap<ProgramIndex, CodecView>()

/** The codec view of a program (memoised per index: one program, one codec, one set of names). */
export function codecView(program: ProgramIndex, names: LeanNames): CodecView {
  const hit = views.get(program)
  if (hit !== undefined) return hit
  const { codec, types } = program.facts
  const refused = new Map<string, string>()
  const structural = new Set<string>()
  const holdUnknown = new Set<string>()
  const view: CodecView = { codec, names, decls: types, refused, groups: declarationGroups(types), structural, holdUnknown }
  // Intrinsic refusals first, then closure: rendering a declaration consults `refused` for its references, so a
  // declaration that mentions a refused one is refused too (a fixpoint).
  for (const id of types.keys()) if (largeDeclaration(id, types) !== undefined) refused.set(id, "Lean has no type for it")
  settle(types.keys(), (id, reads) => {
    const decl = types.get(id)!
    if (!hasCodec(decl) || refused.has(decl.id)) return false
    try {
      blamedCodec(decl.id, () => declCodec(decl, { ...view, refused: { get: (ref) => { reads(ref); return refused.get(ref) } } }))
      return false
    } catch (error) {
      if (!(error instanceof CodecRefused)) throw error
      refused.set(decl.id, error.message)
      return true
    }
  })
  // The declarations of a value typed `unknown`: a record with a part that is one, and whatever holds such a declaration (a fixpoint over the references).
  const held = new Map<string, readonly string[]>()
  for (const decl of types.values()) {
    if (!hasCodec(decl) || refused.has(decl.id)) continue
    if (decl.k === "union") {
      held.set(decl.id, decl.variants.map((v) => v.record))
      continue
    }
    const parts = blamedCodec(decl.id, () => (codec.recordForm(decl.id).fields ?? []).flatMap((f) => formParts(f.form)))
    held.set(decl.id, parts.flatMap((p) => (p.k === "record" || p.k === "union" ? [p.decl] : [])))
    if (parts.some((p) => p.k === "unknown")) holdUnknown.add(decl.id)
  }
  addReaching(holdUnknown, held.keys(), (id) => held.get(id)!)
  // The structural set: a union, a record with constants, or one with a field that mentions a member (a fixpoint over the references).
  for (const decl of types.values()) if ((decl.k === "union" || (decl.k === "record" && blamedCodec(decl.id, () => constantFields(decl, view)).length > 0)) && !refused.has(decl.id) && !holdUnknown.has(decl.id)) structural.add(decl.id)
  const records = [...types.values()].filter((decl) => decl.k === "record" && !refused.has(decl.id) && !holdUnknown.has(decl.id)).map((decl) => decl.id as string)
  for (const id of records) if (codec.recordForm(id as TypeId).fields?.some((f) => holdsPlain(f.form)) === true) structural.add(id)
  addReaching(structural, records, (id) => (codec.recordForm(id as TypeId).fields ?? []).flatMap((f) => [...formDecls(f.form)]))
  views.set(program, view)
  return view
}

/** The properties the values of the record `decl` have and its structure leaves out (EL-COMP-018), each once: its constants and its tags. The
 * typed encoding leaves them out too, since the type says them; the structural one, which nothing types, writes them. A field that two unions
 * give two tags is not among them: only the union says which one a value has. */
function constantFields(decl: Extract<TsirTypeDecl, { k: "record" }>, view: RenderView): readonly VariantTag[] {
  const tags = tagsLeftOut(decl, view.codec.types)
  return tags.filter((tag) => tags.every((other) => other === tag || other.field !== tag.field))
}

/** The parts of a form that hold no form themselves (a leaf, a record or a union by id), in order, each shared part once (T-P6-382). */
function formParts(form: ValueForm): readonly ValueForm[] {
  const parts: ValueForm[] = []
  const met = new Set<ValueForm>()
  const visit = (part: ValueForm): void => {
    if (met.has(part)) return
    met.add(part)
    switch (part.k) {
      case "list": visit(part.elem); return
      case "option": case "nilable": visit(part.some); return
      case "nullable":
        parts.push({ k: "null" })
        visit(part.some)
        return
      case "tuple": part.elems.forEach(visit); return
      case "typeofUnion": for (const member of part.members) visit(member.form); return
      case "map": visit(part.value); return
      default: parts.push(part)
    }
  }
  visit(form)
  return parts
}

/** The record and union declarations a form mentions (deep, by id). */
const formDecls = (form: ValueForm): readonly string[] => formParts(form).flatMap((p) => (p.k === "record" || p.k === "union" ? [p.decl] : []))

/** The `KeyKind` term of a `Map`/`Set` key form. */
export function leanKeyKind(key: KeyForm): string {
  switch (key.k) {
    case "num": case "str": case "bool": case "any": return `${O}.KeyKind.${key.k}`
    case "strIn": return `(${O}.KeyKind.strIn [${key.members.map(leanLit).join(", ")}])`
    case "numIn": return `(${O}.KeyKind.numIn [${key.members.map(leanNumLiteral).join(", ")}])`
    case "boolIn": return `(${O}.KeyKind.boolIn [${key.members.map(String).join(", ")}])`
  }
}

/** The qualified Lean name of the encoder (`enc`) or decoder (`dec`) of a record or union declaration. */
function codecName(id: string, kind: "record" | "union", dir: "enc" | "dec" | "encS", names: LeanNames): string {
  return `${names.codecNamespace(ownerPath(id))}.${dir}_${names.site(id, kind)}`
}

/** `{ enc, dec }` Lean terms for a value form: `enc : α → TslValue`, `dec : TsLean.Oracle.Dec α`, where `α` is the
 * Lean carrier of the type the form was made from. Throws `CodecRefused` for a form whose Lean spelling does not
 * exist (a lone surrogate, or a reference to a declaration that has none). */
export function leanCodec(form: ValueForm, view: RenderView): { readonly enc: string; readonly dec: string } {
  return { enc: leanEncoder(form, view), dec: leanDecoder(form, view) }
}

/** Whether a form, down to the declarations it names, has a string-keyed plain object. The typed encoding writes one as a `Map`, since
 * the type says which it is; the structural one writes the object (T-P6-430). Each part once: a tuple may share its parts (T-P6-382).
 * No member of a `typeofUnion` is one or a list of them (`typeofTagOfMember`); its record member is a declaration. */
function holdsPlain(form: ValueForm, met: Set<ValueForm> = new Set()): boolean {
  if (met.has(form)) return false
  met.add(form)
  switch (form.k) {
    case "map": return form.plain === true || holdsPlain(form.value, met)
    case "list": return holdsPlain(form.elem, met)
    case "option": case "nilable": case "nullable": return holdsPlain(form.some, met)
    case "tuple": return form.elems.some((part) => holdsPlain(part, met))
    default: return false
  }
}

/** The encoder term of a form. `mode: "structural"` is the encoder the unguided capture of Node produces
 * (`ValueCodec.encodeUntyped`: a record has its constants, and a union value is its variant's record, no `{variant}` wrapper), for
 * a value thrown under the opaque error carrier, which nothing types on the Node side; `typed` is the guided one.
 * An encoder never spells a literal, so only a reference to a declaration with no codec can refuse it. */
export const leanEncoder = (form: ValueForm, view: RenderView, mode: "typed" | "structural" = "typed"): string =>
  termOnce(form, "enc", view, (part, inner) => encoderTerm(part, view, mode, inner))

/** The term of `form`, built by `term` from the terms of its parts. A tuple form that is large and repeats a part (T-P6-382, the measure of
 * `@ts-lean/tsir` shared-types.ts) is bound by a `let` before its first use, so the text does not double with each level of a type
 * whose parts are the same type. A `let` and not a definition: every module spells the codecs it needs, and a tuple belongs to none. In the codec of a structure
 * it says its type: Lean would compare the name of the structure's field with a product that is written out (T-P6-450). */
function termOnce(form: ValueForm, prefix: "enc" | "dec", view: RenderView, term: (form: ValueForm, inner: (part: ValueForm) => string) => string): string {
  const known = new Map<ValueForm, { readonly text: string; readonly written: Written }>()
  const named = new Map<string, string>()
  const bound: { readonly name: string; readonly type: TsirType; readonly text: string }[] = []
  const of = (part: ValueForm): { readonly text: string; readonly written: Written } => {
    const before = known.get(part)
    if (before !== undefined) return before
    const inner: Written[] = []
    const text = term(part, (next) => {
      const { text, written } = of(next)
      inner.push(written)
      return text
    })
    const written = inner.length === 0 ? ONE_NODE : writtenOf(text, inner)
    let made = { text, written }
    if (part !== form && part.k === "tuple" && isShared(written)) {
      let name = named.get(text)
      if (name === undefined) {
        named.set(text, (name = `${prefix}_${named.size + 1}`))
        bound.push({ name, type: part.type, text })
      }
      made = { text: name, written: namedOnce(name) }
    }
    known.set(part, made)
    return made
  }
  const { text } = of(form)
  if (bound.length === 0) return text
  const isTyped = takesStructure(text) || bound.some((part) => takesStructure(part.text))
  const typed = (type: TsirType): string => (!isTyped ? "" : prefix === "enc" ? ` : ${typeIn(type, view)} → TsLean.TslValue` : ` : ${O}.Dec ${typeIn(type, view)}`)
  return `(${bound.map((part) => `let ${part.name}${typed(part.type)} := ${part.text}; `).join("")}${text})`
}

function encoderTerm(form: ValueForm, view: RenderView, mode: "typed" | "structural", inner: (part: ValueForm) => string): string {
  switch (form.k) {
    case "num": case "numLit": return `${O}.encNum`
    case "str": case "strIn": return `${O}.encStr`
    case "bool": case "boolLit": return `${O}.encBool`
    case "undef": return `${O}.encUnit`
    case "void": return `${O}.encVoid`
    case "list": return `(${O}.encList ${inner(form.elem)})`
    case "option": return `(${O}.encOption ${inner(form.some)})`
    // `T | null | undefined` (`TsLean.Nilable`, T-P6-56): each nil its own tag, the payload by its form.
    case "nilable": return `(${O}.encNilable ${inner(form.some)})`
    // `T | null` is `Option T` as `T | undefined` is: the form says which nil its `none` is (T-P6-632).
    case "nullable": return `(${O}.encNullable ${inner(form.some)})`
    case "null": return `${O}.encNull`
    case "date": return `${DATE}.encCell`
    case "map": return `(${O}.${mode === "structural" && form.plain === true ? "encDict" : "encMap"} ${inner(form.value)})`
    case "set": return `${O}.encSet`
    case "tuple": return leanTupleEncoder(form.elems.map(inner), structureNames(form.type, view.decls, (type) => typeIn(type, view)))
    case "record":
    case "union": {
      refuseIfNoCodec(form.decl, view)
      if (mode === "structural" && view.holdUnknown.has(form.decl)) throw new CodecRefused(UNKNOWN_THROWN)
      return codecName(form.decl, form.k, mode === "structural" && view.structural.has(form.decl) ? "encS" : "enc", view.names)
    }
    case "typeofUnion": {
      // The member's own encoding: of a primitive the same in both modes, of the record member (T-P6-135) the record's.
      const union = typeofUnionDecl(form.decl, view)
      const arms = form.members.map((m) => `| ${typeofCtorName(view.names, union, m.tag)} v => ${inner(m.form)} v`)
      return `(fun (x : ${view.names.ref(union.id, "typeofUnion")}) => match x with ${arms.join(" ")})`
    }
    case "unknown":
      if (mode === "structural") throw new CodecRefused(UNKNOWN_THROWN)
      return `${O}.encUnknown`
    case "raw": return `${O}.encRaw`
  }
}

/** The `typeofUnion` declaration a form names (the codec built the form from it). */
function typeofUnionDecl(id: string, view: RenderView): Extract<TsirTypeDecl, { k: "typeofUnion" }> {
  const decl = view.decls.get(id)
  if (decl?.k !== "typeofUnion") throw new Error(`ts-lean internal error: ${id} is not a typeofUnion declaration`)
  return decl
}

/** The `TslValue` constructor patterns of the values a member of a kind decodes from (one alternative group). */
const VALUE_PATTERNS: Readonly<Record<MemberKind, string>> = {
  string: "TsLean.TslValue.str _",
  number: "TsLean.TslValue.int _ | TsLean.TslValue.negZero | TsLean.TslValue.frac _ | TsLean.TslValue.nan | TsLean.TslValue.posInf | TsLean.TslValue.negInf",
  // `bigint` has no tsl-value/0 encoding: the form refuses a union with a bigint member before a decoder is rendered.
  bigint: "",
  boolean: "TsLean.TslValue.bool _",
  // The array member (`tsir/0.16`, T-P6-22): a list `{arr}`, the member's own `decList` reading the items.
  object: "TsLean.TslValue.arr _",
  // The record member (`tsir/0.18`, T-P6-135): a `{rec}`, read by the record's own decoder.
  record: "TsLean.TslValue.recV _",
}

/** The decoder term of a form. */
export const leanDecoder = (form: ValueForm, view: RenderView): string => termOnce(form, "dec", view, (part, inner) => decoderTerm(part, view, inner))

function decoderTerm(form: ValueForm, view: RenderView, inner: (part: ValueForm) => string): string {
  switch (form.k) {
    case "num": return `${O}.decNum`
    case "str": return `${O}.decStr`
    case "bool": return `${O}.decBool`
    case "undef": return `${O}.decUnit`
    case "void": return `${O}.decVoid`
    case "numLit": return `(${O}.decLitNum ${leanNumLiteral(form.value)})`
    case "boolLit": return `(${O}.decLitBool ${form.value ? "true" : "false"})`
    case "strIn": return form.members.length === 1 ? `(${O}.decLitStr ${leanLit(form.members[0]!)})` : `(${O}.decEnum [${form.members.map(leanLit).join(", ")}])`
    case "list": return `(${O}.decList ${inner(form.elem)})`
    case "option": return `(${O}.decOption ${inner(form.some)})`
    case "nilable": return `(${O}.decNilable ${inner(form.some)})`
    case "nullable": return `(${O}.decNullable ${inner(form.some)})`
    case "null": return `${O}.decNull`
    case "date": return `${DATE}.decCell`
    case "map": return `(${O}.decMap ${leanKeyKind(form.key)} ${inner(form.value)})`
    case "set": return `(${O}.decSet ${leanKeyKind(form.key)})`
    case "tuple": return leanTupleDecoder(form.elems.map(inner), structureNames(form.type, view.decls, (type) => typeIn(type, view)))
    case "record":
    case "union":
      refuseIfNoCodec(form.decl, view)
      return codecName(form.decl, form.k, "dec", view.names)
    case "typeofUnion": {
      // Dispatch on the value's kind (a string, a number, a boolean, a list, a record), then the member's own decoder: exactly
      // `ValueCodec.inhabits`, which checks the value at the member its kind names.
      const union = typeofUnionDecl(form.decl, view)
      const arms = form.members.map((m) => `| ${m.form.k === "date" ? "TsLean.TslValue.date _" : VALUE_PATTERNS[m.tag]} => ${typeofCtorName(view.names, union, m.tag)} <$> ${inner(m.form)} v`)
      return `(fun (v : TsLean.TslValue) => match v with ${arms.join(" ")} | _ => ${O}.malformed ${leanLit(`a ${form.members.map((m) => typeofOfKind(m.tag)).join(" or ")} (${union.name})`)} v)`
    }
    case "unknown": return `${O}.decUnknown`
    case "raw": return `${O}.decRaw`
  }
}

function refuseIfNoCodec(decl: string, view: RenderView): void {
  const why = view.refused.get(decl)
  if (why !== undefined) throw new CodecRefused(FORM_REFUSALS.noCodec(view.decls.get(decl)?.name ?? decl, why))
}

const typeIn = (type: TsirType, view: RenderView): string => typeText(type, { program: view.decls, names: view.names })

/** Does this text of a codec take a tuple that is a structure apart, or build one? */
const takesStructure = (text: string): boolean => text.includes(FROM_STRUCTURE) || text.includes(INTO_STRUCTURE)

/** How the two codecs of a structure begin. They are written out and no functions of the library: those would take the two fields' types as arguments, which
 * are products written out, and for the largest ones that costs Lean 2.4 times the time and the memory (T-P6-450). */
const FROM_STRUCTURE = "(fun (tuple : "
const INTO_STRUCTURE = "(fun (items : List TsLean.TslValue) => match items with "

/** How much of Lean's work a definition of ours may take that has the codec of a structure: five times what Lean gives one. Each product just below
 * the first structure is in it twice, once for each of its two uses, and one of them alone can take all that Lean gives. */
const CODEC_HEARTBEATS = 1_000_000

/** `lines`, a definition of ours or a `mutual` block of them, with {@link CODEC_HEARTBEATS} where a codec in it takes a structure apart. Never around
 * a definition of the program: what Lean gives up on there is left out by name (`gave-up.ts`). */
export const withWork = (lines: readonly string[], indent = ""): readonly string[] =>
  lines.some(takesStructure) ? [`${indent}set_option maxHeartbeats ${CODEC_HEARTBEATS} in`, ...lines] : lines

/** A tuple is an array on the JS side and a right-nested product in Lean (a one-element tuple is the element): the
 * item codecs are chained with `encTupCons`/`decTupCons` and closed by `encTuple`/`decTuple n`, so no term needs
 * the product type spelled out. A tuple that is a structure (`tuple-forms.ts`), and a rest of one, has a function of
 * its own in that place, which does the same with its two fields. */
function leanTupleEncoder(parts: readonly string[], structures: readonly string[]): string {
  const n = parts.length
  if (n === 0) return `${O}.encTuple0`
  let items = `(${O}.encTupLast ${parts[n - 1]!})`
  for (let i = n - 2; i >= 0; i -= 1) items = structures[i] === undefined ? `(${O}.encTupCons ${parts[i]!} ${items})` : `${FROM_STRUCTURE}${structures[i]}) => ${parts[i]!} tuple.fst :: ${items} tuple.snd)`
  return `(${O}.encTuple ${items})`
}

function leanTupleDecoder(parts: readonly string[], structures: readonly string[]): string {
  const n = parts.length
  if (n === 0) return `${O}.decTuple0`
  let items = `(${O}.decTupLast ${parts[n - 1]!})`
  for (let i = n - 2; i >= 0; i -= 1) items = structures[i] === undefined ? `(${O}.decTupCons ${parts[i]!} ${items})` : `${INTO_STRUCTURE}| item :: items => (do let first ← ${parts[i]!} item; let rest ← ${items} items; pure (⟨first, rest⟩ : ${structures[i]})) | [] => .error (.malformed "a tuple of the declared length"))`
  return `(${O}.decTuple ${n} ${items})`
}

/** The Lean definitions of one record or union declaration's codec pair, `keyword` being `def` or `partial def`.
 * Throws `CodecRefused` when the declaration has no codec. */
function declCodec(decl: CodecDecl, view: RenderView, keyword: "def" | "partial def" = "def"): readonly string[] {
  const { names, codec } = view
  const lean = names.ref(decl.id, decl.k)
  const enc = `enc_${names.site(decl.id, decl.k)}`
  const dec = `dec_${names.site(decl.id, decl.k)}`
  const encS = `encS_${names.site(decl.id, decl.k)}`
  if (decl.k === "record") {
    // A field that holds a carrier with no codec (T-P0-79, T-P6-07, T-P6-52, T-P5-03b) refuses the record, and so every
    // declaration that holds it. The record is asked about as the tuple of its fields, so that it reports the reason a
    // value holding the same carriers does, at the first field with that reason.
    const why = noCodecReason({ k: "tuple", elems: decl.fields.map((f) => f.type), readonly: true })
    if (why !== undefined) {
      const field = decl.fields.find((f) => noCodecReason(f.type) === why)!
      throw new CodecRefused(`the field \`${field.name}\` holds ${why}`)
    }
    const shape = codec.recordForm(decl.id)
    if (shape.fields === undefined) throw new CodecRefused((shape as { readonly refused: string }).refused)
    const fields = shape.fields.map((f, i) => {
      // `name?: T` and `name?: T | undefined` are both one `Option T` field in Lean (emit.ts `structureLines`).
      const form = f.optional && f.form.k === "option" ? f.form.some : f.form
      return { f, form, c: leanCodec(form, view), local: `f${i}`, name: leanLit(f.name), proj: projName(f.name) }
    })
    // Rendered for every record, so that a name no codec can write refuses the declaration where a field's does.
    const constants = constantFields(decl, view).map(({ field, tag }) => `(${leanLit(field)}, ${O}.${typeof tag === "string" ? "encStr" : "encBool"} ${tagTerm(tag, TEXT_WHOLE)})`)
    // A field with both nils (T-P6-766) is no `Option`: its `undefined` is the absent key.
    const optional = (x: (typeof fields)[number], enc: string): string => {
      const value = `x.${x.proj}`
      return x.form.k === "nilable" ? `(match ${value} with | TsLean.Nilable.undef => [] | given => [(${x.name}, ${enc} given)])` : `${O}.optEnc ${x.name} ${enc} ${value}`
    }
    const encOf = (pick: (x: (typeof fields)[number]) => string, first: readonly string[]): string => {
      const parts = [...(first.length === 0 ? [] : [`[${first.join(", ")}]`]), ...fields.map((x) => (x.f.optional ? optional(x, pick(x)) : `[(${x.name}, ${pick(x)} x.${x.proj})]`))]
      return `TsLean.TslValue.recV (${parts.length === 0 ? "[]" : parts.join(" ++ ")})`
    }
    // A `mutual` block has the limit in front of it: none stands inside.
    const defined = (lines: readonly string[]): readonly string[] => (keyword === "def" ? withWork(lines, "  ") : lines)
    const lines = [
      ...defined([
        `  /-- \`${docCommentText(decl.name)}\` → \`{rec}\` in declaration order (§4); an absent optional field stays absent. -/`,
        `  ${keyword} ${enc} (${fields.length === 0 ? "_x" : "x"} : ${lean}) : TsLean.TslValue :=`,
        `    ${encOf((x) => x.c.enc, [])}`,
      ]),
      ...defined([
        `  /-- \`{rec}\` → \`${docCommentText(decl.name)}\`: declared fields only, required fields present. -/`,
        `  ${keyword} ${dec} (v : TsLean.TslValue) : Except ${O}.DecodeError ${lean} := do`,
        `    let ${fields.length === 0 ? "_fields" : "fields"} ← ${O}.recFields [${fields.map((x) => x.name).join(", ")}] v`,
        ...fields.map(({ f, form, c, local, name }) => `    let ${local} ← ${f.optional && form.k === "nilable" ? "(fun o => _root_.Option.getD o TsLean.Nilable.undef) <$> " : ""}${f.optional ? `${O}.optField` : `${O}.reqField`} fields ${name} ${c.dec}`),
        `    pure ({ ${fields.map(({ local, proj }) => `${proj} := ${local}`).join(", ")} } : ${lean})`,
      ]),
    ]
    if (view.structural.has(decl.id)) {
      pushAll(lines, defined([
        `  /-- \`${docCommentText(decl.name)}\` → the structural \`{rec}\` an unguided capture of the value gives: its constants too, and a union field is its variant's record. -/`,
        `  ${keyword} ${encS} (${fields.length === 0 ? "_x" : "x"} : ${lean}) : TsLean.TslValue :=`,
        `    ${encOf((x) => leanEncoder(x.form, view, "structural"), constants)}`,
      ]))
    }
    return lines
  }
  const shape = codec.unionForm(decl.id)
  if (shape.variants === undefined) throw new CodecRefused((shape as { readonly refused: string }).refused)
  const tagField = shape.tagField ?? decl.tagField
  const variants = shape.variants.map((v) => {
    const record = view.decls.get(v.record)
    if (record === undefined || record.k !== "record") throw new CodecRefused(FORM_REFUSALS.noDeclaration(v.record))
    const why = view.refused.get(record.id)
    if (why !== undefined) throw new CodecRefused(`variant ${v.tag} of ${decl.name} has no codec: ${why}`)
    // The variant's structural encoding has the tag, as a field or as a constant, but where another union gives the record another one: the
    // union puts its own back, a string (`encTagged`) or a boolean (T-P6-14).
    const said = record.fields.some((f) => f.name === tagField) || constantFields(record, view).some((c) => c.field === tagField)
    return {
      name: leanLit(variantName(v.tag)),
      tagged: said ? "" : typeof v.tag === "string" ? `${O}.encTagged ${leanLit(tagField)} ${leanLit(v.tag)}` : `${O}.encTaggedWith ${leanLit(tagField)} (TsLean.TslValue.bool _root_.Bool.${v.tag})`,
      ctor: ctorIdent(decl, v.tag),
      enc: codecName(record.id, "record", "enc", names),
      encS: codecName(record.id, "record", view.structural.has(record.id) ? "encS" : "enc", names),
      dec: codecName(record.id, "record", "dec", names),
    }
  })
  return [
    `  /-- \`${docCommentText(decl.name)}\` → \`{variant: [tag, rec]}\` (§4; the tag is the constructor). -/`,
    `  ${keyword} ${enc} : ${lean} → TsLean.TslValue`,
    ...variants.map((v) => `    | .${v.ctor} r => TsLean.TslValue.variant ${v.name} (${v.enc} r)`),
    `  /-- \`{variant}\` → \`${docCommentText(decl.name)}\`: an undeclared tag is malformed. -/`,
    `  ${keyword} ${dec} (v : TsLean.TslValue) : Except ${O}.DecodeError ${lean} :=`,
    `    match v with`,
    ...variants.map((v) => `    | .variant ${v.name} r => ${lean}.${v.ctor} <$> ${v.dec} r`),
    `    | v => ${O}.malformed ${leanLit(`a variant of ${decl.name}`)} v`,
    ...(view.holdUnknown.has(decl.id) ? [] : [
      `  /-- \`${docCommentText(decl.name)}\` → the structural encoding an unguided capture of the value gives: that of the variant's record, its tag included, no \`{variant}\` wrapper. -/`,
      `  ${keyword} ${encS} : ${lean} → TsLean.TslValue`,
    ...variants.map((v) => `    | .${v.ctor} r => ${v.tagged === "" ? `${v.encS} r` : `${v.tagged} (${v.encS} r)`}`),
    ]),
  ]
}

/** Why `decl` has no codec term, or `null`: the codec's own refusal text (byte-equal to `ValueCodec`'s), or the
 * Lean spelling's. */
export function declCodecRefusal(decl: TsirTypeDecl, view: RenderView): string | null {
  if (!hasCodec(decl)) return null
  const lost = largeDeclaration(decl.id, view.decls)
  // Its form may be where the error of ours is.
  if (lost !== undefined && lost.code !== "TSL-E500") return `the type is refused (${lost.code})`
  const shape = decl.k === "record" ? view.codec.recordForm(decl.id) : view.codec.unionForm(decl.id)
  if ("refused" in shape) return shape.refused
  return view.refused.get(decl.id) ?? null
}

/** The `namespace <Module>.Codec` block of a module file: the encoder/decoder pair of every record and union the
 * module declares, in dependency order, after the module's types and before its functions. A declaration outside a
 * recursive group is a plain `def` pair (unfoldable, so a proof over a throw path can see through it); each
 * recursive group (`groups.ts`: a strongly connected component of the declaration graph) is one `mutual … end`
 * block of `partial def`s. A declaration with no codec gets a `-- no codec for <name>: <reason>` comment line.
 * Empty when the module declares no record or union. */
export function codecBlock(mod: TsirModule, view: RenderView): readonly string[] {
  const own = mod.types.filter(hasCodec)
  if (own.length === 0) return []
  const namespace = view.names.codecNamespace(mod.path)
  const live = new Set<string>()
  const notes: string[] = []
  for (const decl of own) {
    const why = blamedCodec(decl.id, () => declCodecRefusal(decl, view))
    if (why === null) live.add(decl.id)
    else notes.push(`  -- no codec for ${lineCommentText(decl.name)}: ${lineCommentText(why)}`)
  }
  const order = new Map(own.map((d, i) => [d.id as string, i] as const))
  const body: string[] = []
  // Everything the codecs of a group call is defined first. A group is known by its first member.
  const groupOf = (id: string): readonly string[] => view.groups.get(id) ?? [id]
  const mentioned = (head: string): readonly string[] => groupOf(head).flatMap((member) => declEdges(view.decls.get(member)!)).filter((edge) => view.decls.has(edge.id)).map((edge) => groupOf(edge.id)[0]!)
  for (const id of mentionedFirst(own.map((decl) => groupOf(decl.id)[0]!), mentioned)) {
    const decl = view.decls.get(id)!
    const group = groupOf(id)
    const members = group.filter((m) => live.has(m)).sort((a, b) => order.get(a)! - order.get(b)!)
    if (members.length === 0) continue
    const recursive = group.length > 1 || declEdges(decl).some((edge) => edge.id === id)
    if (recursive) {
      const block = ["  mutual"]
      for (const member of members) pushAll(block, blamedCodec(member, () => declCodec(view.decls.get(member) as CodecDecl, view, "partial def")).map((l) => `  ${l}`))
      block.push("  end")
      pushAll(body, withWork(block, "  "))
    } else {
      pushAll(body, blamedCodec(id, () => declCodec(decl as CodecDecl, view)))
    }
  }
  return [`namespace ${namespace}`, `  -- codecs of ${lineCommentText(mod.path)}'s records and unions (T-VAL-05) — do not edit`, ...notes, ...body, `end ${namespace}`]
}

/** The names a module's `namespace <Module>.Codec` block defines, read from the block itself (`def enc_Record_R`,
 * `partial def dec_Union_U`): exactly the spelling `declCodec` emits, with no second list to drift from it. */
function codecDefinitions(mod: TsirModule, view: RenderView): ReadonlySet<string> {
  const defined = new Set<string>()
  for (const line of codecBlock(mod, view)) {
    const match = /^\s*(?:partial\s+)?def\s+(\S+)/.exec(line)
    if (match !== null) defined.add(match[1]!)
  }
  return defined
}

/** The names a module's own functions and constants define in its Lean namespace. Its types are `Record_<N>`,
 * `Enum_<N>`, `Alias_<N>` and `Union_<N>`, never `enc_…`, `dec_…` or `encS_…`: no type can clash with a codec. */
function declaredNames(mod: TsirModule, names: LeanNames): ReadonlySet<string> {
  const declared = new Set<string>()
  for (const f of mod.functions) declared.add(names.site(f.id as string))
  for (const c of mod.constants) declared.add(names.site(c.id as string))
  return declared
}

/** `TSL-E510` for a module `<m>/codec.ts` whose Lean module `<Root>.<M>.Codec` is the namespace `<m>.ts`'s codecs are
 * defined in, when a name one of them defines is also a name the other defines (`<m>.ts` with a record `R` and
 * `<m>/codec.ts` with a function `enc_Record_R` both define `<Root>.<M>.Codec.enc_Record_R`: Lean says "already
 * declared", late, in the build). The two namespaces are compared as Lean compares them (exactly: `p/CODEC.ts` is
 * `<Root>.P.CODEC`, another namespace). `skip` holds the modules another layout problem already refuses: they are
 * neither a holder nor reported again. One per module that takes the codec namespace, naming the clashing names. */
export function codecClashProblems(program: ProgramIndex, view: RenderView, skip: ReadonlySet<string>): readonly LayoutProblem[] {
  // One live module per Lean namespace: two modules of one namespace (compared without case) are a layout problem.
  const holders = new Map<string, TsirModule>()
  const live = program.modules.filter((m) => !skip.has(m.path as string)).sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
  for (const m of live) {
    const key = moduleNamespace(m.path as string)
    holders.set(key, m)
  }
  const problems: LayoutProblem[] = []
  for (const m of live) endingAt(`the layout of the module ${m.path}`, () => {
    const suffix = moduleNamespace(m.path as string)
    if (!suffix.endsWith(".Codec")) return
    const holder = holders.get(suffix.slice(0, -".Codec".length))
    if (holder === undefined) return
    const defined = codecDefinitions(holder, view)
    const clash = [...declaredNames(m, view.names)].filter((name) => defined.has(name)).sort()
    if (clash.length === 0) return
    problems.push({
      code: "TSL-E510",
      module: m.path as string,
      message: `module ${m.path} maps to the Lean module <Root>.${suffix}, the namespace of the codecs of module ${holder.path}, and both define ${clash.join(", ")}: rename the file`,
    })
  })
  return problems
}

/** Why a type has no codec because of where it holds an `unknown` (T-P6-412): a set and the keys of a map travel as primitive keys,
 * and a function or a library value is not read. Everywhere else an `unknown` has one (`TsLean.Oracle.encUnknown`). */
export const UNKNOWN_NO_CODEC = "a value typed `unknown` has no tsl-value/0 codec as an element of a `Set`, as a key of a `Map`, or in a function or a library type (T-P6-412)"

/** Why a value thrown under the opaque error carrier is refused when it holds an `unknown` (T-P6-412): nothing types it when Node's
 * throw is captured (`ValueCodec.encodeUntyped`), so a plain object in it is read as a record there. */
export const UNKNOWN_THROWN = "a thrown value that holds a value typed `unknown` has no tsl-value/0 codec: no type says how to read it (T-P6-412)"

/** Does `type` hold an `unknown` where no codec reaches it ({@link UNKNOWN_NO_CODEC})? References are not followed; a part that
 * several paths lead to is asked about once (T-P6-382). */
function unknownOutOfReach(type: TsirType, met: Set<object> = new Set()): boolean {
  if (metAgain(type, met)) return false
  switch (type.k) {
    case "array": return unknownOutOfReach(type.elem, met)
    case "tuple": return type.elems.some((elem) => unknownOutOfReach(elem, met))
    case "option": return unknownOutOfReach(type.some, met)
    case "map": return mentionsUnknown(type.key) || unknownOutOfReach(type.value, met)
    case "opaque": return false
    default: return mentionsUnknown(type)
  }
}

/** Why a regular expression has no codec (T-P6-07): `TsLean.RegExp` is no `TslValue`, the wire format has no regular
 * expression, and Node's capture would not rebuild one. */
export const REGEXP_NO_CODEC = "a regular expression (`TsLean.RegExp`) has no tsl-value/0 codec (the wire format has no regular-expression value; T-P6-07)"

export { EFFECT_NO_CODEC }

/** Why a value thrown under the opaque error carrier is refused when it holds a `null` or a `Date` (T-P6-632). Nothing types it when Node's
 * throw is captured (`ValueCodec.encodeUntyped`), and what the model does with a caught value (`TsLean.Logic`) knows no nil but `undefined`. */
export const NULL_THROWN = "a thrown value that is or holds `null` has no tsl-value/0 codec: no type says how to read it (T-P6-632)"
export const DATE_THROWN = "a thrown value that holds a `Date` has no tsl-value/0 codec: no type says how to read it (T-P6-632)"

/** Why a value of this form cannot be thrown under the opaque carrier: it holds a `null` or a `Date`, down to the declarations it names. */
export function thrownRefusal(form: ValueForm, codec: ValueCodec): string | undefined {
  const met = new Set<string>()
  const left = [form]
  for (const next of left) {
    for (const part of formParts(next)) {
      if (part.k === "null") return NULL_THROWN
      if (part.k === "date") return DATE_THROWN
      if ((part.k !== "record" && part.k !== "union") || met.has(part.decl)) continue
      met.add(part.decl)
      if (part.k === "record") for (const field of codec.recordForm(part.decl).fields ?? []) left.push(field.form)
      else for (const variant of codec.unionForm(part.decl).variants ?? []) left.push({ k: "record", decl: variant.record })
    }
  }
  return undefined
}

/** Why a TSIR type has no tsl-value/0 codec because it holds a carrier the wire cannot encode; `undefined` otherwise
 * (`ValueCodec.form` then decides). The oracle, the thrown-value encoder and the record codecs ask it before
 * `codec.form`, which knows no Lean carrier and calls all four `raw`. The order is fixed: a type that holds two of them
 * reports the first. References are not followed (a declaration's codec is refused on its own field). */
export function noCodecReason(type: TsirType): string | undefined {
  if (unknownOutOfReach(type)) return UNKNOWN_NO_CODEC
  if (mentionsRegExp(type)) return REGEXP_NO_CODEC
  if (mentionsEffect(type)) return EFFECT_NO_CODEC
  return undefined
}
