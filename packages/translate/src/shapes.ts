import { idModule, isDateMember, isShared, isUnknownType, MEMBER_KINDS, mentionedFirst, namedOnce, ONE_NODE, partsOfType, pushAll, stronglyConnected, typeTable, unaliased, writtenOf } from "@ts-lean/tsir"
import { createHash } from "node:crypto"
import type { TsirField, TsirModule, TsirType, TsirTypeDecl, Written } from "@ts-lean/tsir"
import { largeDeclaration } from "./large-types.ts"
import { blamed, isRefusal } from "./defects.ts"
import { projName } from "./names.ts"
import { globalName, isWrittenWithParts, leanType } from "./types.ts"
import { isStructure, tupleForms } from "./tuple-forms.ts"
import { DERIVING_CLAUSE } from "./lean-names.ts"
import type { LeanNames } from "./lean-names.ts"
import type { TypeContext, TypeDecls, UnionPlace } from "./types.ts"
import { memberTagOf, typeofUnionHelperLines, typeofUnionInductiveLines } from "./typeof-unions.ts"
import { sortedVariants, unionHelperLines, unionInductiveLines } from "./unions.ts"

/* ------------------------------------------------------------------ *
 * Structural identity of records (T-P2-09-F4) and unions (T-P6-295).
 *
 * TypeScript typing of records is STRUCTURAL: `{ level: number;
 * compartments: readonly string[] }` declared in two modules, or twice in one
 * module under two names, is one type. The translator used to declare one Lean
 * `structure` per declaration, so `LabelLattice.Record_SecLabel` and
 * `SecurityLabel.Record_RecordCompartmentsLevel` were different Lean types
 * and a value could not cross a module boundary (or even cross two
 * same-shape declarations inside one module).
 *
 * Design: ONE canonical `structure` per record SHAPE, declared once in
 * `TsLeanCorpus/Shapes.lean` (namespace `TsLeanCorpus.Shapes`) and named by a
 * content hash of the shape. Each per-module `Record_X` becomes an
 * `abbrev Record_X := TsLeanCorpus.Shapes.Shape_...`, so every existing use
 * (structure literals, projections, `with` updates) keeps working and two
 * declarations of one shape are definitionally the same type.
 *
 * The shape is what TS compares: field names and (canonicalised) field types
 * and optionality. Fields are sorted by name (declaration order is not part of
 * a TS type). Nested types are canonicalised: a record field is named by ITS
 * shape, an enum by `JsString`, an alias by its target.
 *
 * A union is structural too, and the front end declares it once in every
 * module that names it, also where it is imported: `(string | number)[]` in a
 * field of an interface was one inductive for the module that reads the field
 * and another for the module it calls. So a union has one `inductive` in
 * `Shapes.lean` as well, with its helpers. What makes two unions one is what
 * TypeScript compares: the members, each by its canonical type, and for a
 * tagged union the name of the tag field; not the order they are written in.
 * The module's `Union_X` or `Sum_X` is an `abbrev` of it, and the names under
 * it (`Union_X.a`, `Union_X.tsTag`) are aliases of the names under the
 * canonical one (`type-decls.ts`), so nothing that names them changes.
 *
 * A declaration that reaches itself has a shape too (`shapeRecursive`, T-P6-458),
 * whether or not another one is the same type: the text of a module does not
 * depend on the modules it does not import. What reaches a declaration that
 * does not exist stays a `structure` or an `inductive` of its module, with no
 * `deriving` clause.
 * ------------------------------------------------------------------ */

export interface Shape {
  /** `Shape_<fields>_<8-hex sha256 of the key>`, `Union_<tags>_…` or `Sum_<kinds>_…` (unqualified). */
  readonly name: string
  readonly qualified: string
  /** The declaration lines (unqualified name; inside the namespace): the `structure`, or the `inductive` and its helpers. */
  readonly lines: readonly string[]
  /** Names (unqualified) of the shapes this one mentions. */
  readonly deps: readonly string[]
}

type RecordDecl = Extract<TsirTypeDecl, { k: "record" }>
type UnionDecl = Extract<TsirTypeDecl, { k: "union" }>
type TypeofUnionDecl = Extract<TsirTypeDecl, { k: "typeofUnion" }>
/** The declarations that have a canonical form of their own. */
export type ShapedDecl = RecordDecl | UnionDecl | TypeofUnionDecl

/** One field of a `structure`, as it is declared. */
interface StructureField {
  /** The name of the field in the source. */
  readonly name: string
  readonly type: string
  /** The declaration, without its indentation: `<name> : <type>`. */
  readonly line: string
}

/** The fields of a `structure` in the order they are declared, with their types: the ONE writer of a structure's fields,
 * of a shape's and of a nominal record's.
 *
 * A field of a Lean structure is a local name in the types of the fields after it, so a field named `Option`, `List`,
 * `TsLean` or like the root namespace captures the type of a later field (T-P6-242). `typeOf` is given the names that are
 * local where the type stands and writes around them (`TypeContext.captured`): a library name from `_root_`, which no field
 * captures (`names.ts#projName`). The reference to a type that is being declared has no such spelling: that type is itself
 * a local. So a field named like the root namespace is declared last, where it captures nothing. The order of its fields is
 * no part of a TS type, and nothing the translation emits reads a structure by position. */
