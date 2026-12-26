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

function canonicalType(type: TsirType, decls: TypeDecls, names: LeanNames, stack: readonly string[], sink: Map<string, Shape>, captured: ReadonlySet<string>): string {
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
          if (stack.includes(id)) throw new NotCanonical()
          return canonicalType(decl.target, decls, names, [...stack, id], sink, captured)
        case "union":
        case "typeofUnion":
        case "record": {
          if (stack.includes(id)) throw new NotCanonical()
          const shape = canonicalShape(decl, decls, names, [...stack, id], sink)
          if (shape === undefined) throw new NotCanonical()
          return shape.qualified
        }
      }
    },
  })
}

/** Can `deriving Repr, BEq` be applied to a field of this type? An alias is read through the declaration lens
 * (T-VAL-08); `seen` holds the refs and records already entered, so a recursive type (through a record, or through an
 * alias and a container) is not derivable, and neither is an alias-only cycle. */
export function derivable(type: TsirType, decls: TypeDecls, seen: ReadonlySet<string> = new Set()): boolean {
  switch (type.k) {
    case "num": case "bigint": case "str": case "bool": case "undef": case "null": case "void": case "lit":
      return true
    case "array":
      return derivable(type.elem, decls, seen)
    case "opaque":
      // The `unknown` carrier `TsLean.Unknown` derives `Repr` and `BEq` (a holder record's slot, T-P0-79); every other
      // opaque type is an `opaque` constant with neither.
      return isUnknownType(type)
    case "option":
      return derivable(type.some, decls, seen)
    case "tuple":
      return type.elems.every((t) => derivable(t, decls, seen))
    case "ref": {
      if (seen.has(type.decl)) return false // recursive: `deriving` cannot see through it
      const resolved = typeTable(decls).resolve(type)
      const inner = new Set(seen).add(type.decl)
      if (resolved.k === "type") return derivable(resolved.ty, decls, inner)
      if (resolved.k === "unresolved" || resolved.decl.k === "union") return false
      if (resolved.decl.k === "record") return resolved.decl.fields.every((f) => derivable(f.type, decls, inner.add(resolved.decl.id)))
      // A union of primitive members derives them when its members do: the `Date`'s cell does (T-P6-57), a record may not
      // (T-P6-108: a field typed as a function, or a record that holds the union).
      if (resolved.decl.k === "typeofUnion") return resolved.decl.members.every((m) => isDateMember(m) || derivable(m, decls, inner))
      return true
    }
    default:
      return false
  }
}

/** The canonical shape of a declaration, or `undefined` when it must stay a declaration of its module. Shapes found on the
 * way (including this one) are recorded in `sink`, keyed by name. `stack` holds the declarations being canonicalised. */
export function canonicalShape(decl: ShapedDecl, decls: TypeDecls, names: LeanNames, stack: readonly string[] = [decl.id], sink: Map<string, Shape> = new Map()): Shape | undefined {
  try {
    switch (decl.k) {
      case "record":
        return recordShape(decl, decls, names, stack, sink)
      case "union":
        return unionShape(decl, decls, names, stack, sink)
      case "typeofUnion":
        return typeofUnionShape(decl, decls, names, stack, sink)
    }
  } catch (error) {
    if (error instanceof NotCanonical) return undefined
    throw error
  }
}

/** {@link canonicalShape} of a record. */
export const shapeOfRecord: (decl: RecordDecl, decls: TypeDecls, names: LeanNames, stack?: readonly string[], sink?: Map<string, Shape>) => Shape | undefined = canonicalShape

/** The name of a shape: its kind, what a reader knows it by, and the hash of its key, which is what identifies it. */
function shapeName(kind: "Shape" | "Union" | "Sum", parts: readonly string[], key: string): string {
  const hash = createHash("sha256").update(key).digest("hex").slice(0, 8)
  const stem = parts.map((part) => part.replaceAll(/[^a-zA-Z0-9]/g, "")).join("_").slice(0, 40)
  return `${kind}_${stem === "" ? "empty" : stem}_${hash}`
}

