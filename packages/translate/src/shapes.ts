import { isDateMember, isUnknownType, MEMBER_KINDS, pushAll, typeTable } from "@ts-lean/tsir"
import { createHash } from "node:crypto"
import type { TsirField, TsirModule, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { projName } from "./names.ts"
import { globalName, leanType } from "./types.ts"
import { DERIVING_CLAUSE } from "./lean-names.ts"
import type { LeanNames } from "./lean-names.ts"
import type { TypeDecls, UnionPlace } from "./types.ts"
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
 * A declaration that reaches itself, or a declaration that does not exist, has
 * no canonical form: it stays a `structure` or an `inductive` of its module,
 * and that is the only case where identity is per declaration. Neither is
 * derivable, so no declaration of a module has a `deriving` clause.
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
type ShapedDecl = RecordDecl | UnionDecl | TypeofUnionDecl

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
 * mentions, so what a declaration is does not depend on the path that reached it. That includes having no shape: a
 * declaration that reaches one being shaped (`open`) is on a cycle, from wherever it is asked for. Without the table a
 * declaration mentioned twice is walked twice, and a chain of such declarations in a time exponential in its length. */
interface ProgramShapes {
  readonly decls: TypeDecls
  readonly names: LeanNames
  readonly byId: Map<string, Shape | undefined>
  readonly byName: Map<string, Shape>
  /** The declarations and the aliases that are being shaped. */
  readonly open: Set<string>
}

const programs = new WeakMap<TypeDecls, WeakMap<LeanNames, ProgramShapes>>()

/** The table of the shapes of `decls` under `names`. */
export function programShapes(decls: TypeDecls, names: LeanNames): ProgramShapes {
  let byNames = programs.get(decls)
  if (byNames === undefined) programs.set(decls, (byNames = new WeakMap()))
  let shapes = byNames.get(names)
  if (shapes === undefined) byNames.set(names, (shapes = { decls, names, byId: new Map(), byName: new Map(), open: new Set() }))
  return shapes
}

/** `find()` with the declaration `id` open; it has no canonical form when it is open already. */
function opened<T>(id: string, shapes: ProgramShapes, find: () => T): T {
  if (shapes.open.has(id)) throw new NotCanonical()
  shapes.open.add(id)
  try {
    return find()
  } finally {
    shapes.open.delete(id)
  }
}

function canonicalType(type: TsirType, shapes: ProgramShapes, captured: ReadonlySet<string>): string {
  const { decls, names } = shapes
  return leanType(type, {
    decls,
    names,
    captured,
    err: "TsLean.TslValue",
    refLean: (id) => {
      const decl = decls.get(id)
      if (decl === undefined) throw new NotCanonical()
      switch (decl.k) {
        case "enum":
          return globalName("TsLean.JsString", captured)
        case "alias":
          return opened(id, shapes, () => canonicalType(decl.target, shapes, captured))
        case "union":
        case "typeofUnion":
        case "record": {
          const shape = shapeIn(decl, shapes)
          if (shape === undefined) throw new NotCanonical()
          return shape.qualified
        }
      }
    },
  })
}

/** Whether each declaration of a program derives `Repr` and `BEq` ({@link derivable}). */
const derivables = new WeakMap<TypeDecls, Map<string, boolean>>()

/** Can `deriving Repr, BEq` be applied to a field of this type? An alias is read through the declaration lens
 * (T-VAL-08). A declaration is answered once, and with `false` while it is being read: a recursive type (through a record,
 * or through an alias and a container) is not derivable from anywhere on its cycle, and neither is an alias-only cycle. */
export function derivable(type: TsirType, decls: TypeDecls): boolean {
  switch (type.k) {
    case "num": case "bigint": case "str": case "bool": case "undef": case "null": case "void": case "lit":
      return true
    case "array":
      return derivable(type.elem, decls)
    case "opaque":
      // The `unknown` carrier `TsLean.Unknown` derives `Repr` and `BEq` (a holder record's slot, T-P0-79); every other
      // opaque type is an `opaque` constant with neither.
      return isUnknownType(type)
    case "option":
      return derivable(type.some, decls)
    case "tuple":
      return type.elems.every((t) => derivable(t, decls))
    case "ref": {
      let known = derivables.get(decls)
      if (known === undefined) derivables.set(decls, (known = new Map()))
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

function derivableDecl(type: Extract<TsirType, { k: "ref" }>, decls: TypeDecls): boolean {
  const resolved = typeTable(decls).resolve(type)
  if (resolved.k === "type") return derivable(resolved.ty, decls)
  if (resolved.k === "unresolved" || resolved.decl.k === "union") return false
  // The declaration an alias stands for is the declaration's own answer.
  if (resolved.decl.id !== type.decl) return derivable({ k: "ref", decl: resolved.decl.id }, decls)
  if (resolved.decl.k === "record") return resolved.decl.fields.every((f) => derivable(f.type, decls))
  // A union of primitive members derives them when its members do: the `Date`'s cell does (T-P6-57), a record may not
  // (T-P6-108: a field typed as a function, or a record that holds the union).
  if (resolved.decl.k === "typeofUnion") return resolved.decl.members.every((m) => isDateMember(m) || derivable(m, decls))
  return true
}

/** The canonical shape of a declaration of `decls`, or `undefined` when it must stay a declaration of its module. */
export const canonicalShape = (decl: ShapedDecl, decls: TypeDecls, names: LeanNames): Shape | undefined => shapeIn(decl, programShapes(decls, names))

function shapeIn(decl: ShapedDecl, shapes: ProgramShapes): Shape | undefined {
  if (shapes.byId.has(decl.id)) return shapes.byId.get(decl.id)
  let shape: Shape | undefined
  try {
    shape = opened(decl.id, shapes, () => {
      switch (decl.k) {
        case "record":
          return recordShape(decl, shapes)
        case "union":
          return unionShape(decl, shapes)
        case "typeofUnion":
          return typeofUnionShape(decl, shapes)
      }
    })
  } catch (error) {
    if (!(error instanceof NotCanonical)) throw error
  }
  // An open declaration is no answer: the one that opened it gives it.
  if (!shapes.open.has(decl.id)) shapes.byId.set(decl.id, shape)
  return shape
}

/** {@link canonicalShape} of a record. */
export const shapeOfRecord: (decl: RecordDecl, decls: TypeDecls, names: LeanNames) => Shape | undefined = canonicalShape

/** The name of a shape: its kind, what a reader knows it by, and the hash of its key, which is what identifies it. */
function shapeName(kind: "Shape" | "Union" | "Sum", parts: readonly string[], key: string): string {
  const hash = createHash("sha256").update(key).digest("hex").slice(0, 8)
  const stem = parts.map((part) => part.replaceAll(/[^a-zA-Z0-9]/g, "")).join("_").slice(0, 40)
  return `${kind}_${stem === "" ? "empty" : stem}_${hash}`
}

/** The shape `name` with the `types` its declaration mentions, one for the program. */
function declared(name: string, lines: readonly string[], types: readonly string[], { names, byName }: ProgramShapes): Shape {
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
  const reference = new RegExp(`${names.shapes.replaceAll(".", "\\.")}\\.((?:Shape|Union|Sum)_[A-Za-z0-9_]+)`, "g")
  const deps = types.flatMap((type) => [...type.matchAll(reference)].map((m) => m[1]!))
  const shape: Shape = { name, qualified: `${names.shapes}.${name}`, lines, deps: [...new Set(deps)].sort() }
  byName.set(name, shape)
  return shape
}

function recordShape(decl: RecordDecl, shapes: ProgramShapes): Shape {
  const fields = [...decl.fields].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
  const rendered = structureFields(fields, shapes.names.root, (type, captured) => canonicalType(type, shapes, captured))
  const name = shapeName("Shape", fields.map((f) => f.name), rendered.map((f) => `${JSON.stringify(f.name)}:${f.type}`).join(";"))
  const lines = [`structure ${name} where`, ...rendered.map((f) => `  ${f.line}`)]
  if (fields.length === 0) lines.push("  unit : Unit := ()")
  if (fields.every((f) => derivable(f.type, shapes.decls))) lines.push(`  ${DERIVING_CLAUSE}`)
  return declared(name, lines, rendered.map((f) => f.type), shapes)
}

const NO_LOCALS: ReadonlySet<string> = new Set()

/** The shape of a tagged union: its key is the tag field, and each tag with the shape of its record. */
function unionShape(decl: UnionDecl, shapes: ProgramShapes): Shape {
  const { names } = shapes
  const variants = sortedVariants(decl)
  const typeOf = (type: TsirType): string => canonicalType(type, shapes, NO_LOCALS)
  const types = variants.map((v) => typeOf({ k: "ref", decl: v.record }))
  const key = [decl.tagField, ...variants.map((v, i) => [v.tag, types[i]])]
  const name = shapeName("Union", variants.map((v) => String(v.tag)), JSON.stringify(key))
  const canonical: UnionDecl = { ...decl, name, variants }
  const place: UnionPlace = { name, ref: `${names.shapes}.${name}`, typeOf, derive: false }
  return declared(name, [...unionInductiveLines(names, canonical, "", place), ...unionHelperLines(names, canonical, place)], types, shapes)
}

/** The shape of a union told apart by `typeof`: its key is each kind with the canonical type of its member. */
function typeofUnionShape(decl: TypeofUnionDecl, shapes: ProgramShapes): Shape {
  const { decls, names } = shapes
  const kindOf = (member: TsirType): number => MEMBER_KINDS.indexOf(memberTagOf(member, decls)!)
  const members = [...decl.members].sort((a, b) => kindOf(a) - kindOf(b))
  const typeOf = (type: TsirType): string => canonicalType(type, shapes, NO_LOCALS)
  const types = members.map(typeOf)
  const kinds = members.map((m) => MEMBER_KINDS[kindOf(m)]!)
  const name = shapeName("Sum", kinds, JSON.stringify(kinds.map((kind, i) => [kind, types[i]])))
  const canonical: TypeofUnionDecl = { ...decl, name, members }
  const place: UnionPlace = { name, ref: `${names.shapes}.${name}`, typeOf, derive: derivable({ k: "ref", decl: decl.id }, decls) }
  return declared(name, [...typeofUnionInductiveLines(names, canonical, decls, "", place), ...typeofUnionHelperLines(names, canonical, decls, place)], types, shapes)
}

/** Every shape the given modules declare, dependencies first, then by name. */
export function collectShapes(modules: readonly TsirModule[], names: LeanNames): readonly Shape[] {
  const decls: TypeDecls = new Map(modules.flatMap((mod) => mod.types.map((d) => [d.id as string, d] as const)))
  for (const mod of modules) {
    for (const decl of mod.types) if (decl.k === "record" || decl.k === "union" || decl.k === "typeofUnion") canonicalShape(decl, decls, names)
  }
  const { byName } = programShapes(decls, names)
  const ordered: Shape[] = []
  const done = new Set<string>()
  const visit = (name: string): void => {
    if (done.has(name)) return
    done.add(name)
    const shape = byName.get(name)!
    for (const dep of shape.deps) visit(dep)
    ordered.push(shape)
  }
  for (const name of [...byName.keys()].sort()) visit(name)
  return ordered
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
    pushAll(lines, shape.lines)
    lines.push("")
  }
  lines.push(`end ${names.shapes}`)
  return `${lines.join("\n")}\n`
}