export function structureFields(fields: readonly TsirField[], root: string, typeOf: (type: TsirType, captured: ReadonlySet<string>) => string): readonly StructureField[] {
  const rank = (field: TsirField): number => Number(field.name === root)
  const captured = new Set<string>()
  return [...fields].sort((a, b) => rank(a) - rank(b)).map((field) => {
    const base = typeOf(field.type, captured)
    const type = field.optional && field.type.k !== "option" ? `(${globalName("Option", captured)} ${base})` : base
    const name = projName(field.name)
    captured.add(name)
    return { name: field.name, type, line: `${name} : ${type}` }
  })
}

class NotCanonical extends Error {}

/** The canonical shapes of one program, each found once: a type is written with the NAME of the shape of a declaration it
 * mentions, so what a declaration is does not depend on the path that reached it. Without the table a declaration mentioned
 * twice is walked twice, and a chain of such declarations in a time exponential in its length. */
interface ProgramShapes {
  readonly decls: TypeDecls
  readonly names: LeanNames
  readonly byId: Map<string, Shape | undefined>
  readonly byName: Map<string, Shape>
  /** The aliases that are being read. */
  readonly open: Set<string>
  /** Each type that has parts, asked once ({@link kept}): `undefined` while it is being asked, or when it has no canonical form. */
  readonly types: Map<TsirType, Kept | undefined>
  /** The declarations that are being shaped and have no answer yet. */
  readonly pending: Map<string, ShapedDecl>
  /** Have the declarations of the program been asked for their shapes? */
  isBegun: boolean
}

const programs = new WeakMap<TypeDecls, WeakMap<LeanNames, ProgramShapes>>()

/** The table of the shapes of `decls` under `names`. */
export function programShapes(decls: TypeDecls, names: LeanNames): ProgramShapes {
  let byNames = programs.get(decls)
  if (byNames === undefined) programs.set(decls, (byNames = new WeakMap()))
  let shapes = byNames.get(names)
  if (shapes === undefined) byNames.set(names, (shapes = { decls, names, byId: new Map(), byName: new Map(), open: new Set(), types: new Map(), pending: new Map(), isBegun: false }))
  return shapes
}

/** `find()` with the alias `id` open; one that leads to itself through aliases and containers alone denotes no type. */
function opened<T>(id: string, shapes: ProgramShapes, find: () => T): T {
  if (shapes.open.has(id)) throw new NotCanonical()
  shapes.open.add(id)
  try {
    return find()
  } finally {
    shapes.open.delete(id)
  }
}

/** How the parts of a type are written: a declaration it mentions, a type in it that is written once, and the error type of its functions. */
interface Spelling {
  readonly refer: (decl: ShapedDecl) => string
  readonly shared: NonNullable<TypeContext["shared"]>
  readonly err?: string
}

/** With the shapes that are known. A type that mentions a declaration without one, or without one yet, has no canonical text. */
const withShapes = (shapes: ProgramShapes): Spelling => ({
  refer: (decl) => {
    const shape = shapes.pending.has(decl.id) ? undefined : shapeIn(decl, shapes)
    if (shape === undefined) throw new NotCanonical()
    return shape.qualified
  },
  shared: sharedType(shapes),
})

/** The canonical Lean text of `type`. */
function canonicalType(type: TsirType, shapes: ProgramShapes, captured: ReadonlySet<string>, spelling: Spelling): string {
  const { decls, names } = shapes
  return leanType(type, {
    decls,
    names,
    captured,
    err: spelling.err ?? "TsLean.TslValue",
    shared: spelling.shared,
    refLean: (id) => {
      const decl = decls.get(id)
      if (decl === undefined) throw new NotCanonical()
      switch (decl.k) {
        case "enum":
          return globalName("TsLean.JsString", captured)
        case "alias":
          return opened(id, shapes, () => canonicalType(decl.target, shapes, captured, spelling))
        case "union":
        case "typeofUnion":
        case "record":
          return spelling.refer(decl)
      }
    },
  })
}

/** What the text of a type is, and its name when it is written once. */
interface Kept {
  readonly written: Written
  readonly shape?: Shape
  /** It holds a function type, whose Lean type names the error type of the declaration it stands in. */
  readonly holdsFunction: boolean
}

/** The error type of a function type in the canonical form of a type that is written once: its parameter. */
const ERROR_PARAMETER = "ε"

/** What `type` is written as in `Shapes.lean`. A tuple, a function type and a type of the Effect adapter have no declaration, so a type that mentions one twice
 * writes it out twice: one that is large and repeats a part is an `abbrev` of its own (T-P6-382), by the measure TSIR has for its text
 * (`@ts-lean/tsir` shared-types.ts), here of the Lean text, so that types that are one Lean type are one here. Reducible: a proof, an
 * instance search and a projection see the product or the function. */
