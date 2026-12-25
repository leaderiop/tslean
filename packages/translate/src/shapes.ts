import { isDateMember, isUnknownType, pushAll, typeTable } from "@ts-lean/tsir"
import { createHash } from "node:crypto"
import type { TsirField, TsirModule, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { mangleIdent } from "./names.ts"
import { globalName, leanType } from "./types.ts"
import { DERIVING_CLAUSE } from "./lean-names.ts"
import type { LeanNames } from "./lean-names.ts"
import type { TypeDecls } from "./types.ts"

/* ------------------------------------------------------------------ *
 * Structural record identity (T-P2-09-F4).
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
 * shape, an enum by `JsString`, an alias by its target, a union is
 * nominal. A record that cannot be
 * canonicalised (a recursive shape, a union, or a reference outside the module) stays
 * a nominal per-module `structure`, exactly as before; that is the only case
 * where identity is per declaration.
 * ------------------------------------------------------------------ */

export interface RecordShape {
  /** `Shape_<fields>_<8-hex sha256 of the key>` (unqualified). */
  readonly name: string
  readonly qualified: string
  /** The `structure` declaration lines (unqualified name; inside the namespace). */
  readonly lines: readonly string[]
  /** Names (unqualified) of the shapes this one's fields mention. */
  readonly deps: readonly string[]
}

type RecordDecl = Extract<TsirTypeDecl, { k: "record" }>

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
 * local where the type stands and writes around them (`TypeContext.captured`): a library name from `_root_`. Neither the
 * reference to a recursive type nor `_root_` itself has such a spelling, so a field named like the root namespace, and
 * after it one named `_root_`, is declared after the others: it captures nothing there. The order of its fields is no
 * part of a TS type, and nothing the translation emits reads a structure by position. */
export function structureFields(fields: readonly TsirField[], root: string, typeOf: (type: TsirType, captured: ReadonlySet<string>) => string): readonly StructureField[] {
  const rank = (field: TsirField): number => [root, "_root_"].indexOf(field.name) + 1
  const captured = new Set<string>()
  return [...fields].sort((a, b) => rank(a) - rank(b)).map((field) => {
    const base = typeOf(field.type, captured)
    const type = field.optional && field.type.k !== "option" ? `(${globalName("Option", captured)} ${base})` : base
    captured.add(field.name)
    return { name: field.name, type, line: `${mangleIdent(field.name)} : ${type}` }
  })
}

class NotCanonical extends Error {}

function canonicalType(type: TsirType, decls: TypeDecls, names: LeanNames, stack: readonly string[], sink: Map<string, RecordShape>, captured: ReadonlySet<string>): string {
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
        case "union":
        case "typeofUnion":
          // A union is a nominal inductive (`unions.ts`, `typeof-unions.ts`): a record that
          // mentions one stays a per-module structure, like a recursive one.
          throw new NotCanonical()
        case "alias":
          if (stack.includes(id)) throw new NotCanonical()
          return canonicalType(decl.target, decls, names, [...stack, id], sink, captured)
        case "record": {
          if (stack.includes(id)) throw new NotCanonical()
          const shape = shapeOfRecord(decl, decls, names, [...stack, id], sink)
          if (shape === undefined) throw new NotCanonical()
          return globalName(shape.qualified, captured)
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

/** The canonical shape of a record declaration, or `undefined` when it must
 * stay a nominal per-module structure. Shapes found on the way (including
 * this one) are recorded in `sink`, keyed by name. */
export function shapeOfRecord(
  decl: RecordDecl,
  decls: TypeDecls,
  names: LeanNames,
  stack: readonly string[] = [decl.id],
  sink: Map<string, RecordShape> = new Map(),
): RecordShape | undefined {
  try {
    const fields = [...decl.fields].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
    const rendered = structureFields(fields, names.root, (type, captured) => canonicalType(type, decls, names, stack, sink, captured))
    const key = rendered.map((f) => `${JSON.stringify(f.name)}:${f.type}`).join(";")
    const hash = createHash("sha256").update(key).digest("hex").slice(0, 8)
    const stem = fields.map((f) => f.name.replaceAll(/[^a-zA-Z0-9]/g, "")).join("_").slice(0, 40)
    const name = stem === "" ? `Shape_empty_${hash}` : `Shape_${stem}_${hash}`
    const lines = [`structure ${name} where`, ...rendered.map((f) => `  ${f.line}`)]
    if (fields.length === 0) lines.push("  unit : Unit := ()")
    if (fields.every((f) => derivable(f.type, decls))) lines.push(`  ${DERIVING_CLAUSE}`)
    const existing = sink.get(name)
    if (existing !== undefined) {
      // Same name must mean the same structure: an 8-hex-digit collision (or
      // a `derivable` that disagrees with the key) would silently conflate two
      // record types, so it is an internal error, never a merge.
      if (existing.lines.join("\n") !== lines.join("\n")) {
        throw new Error(`ts-lean internal error: record shape name ${name} denotes two different structures`)
      }
      return existing
    }
    // Read from the types alone: the name of a field may be any text, the name of a shape too.
    const reference = new RegExp(`${names.shapes.replaceAll(".", "\\.")}\\.(Shape_[A-Za-z0-9_]+)`, "g")
    const deps = rendered.flatMap((f) => [...f.type.matchAll(reference)].map((m) => m[1]!))
    const shape: RecordShape = { name, qualified: `${names.shapes}.${name}`, lines, deps: [...new Set(deps)].sort() }
    sink.set(name, shape)
    return shape
  } catch (error) {
    if (error instanceof NotCanonical) return undefined
    throw error
  }
}

/** Every shape the given modules declare, dependencies first, then by name. */
export function collectShapes(modules: readonly TsirModule[], names: LeanNames): readonly RecordShape[] {
  const sink = new Map<string, RecordShape>()
  for (const mod of modules) {
    const decls: TypeDecls = new Map(mod.types.map((d) => [d.id as string, d]))
    for (const decl of mod.types) if (decl.k === "record") shapeOfRecord(decl, decls, names, [decl.id], sink)
  }
  const ordered: RecordShape[] = []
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
export function renderShapesFile(shapes: readonly RecordShape[], names: LeanNames): string {
  const lines = [
    "import TsLean",
    "import TsLean.Value",
    "",
    "/-!",
    "# Canonical record shapes",
    "",
    "One `structure` per structural record type (T-P2-09-F4). TypeScript compares",
    "records by shape, so a record declared in two modules (or twice in one) is one",
    "type: every module's `Record_X` is an `abbrev` of the shape declared here.",
    "The name ends in the first 8 hex digits of the SHA-256 of the shape (sorted",
    "field names with their canonical Lean types). Generated by",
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