/** The shape `name` with the `types` its declaration mentions, recorded in `sink`. */
function declared(name: string, lines: readonly string[], types: readonly string[], names: LeanNames, sink: Map<string, Shape>): Shape {
  const existing = sink.get(name)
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
  sink.set(name, shape)
  return shape
}

function recordShape(decl: RecordDecl, decls: TypeDecls, names: LeanNames, stack: readonly string[], sink: Map<string, Shape>): Shape {
  const fields = [...decl.fields].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
  const rendered = structureFields(fields, names.root, (type, captured) => canonicalType(type, decls, names, stack, sink, captured))
  const name = shapeName("Shape", fields.map((f) => f.name), rendered.map((f) => `${JSON.stringify(f.name)}:${f.type}`).join(";"))
  const lines = [`structure ${name} where`, ...rendered.map((f) => `  ${f.line}`)]
  if (fields.length === 0) lines.push("  unit : Unit := ()")
  if (fields.every((f) => derivable(f.type, decls))) lines.push(`  ${DERIVING_CLAUSE}`)
  return declared(name, lines, rendered.map((f) => f.type), names, sink)
}

const NO_LOCALS: ReadonlySet<string> = new Set()

/** The shape of a tagged union: its key is the tag field, and each tag with the shape of its record. */
function unionShape(decl: UnionDecl, decls: TypeDecls, names: LeanNames, stack: readonly string[], sink: Map<string, Shape>): Shape {
  const variants = sortedVariants(decl)
  const typeOf = (type: TsirType): string => canonicalType(type, decls, names, stack, sink, NO_LOCALS)
  const types = variants.map((v) => typeOf({ k: "ref", decl: v.record }))
  const key = [decl.tagField, ...variants.map((v, i) => [v.tag, types[i]])]
  const name = shapeName("Union", variants.map((v) => String(v.tag)), JSON.stringify(key))
  const canonical: UnionDecl = { ...decl, name, variants }
  const place: UnionPlace = { name, ref: `${names.shapes}.${name}`, typeOf, derive: false }
  return declared(name, [...unionInductiveLines(names, canonical, "", place), ...unionHelperLines(names, canonical, place)], types, names, sink)
}

/** The shape of a union told apart by `typeof`: its key is each kind with the canonical type of its member. */
function typeofUnionShape(decl: TypeofUnionDecl, decls: TypeDecls, names: LeanNames, stack: readonly string[], sink: Map<string, Shape>): Shape {
  const kindOf = (member: TsirType): number => MEMBER_KINDS.indexOf(memberTagOf(member, decls)!)
  const members = [...decl.members].sort((a, b) => kindOf(a) - kindOf(b))
  const typeOf = (type: TsirType): string => canonicalType(type, decls, names, stack, sink, NO_LOCALS)
  const types = members.map(typeOf)
  const kinds = members.map((m) => MEMBER_KINDS[kindOf(m)]!)
  const name = shapeName("Sum", kinds, JSON.stringify(kinds.map((kind, i) => [kind, types[i]])))
  const canonical: TypeofUnionDecl = { ...decl, name, members }
  const place: UnionPlace = { name, ref: `${names.shapes}.${name}`, typeOf, derive: derivable({ k: "ref", decl: decl.id }, decls) }
  return declared(name, [...typeofUnionInductiveLines(names, canonical, decls, "", place), ...typeofUnionHelperLines(names, canonical, decls, place)], types, names, sink)
}

/** Every shape the given modules declare, dependencies first, then by name. */
export function collectShapes(modules: readonly TsirModule[], names: LeanNames): readonly Shape[] {
  const sink = new Map<string, Shape>()
  const decls: TypeDecls = new Map(modules.flatMap((mod) => mod.types.map((d) => [d.id as string, d] as const)))
  for (const mod of modules) {
    for (const decl of mod.types) if (decl.k === "record" || decl.k === "union" || decl.k === "typeofUnion") canonicalShape(decl, decls, names, [decl.id], sink)
  }
  const ordered: Shape[] = []
  const done = new Set<string>()
  const visit = (name: string): void => {
    if (done.has(name)) return
    done.add(name)
    const shape = sink.get(name)!
    for (const dep of shape.deps) visit(dep)
    ordered.push(shape)
  }
  for (const name of [...sink.keys()].sort()) visit(name)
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