function kept(type: TsirType, shapes: ProgramShapes): Kept {
  const at = unaliased(type, shapes.decls)
  const parts = partsOfType(at)
  if (parts.length === 0) return { written: ONE_NODE, holdsFunction: false }
  begin(shapes)
  const known = shapes.types.get(at)
  if (known !== undefined) return known
  if (shapes.types.has(at)) throw new NotCanonical()
  shapes.types.set(at, undefined)
  try {
    const found = keptOf(at, parts, shapes)
    shapes.types.set(at, found)
    return found
  } catch (error) {
    // It can have a canonical form as soon as what it mentions has one.
    if (shapes.pending.size > 0) shapes.types.delete(at)
    throw error
  }
}

function keptOf(at: TsirType, parts: readonly TsirType[], shapes: ProgramShapes): Kept {
  const inner = parts.map((part) => kept(part, shapes))
  const spelling = withShapes(shapes)
  const text = canonicalType(at, shapes, NO_LOCALS, { ...spelling, err: ERROR_PARAMETER, shared: (part, err, captured) => (part === at ? undefined : spelling.shared(part, err, captured)) })
  const written = writtenOf(text, inner.map((part) => part.written))
  const holdsFunction = at.k === "fn" || inner.some((part) => part.holdsFunction)
  const parameter = holdsFunction ? ` (${ERROR_PARAMETER} : Type)` : ""
  if (at.k === "tuple" && isStructure(at, shapes.decls)) {
    const fields = [at.elems[0]!, tupleForms(shapes.decls).rest(at)].map((part) => canonicalType(part, shapes, NO_LOCALS, { ...spelling, err: ERROR_PARAMETER }))
    const name = shapeName("Tuple", [String(at.elems.length)], text)
    const lines = ["/-- A tuple type that is too large for a product: Lean's compiler stops at the name of a structure (T-P6-450). -/", `structure ${name}${parameter} where`, `  fst : ${fields[0]}`, `  snd : ${fields[1]}`]
    return { written: namedOnce(name), holdsFunction, shape: declared(name, lines, fields, shapes) }
  }
  if (isWrittenWithParts(at) && isShared(written)) {
    const [base, size, what] = at.k === "tuple" ? (["Tuple", at.elems.length, "tuple"] as const) : at.k === "fn" ? (["Function", at.params.length, "function"] as const) : (["Library", parts.length, "library"] as const)
    const name = shapeName(base, [String(size)], text)
    const lines = [`/-- A ${what} type that repeats a part, written once (T-P6-382). -/`, `abbrev ${name}${parameter} := ${text}`]
    return { written: namedOnce(name), holdsFunction, shape: declared(name, lines, [text], shapes) }
  }
  return { written, holdsFunction }
}

/** How a type is spelled that `Shapes.lean` writes once; `undefined` for any other. A type that holds a declaration without a canonical
 * form is written out where it is mentioned, and so is one in a declaration that it leads back to: no `abbrev` stands in a `mutual` block. */
export const sharedType = (shapes: ProgramShapes): NonNullable<TypeContext["shared"]> => (type, err, captured) => {
  try {
    const { shape, holdsFunction } = kept(type, shapes)
    if (shape === undefined) return undefined
    const name = globalName(shape.qualified, captured)
    return holdsFunction ? `(${name} ${err})` : name
  } catch (error) {
    if (error instanceof NotCanonical) return undefined
    throw error
  }
}

/** The Lean type of `type` in a declaration of the program: {@link leanType}, with the types that are written once by their names. */
export const typeText = (type: TsirType, ctx: { readonly program: TypeDecls; readonly names: LeanNames; readonly decls?: TypeDecls; readonly err?: string; readonly captured?: ReadonlySet<string> }): string =>
  leanType(type, { decls: ctx.program, ...ctx, shared: sharedType(programShapes(ctx.program, ctx.names)) })

/** A key of the Lean text `type` is written as in a declaration, every type in it written out: equal for two types exactly when the texts
 * are. Each type in it that {@link isWrittenWithParts} is a digest, made once. The names of {@link typeText} do not compare so: they are of the
 * canonical form, where two records with the same fields are one, and what tells them apart (a tag that only one says) is asked of
 * two types with different texts. */
export function typeTextKey(type: TsirType, ctx: Pick<TypeContext, "decls" | "names" | "err">): string {
  const digests = new Map<TsirType, string>()
  const digested = (part: TsirType): string => {
    let digest = digests.get(part)
    if (digest === undefined) digests.set(part, (digest = createHash("sha256").update(textOf(part)).digest("hex")))
    return digest
  }
  const textOf = (of: TsirType): string => leanType(of, { ...ctx, shared: (part) => (part === of ? undefined : digested(part)) })
  return textOf(type)
}

/** Whether each declaration of a program derives `Repr` and `BEq` ({@link derivable}). */
const derivables = new WeakMap<TypeDecls, Map<string | TsirType, boolean>>()

function derivablesOf(decls: TypeDecls): Map<string | TsirType, boolean> {
  let known = derivables.get(decls)
  if (known === undefined) derivables.set(decls, (known = new Map()))
  return known
}

/** Can `deriving Repr, BEq` be applied to a field of this type? An alias is read through the declaration lens
 * (T-VAL-08). A declaration is answered once, and with `false` while it is being read: a recursive type (through a record,
 * or through an alias and a container) is not derivable from anywhere on its cycle, and neither is an alias-only cycle. */
export function derivable(type: TsirType, decls: TypeDecls): boolean {
  switch (type.k) {
    case "num": case "bigint": case "str": case "bool": case "undef": case "null": case "lit":
      return true
    case "array":
      return derivable(type.elem, decls)
    case "opaque":
      // The `unknown` carrier `TsLean.Unknown` derives `Repr` and `BEq` (a holder record's slot, T-P0-79); every other
      // opaque type is an `opaque` constant with neither.
      return isUnknownType(type)
    case "option":
      return derivable(type.some, decls)
    case "tuple": {
      const known = derivablesOf(decls)
      const answer = known.get(type) ?? (!isStructure(type, decls) && type.elems.every((t) => derivable(t, decls)))
      known.set(type, answer)
      return answer
    }
    case "ref": {
      const known = derivablesOf(decls)
      const before = known.get(type.decl)
      if (before !== undefined) return before
      known.set(type.decl, false)
      const answer = derivableDecl(type, decls)
      known.set(type.decl, answer)
      return answer
    }
    default:
      return false
  }
}

/** The largest instance Lean finds, in instances it is made of (`synthInstance.maxSize`). */
const LEAN_INSTANCE_MAX = 128

/** Can `deriving Repr, BEq` handle a record with this field? Lean must find the two instances of the field's type, and that of a tuple is
 * made of one for each member at every depth: past Lean's bound the record derives none, instead of being refused by Lean (T-P6-382). */
const derivableField = (field: TsirField, decls: TypeDecls): boolean =>
  derivable(field.type, decls) && (["Repr", "BEq"] as const).every((of) =>
    instances(field.type, of, decls, new Map()) + Number(field.optional && field.type.k !== "option") <= LEAN_INSTANCE_MAX)

/** The Lean types whose `BEq` is made of their `DecidableEq`, so of two instances: the scalars, `Unit`, and the strings of an enum. */
const DECIDED: ReadonlySet<TsirType["k"]> = new Set(["num", "bigint", "str", "bool", "undef", "null", "void", "lit"])

/** Of how many instances the instance of a type is made. `made`: those of the tuples counted before. */
function instances(type: TsirType, of: "Repr" | "BEq", decls: TypeDecls, made: Map<TsirType, number>): number {
  const at = unaliased(type, decls)
  const decided = DECIDED.has(at.k) || (at.k === "tuple" && at.elems.length === 0) || (at.k === "ref" && decls.get(at.decl)?.k === "enum")
  if (decided) return of === "BEq" ? 2 : 1
  if (at.k !== "tuple") return 1 + partsOfType(at).reduce((sum, part) => sum + instances(part, of, decls, made), 0)
  const known = made.get(at)
  if (known !== undefined) return known
  const members = at.elems.map((elem) => instances(elem, of, decls, made))
  // `a × b × c` is the `Prod` of `a` and of `b × c`: one instance for each member and one for each pair. `Repr` has one more for the last member
  // when it is no pair itself (`instReprTupleOfRepr`).
  const size = members.length === 1 ? members[0]! : members.reduce((sum, own) => sum + own, members.length - 1) + Number(of === "Repr" && !isPair(at.elems.at(-1)!, decls))
  made.set(at, size)
  return size
}

/** Is the Lean type of `type` a product? */
function isPair(type: TsirType, decls: TypeDecls): boolean {
  const at = unaliased(type, decls)
  return at.k === "tuple" && (at.elems.length > 1 || (at.elems.length === 1 && isPair(at.elems[0]!, decls)))
}

function derivableDecl(type: Extract<TsirType, { k: "ref" }>, decls: TypeDecls): boolean {
  const resolved = typeTable(decls).resolve(type)
  if (resolved.k === "type") return derivable(resolved.ty, decls)
  if (resolved.k === "unresolved" || resolved.decl.k === "union") return false
  // The declaration an alias stands for is the declaration's own answer.
  if (resolved.decl.id !== type.decl) return derivable({ k: "ref", decl: resolved.decl.id }, decls)
  if (resolved.decl.k === "record") return resolved.decl.fields.every((f) => derivableField(f, decls))
  // A union of primitive members derives them when its members do: the `Date`'s cell does (T-P6-57), a record may not
  // (T-P6-108: a field typed as a function, or a record that holds the union).
  if (resolved.decl.k === "typeofUnion") return resolved.decl.members.every((m) => isDateMember(m) || derivable(m, decls))
  return true
}

/** The canonical shape of a declaration of `decls`, or `undefined` when it must stay a declaration of its module. */
export const canonicalShape = (decl: ShapedDecl, decls: TypeDecls, names: LeanNames): Shape | undefined => shapeIn(decl, programShapes(decls, names))

function shapeIn(decl: ShapedDecl, shapes: ProgramShapes): Shape | undefined {
  begin(shapes)
  if (!shapes.byId.has(decl.id)) shapeAll([decl], shapes)
  return shapes.byId.get(decl.id)
}

/** The declarations come before the first type that is asked for: a field that repeats that type would find it unanswered, and be written out. */
function begin(shapes: ProgramShapes): void {
  if (shapes.isBegun) return
  shapes.isBegun = true
  shapeAll([...shapes.decls.values()].filter(isShaped), shapes)
}

/** Work on the shape of `decl`: an error of ours in it is the defect of that type (T-P6-772), whoever asked for the shape. A type of the same
 * structure is shaped by itself, so it meets the error too. */
const blamedShape = <T>(decl: ShapedDecl, run: () => T): T => blamed(decl.id, idModule(decl.id)!, run, (error) => error instanceof NotCanonical || isRefusal(error))

/** What a declaration is, without its name: two of one kind with one key are one Lean type. */
interface Form {
  readonly kind: "Shape" | "Union" | "Sum"
  /** What a reader knows it by. */
  readonly parts: readonly string[]
  readonly key: string
  /** The types it mentions. */
  readonly types: readonly string[]
  /** The `structure` or the `inductive` under the name `name`, each line after `indent`, and what follows it. */
  readonly lines: (name: string, indent?: string) => { readonly type: readonly string[]; readonly helpers: readonly string[] }
}

function formOf(decl: ShapedDecl, shapes: ProgramShapes, spelling: Spelling): Form {
  switch (decl.k) {
    case "record":
      return recordForm(decl, shapes, spelling)
    case "union":
      return unionForm(decl, shapes, spelling)
    case "typeofUnion":
      return typeofUnionForm(decl, shapes, spelling)
  }
}

/** What a declaration, or a type that is written once, is with everything it mentions left out, and what it mentions in the order of the text. */
interface Skeleton {
  readonly text: string
  readonly refs: readonly string[]
  /** What a reader knows the shape by; a type that is written once has no shape here. */
  readonly form?: Pick<Form, "kind" | "parts">
}

/** The skeletons of declarations, by their ids. A type that repeats a part has one of its own, under the text of a number: written out in
 * each place its text could be exponential in its depth. What is measured has no name of a declaration in it, so equal types have one or none alike. */
class Skeletons {
  readonly of = new Map<string, Skeleton>()
  /** The types that have one. */
  readonly types = new Map<string, TsirType>()
  readonly #shapes: ProgramShapes
  readonly #measured = new Map<TsirType, { readonly written: Written; readonly id?: string } | undefined>()

  constructor(decls: Iterable<ShapedDecl>, shapes: ProgramShapes) {
    this.#shapes = shapes
    for (const decl of decls) {
      if (largeDeclaration(decl.id, shapes.decls) !== undefined) continue
      const refs: string[] = []
      try {
        const { kind, parts, key } = blamedShape(decl, () => formOf(decl, shapes, this.#leftOut(refs)))
        this.of.set(decl.id, { text: `${kind} ${key}`, refs, form: { kind, parts } })
      } catch (error) {
        if (!(error instanceof NotCanonical)) throw error
      }
    }
  }

  /** No Lean type and no quoted name has a bare `@`. */
  #leftOut(refs: string[], own?: TsirType): Spelling {
    const left = (id: string): string => (refs.push(id), "@")
    return {
      refer: (decl) => left(decl.id),
      shared: (part) => {
        const id = part === own ? undefined : this.#measure(part).id
        return id === undefined ? undefined : left(id)
      },
    }
  }
  #measure(type: TsirType): { readonly written: Written; readonly id?: string } {
    const at = unaliased(type, this.#shapes.decls)
    const parts = partsOfType(at)
    if (parts.length === 0) return { written: ONE_NODE }
    const known = this.#measured.get(at)
    if (known !== undefined) return known
    if (this.#measured.has(at)) throw new NotCanonical()
    this.#measured.set(at, undefined)
    const inner = parts.map((part) => this.#measure(part).written)
    const refs: string[] = []
    const text = canonicalType(at, this.#shapes, NO_LOCALS, this.#leftOut(refs, at))
    const written = writtenOf(text, inner)
    const id = isWrittenWithParts(at) && isShared(written) ? String(this.types.size) : undefined
    const found = id === undefined ? { written } : { written: namedOnce(text), id }
    this.#measured.set(at, found)
    if (id !== undefined) {
      this.types.set(id, at)
      this.of.set(id, { text, refs })
    }
    return found
  }
}

/** Gives each of the declarations its shape, or none (`undefined`).
 *
 * A declaration that reaches no cycle is written with the shapes of what it mentions. For the others (T-P6-458) TypeScript compares
 * what they unroll to: `interface A { next: B | null }` and `interface B { next: B | null }` are one type. So the declarations are put in
 * one class until something tells them apart: their skeletons, then the classes of what they mention. Each class is declared once for the
 * program, in one `mutual` block with the classes that reach it and that it reaches. */
function shapeAll(asked: readonly ShapedDecl[], shapes: ProgramShapes): void {
  const { pending } = shapes
  pending.clear()
  for (const decl of asked) if (!shapes.byId.has(decl.id)) pending.set(decl.id, decl)
  const answer = (id: string, shape: Shape | undefined): void => {
    shapes.byId.set(id, shape)
    pending.delete(id)
  }
  const decls = new Map(pending)
  const skeletons = new Skeletons(decls.values(), shapes)
  // What mentions a declaration without a canonical form has none.
  const refsOf = (id: string): readonly string[] => skeletons.of.get(id)?.refs ?? []
  const lost = new Set<string>()
  const isLost = (id: string): boolean => (skeletons.of.has(id) ? lost.has(id) : shapes.byId.get(id) === undefined)
  const recursive = new Set<string>()
  for (const group of stronglyConnected([...decls.keys(), ...skeletons.types.keys()], refsOf)) {
    const refs = group.flatMap(refsOf)
    const isCycle = group.length > 1 || refs.includes(group[0]!)
    if (group.some(isLost) || refs.some(isLost)) {
      for (const id of group) {
        lost.add(id)
        if (decls.has(id)) answer(id, undefined)
      }
    } else if (isCycle || refs.some((id) => recursive.has(id))) {
      for (const id of group) {
        recursive.add(id)
        // No container derives what it holds does not, so nothing that leads to a cycle does. Said here, a long one is not walked for it.
        if (decls.has(id)) derivablesOf(shapes.decls).set(id, false)
      }
    } else {
      const decl = decls.get(group[0]!)
      if (decl !== undefined) answer(decl.id, blamedShape(decl, () => canonicalOf(formOf(decl, shapes, withShapes(shapes)), shapes)))
    }
  }
  if (recursive.size > 0) shapeRecursive([...recursive], decls, skeletons, shapes, answer)
}

export const isShaped = (decl: TsirTypeDecl): decl is ShapedDecl => decl.k === "record" || decl.k === "union" || decl.k === "typeofUnion"

function shapeRecursive(ids: readonly string[], decls: ReadonlyMap<string, ShapedDecl>, skeletons: Skeletons, shapes: ProgramShapes, answer: (id: string, shape: Shape) => void): void {
  const isOwn = new Set(ids)
  /** The text of what is not recursive, or has its shape. */
  const textOf = (id: string): string => {
    const type = skeletons.types.get(id)
    return type === undefined ? shapes.byId.get(id)!.qualified : canonicalType(type, shapes, NO_LOCALS, withShapes(shapes))
  }
  const refsOf = (id: string): readonly string[] => skeletons.of.get(id)!.refs
  const classes = classesOf(ids, (id) => JSON.stringify([skeletons.of.get(id)!.text, refsOf(id).map((ref) => (isOwn.has(ref) ? "" : textOf(ref)))]), refsOf)
  /** The first of each class stands for it. */
  const members = Map.groupBy(ids, (id) => classes.get(id)!)
  const firstOf = (id: string): string => members.get(classes.get(id)!)![0]!
  const mentions = (first: string): readonly string[] => refsOf(first).filter((ref) => isOwn.has(ref)).map(firstOf)
  for (const all of stronglyConnected([...members.values()].map(([first]) => first!), mentions)) {
    // A type that is written once is no declaration of the block: it is written out there.
    const group = all.filter((id) => decls.has(id))
    const known = (shape: Shape, first: string): void => {
      for (const id of members.get(classes.get(first)!)!) answer(id, shape)
    }
    if (all.length === 1 && !mentions(all[0]!).includes(all[0]!)) {
      if (group.length === 1) known(blamedShape(decls.get(group[0]!)!, () => canonicalOf(formOf(decls.get(group[0]!)!, shapes, withShapes(shapes)), shapes)), group[0]!)
      continue
    }
    const inGroup = new Set(all)
    /** All that `from` unrolls to: each class of the group once, in the order it is met from there. */
    const unrolled = (from: string): string => {
      const met = new Map([[from, 0]])
      const texts: string[] = []
      for (const first of met.keys()) {
        const { text, refs } = skeletons.of.get(first)!
        texts.push(JSON.stringify([text, refs.map((id) => {
          const ref = isOwn.has(id) ? firstOf(id) : id
          if (!inGroup.has(ref)) return textOf(ref)
          if (!met.has(ref)) met.set(ref, met.size)
          return met.get(ref)!
        })]))
      }
      return texts.join("\n")
    }
    const names = new Map(group.map((first) => {
      const { kind, parts } = skeletons.of.get(first)!.form!
      return [first, shapeName(kind, parts, unrolled(first))] as const
    }))
    const spelling = withShapes(shapes)
    const inBlock: Spelling = {
      ...spelling,
      refer: (decl) => {
        const name = isOwn.has(decl.id) ? names.get(firstOf(decl.id)) : undefined
        return name === undefined ? spelling.refer(decl) : `${shapes.names.shapes}.${name}`
      },
    }
    // By name: the text does not depend on the order of the modules.
    const ordered = [...group].sort((a, b) => (names.get(a)! < names.get(b)! ? -1 : 1))
    const forms = ordered.map((first) => blamedShape(decls.get(first)!, () => formOf(decls.get(first)!, shapes, inBlock)))
    // One alone is a record: a union reaches itself only through the record of a member.
    const alone = forms.length === 1
    const written = forms.map((form, i) => blamedShape(decls.get(ordered[i]!)!, () => form.lines(names.get(ordered[i]!)!, alone ? "" : "  ")))
    const lines = alone ? written[0]!.type : ["mutual", ...written.flatMap((w) => w.type), "end", ...written.flatMap((w) => w.helpers)]
    // The first of the group stands for its lines.
    const leader = names.get(ordered[0]!)!
    for (const [i, first] of ordered.entries()) {
      const name = names.get(first)!
      known(i === 0 ? declared(name, lines, forms.flatMap((form) => form.types), shapes, new Set(names.values())) : declared(name, [], [`${shapes.names.shapes}.${leader}`], shapes), first)
    }
  }
}

/** The number of the class of each of `ids`: two are in one when nothing they unroll to differs. Those with one key start in one class, and a
 * class is divided when what its members mention is in different ones. Looked at again is only what mentions a member that got a new number,
 * and the largest part keeps the old one: a long chain costs in line with its length. */
function classesOf(ids: readonly string[], keyOf: (id: string) => string, refsOf: (id: string) => readonly string[]): ReadonlyMap<string, number> {
  const users = new Map(ids.map((id) => [id, new Set<string>()] as const))
  for (const id of ids) for (const ref of refsOf(id)) users.get(ref)?.add(id)
  const members = [...Map.groupBy(ids, keyOf).values()].map((same) => new Set(same))
  const classes = new Map(members.flatMap((same, number) => [...same].map((id) => [id, number] as const)))
  for (let open: ReadonlySet<string> = new Set(ids); open.size > 0;) {
    // All of a round is read before any of it is renumbered. What is not `open` mentions no new number, so it differs from all that is.
    const parted = [...Map.groupBy(open, (id) => classes.get(id)!)].map(([number, some]) =>
      ({ number, looked: some.length, parts: [...Map.groupBy(some, (id) => refsOf(id).map((ref) => classes.get(ref)).join()).values()] }))
    const next = new Set<string>()
    for (const { number, looked, parts } of parted) {
      const same = members[number]!
      parts.sort((a, b) => b.length - a.length)
      const rest = same.size - looked
      if (rest >= parts[0]!.length) parts.unshift([])
      else if (rest > 0) {
        const own = new Set(parts.flat())
        parts.push([...same].filter((id) => !own.has(id)))
      }
      for (const part of parts.slice(1)) {
        for (const id of part) {
          same.delete(id)
          classes.set(id, members.length)
          for (const user of users.get(id)!) next.add(user)
        }
        members.push(new Set(part))
      }
    }
    open = next
  }
  return classes
}

/** The shape of a form whose types are shapes. */
function canonicalOf(form: Form, shapes: ProgramShapes): Shape {
  const name = shapeName(form.kind, form.parts, form.key)
  const { type, helpers } = form.lines(name)
  return declared(name, [...type, ...helpers], form.types, shapes)
}

/** {@link canonicalShape} of a record. */
export const shapeOfRecord: (decl: RecordDecl, decls: TypeDecls, names: LeanNames) => Shape | undefined = canonicalShape

const SHAPE_KINDS = ["Shape", "Union", "Sum", "Tuple", "Function", "Library"] as const

/** The name of a shape: its kind, what a reader knows it by, and the hash of its key, which is what identifies it. */
function shapeName(kind: (typeof SHAPE_KINDS)[number], parts: readonly string[], key: string): string {
  const hash = createHash("sha256").update(key).digest("hex").slice(0, 8)
  const stem = parts.map((part) => part.replaceAll(/[^a-zA-Z0-9]/g, "")).join("_").slice(0, 40)
  return `${kind}_${stem === "" ? "empty" : stem}_${hash}`
}

/** The shape `name` with the `types` its declaration mentions, one for the program. `own`: the names that its lines declare. */
function declared(name: string, lines: readonly string[], types: readonly string[], { names, byName }: ProgramShapes, own: ReadonlySet<string> = new Set()): Shape {
  const existing = byName.get(name)
  if (existing !== undefined) {
    // Same name must mean the same declaration: an 8-hex-digit collision (or
    // a `derivable` that disagrees with the key) would silently conflate two
    // types, so it is an internal error, never a merge.
    if (existing.lines.join("\n") !== lines.join("\n")) {
      throw new Error(`ts-lean internal error: record shape name ${name} denotes two different structures`)
    }
    return existing
  }
  // Read from the types alone: the name of a field may be any text, the name of a shape too.
  const deps = types.flatMap((type) => mentionedShapes(type, names))
  const shape: Shape = { name, qualified: `${names.shapes}.${name}`, lines, deps: [...new Set(deps)].filter((dep) => !own.has(dep)).sort() }
  byName.set(name, shape)
  return shape
}

/** The names of the shapes `text` mentions. */
const mentionedShapes = (text: string, names: LeanNames): readonly string[] =>
  [...text.matchAll(new RegExp(`${names.shapes.replaceAll(".", "\\.")}\\.((?:${SHAPE_KINDS.join("|")})_[A-Za-z0-9_]+)`, "g"))].map((m) => m[1]!)

function recordForm(decl: RecordDecl, shapes: ProgramShapes, spelling: Spelling): Form {
  const fields = [...decl.fields].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
  const rendered = structureFields(fields, shapes.names.root, (type, captured) => canonicalType(type, shapes, captured, spelling))
  return {
    kind: "Shape",
    parts: fields.map((f) => f.name),
    key: rendered.map((f) => `${JSON.stringify(f.name)}:${f.type}`).join(";"),
    types: rendered.map((f) => f.type),
    lines: (name, indent = "") => ({
      type: [
        `structure ${name} where`,
        ...rendered.map((f) => `  ${f.line}`),
        ...(fields.length === 0 ? ["  unit : Unit := ()"] : []),
        ...(fields.every((f) => derivableField(f, shapes.decls)) ? [`  ${DERIVING_CLAUSE}`] : []),
      ].map((line) => `${indent}${line}`),
      helpers: [],
    }),
  }
}

const NO_LOCALS: ReadonlySet<string> = new Set()

/** A tagged union: its key is the tag field, and each tag with the shape of its record. */
function unionForm(decl: UnionDecl, shapes: ProgramShapes, spelling: Spelling): Form {
  const { names } = shapes
  const variants = sortedVariants(decl)
  const typeOf = (type: TsirType): string => canonicalType(type, shapes, NO_LOCALS, spelling)
  const types = variants.map((v) => typeOf({ k: "ref", decl: v.record }))
  return {
    kind: "Union",
    parts: variants.map((v) => String(v.tag)),
    key: JSON.stringify([decl.tagField, ...variants.map((v, i) => [v.tag, types[i]])]),
    types,
    lines: (name, indent = "") => {
      const canonical: UnionDecl = { ...decl, name, variants }
      const place: UnionPlace = { name, ref: `${names.shapes}.${name}`, typeOf, derive: false }
      return { type: unionInductiveLines(names, canonical, indent, place), helpers: unionHelperLines(names, canonical, place) }
    },
  }
}

/** A union told apart by `typeof`: its key is each kind with the canonical type of its member. */
function typeofUnionForm(decl: TypeofUnionDecl, shapes: ProgramShapes, spelling: Spelling): Form {
  const { decls, names } = shapes
  const kindOf = (member: TsirType): number => MEMBER_KINDS.indexOf(memberTagOf(member, decls)!)
  const members = [...decl.members].sort((a, b) => kindOf(a) - kindOf(b))
  const typeOf = (type: TsirType): string => canonicalType(type, shapes, NO_LOCALS, spelling)
  const types = members.map(typeOf)
  const kinds = members.map((m) => MEMBER_KINDS[kindOf(m)]!)
  return {
    kind: "Sum",
    parts: kinds,
    key: JSON.stringify(kinds.map((kind, i) => [kind, types[i]])),
    types,
    lines: (name, indent = "") => {
      const canonical: TypeofUnionDecl = { ...decl, name, members }
      const place: UnionPlace = { name, ref: `${names.shapes}.${name}`, typeOf, derive: derivable({ k: "ref", decl: decl.id }, decls) }
      return { type: typeofUnionInductiveLines(names, canonical, decls, indent, place), helpers: typeofUnionHelperLines(names, canonical, decls, place) }
    },
  }
}

/** Every shape the given modules declare, dependencies first, then by name. A tuple or a function type that is written once is declared
 * by its mention: in another shape, or in one of `texts`, the emitted files. `decls` is the table they were emitted with. */
export function collectShapes(modules: readonly TsirModule[], names: LeanNames, decls: TypeDecls = new Map(modules.flatMap((mod) => mod.types.map((d) => [d.id as string, d] as const))), texts: readonly string[] = []): readonly Shape[] {
  for (const mod of modules) {
    for (const decl of mod.types) if (isShaped(decl)) canonicalShape(decl, decls, names)
  }
  const { byName, types: kept } = programShapes(decls, names)
  const types = new Set([...kept.values()].flatMap((type) => (type?.shape === undefined ? [] : [type.shape.name])))
  const mentioned = new Set(texts.flatMap((text) => mentionedShapes(text, names)))
  const roots = [...byName.keys()].sort().filter((name) => !types.has(name) || mentioned.has(name))
  return mentionedFirst(roots, (name) => byName.get(name)!.deps).map((name) => byName.get(name)!)
}

/** The `<Root>/Shapes.lean` file (`lean/TsLeanCorpus/Shapes.lean`). */
export function renderShapesFile(shapes: readonly Shape[], names: LeanNames): string {
  const lines = [
    "import TsLean",
    "import TsLean.Value",
    "",
    "/-!",
    "# Canonical shapes",
    "",
    "One `structure` per structural record type (T-P2-09-F4) and one `inductive` per",
    "union (T-P6-295). TypeScript compares types by structure, so a record or a union",
    "declared in two modules (or twice in one) is one type: every module's `Record_X`,",
    "`Union_X` and `Sum_X` is an `abbrev` of the declaration here. A name ends in the",
    "first 8 hex digits of the SHA-256 of the structure (the sorted field names, tags",
    "or kinds with their canonical Lean types). Generated by",
    "`scripts/gen-corpus-lean.mjs`; do not edit.",
    "-/",
    "",
    "open TsLean",
    "",
    `namespace ${names.shapes}`,
    "",
  ]
  for (const shape of shapes) {
    if (shape.lines.length > 0) pushAll(lines, [...shape.lines, ""])
  }
  lines.push(`end ${names.shapes}`)
  return `${lines.join("\n")}\n`
}
