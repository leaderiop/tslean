import type { TsirConst, TsirFunction, TsirModule, TsirTypeDecl } from "@ts-lean/tsir"
import { endingAt } from "./defects.ts"
import { RESULT_LOCAL, idModule, idName } from "@ts-lean/tsir"
import { mangleIdent } from "./names.ts"
import { mentionedIds } from "./program.ts"
import type { ProgramIndex } from "./program.ts"
import { exprWithEmissionNames, withEmissionNames } from "./scoped-names.ts"

/** LeanNames: the ONE owner of every Lean spelling the translator produces
 * (T-NAME-01, D-05 Decision 4).
 *
 *  - the Lean module and file identity of a TS module ({@link leanModuleAndFile});
 *  - the layout check of those names (`TSL-E510`, {@link LeanNames.layoutProblems});
 *  - the module, External, Shapes and Oracle namespaces;
 *  - the declaration-site name and the fully qualified reference of a value or
 *    a type ({@link LeanNames.site}, {@link LeanNames.ref});
 *  - a declaration's scoped locals and its reserving fresh supply, in the one
 *    order that keeps them sound ({@link LeanNames.forDeclaration}).
 *
 * The root namespace is a field of the {@link LeanNames} a translation owns:
 * no module-level mutable state exists here, so two translations under two
 * roots cannot see one another and an asynchronous caller cannot leak a root
 * (C05.2). The id grammar is `@ts-lean/tsir`'s (`idModule`, `idName`).
 *
 * The names the translator INVENTS are kept apart from the names of the source
 * (T-P2-40).
 *
 * The emitter binds names of its own in the emitted `do` blocks: the ANF
 * temporaries of `bindMonadic` (`add_3`, `mapM_7`, `x_some_4`, `g_2_8`), the
 * loop names (`loop_12` and the names derived from it, `loop_12_s0`,
 * `loop_12_st`, `loop_12_ctl`, `loop_12_rest`, `loop_12_xs`), a `try` outcome
 * (`try_5`), a dispatch binder (`ret_6`), the payloads of an optional-number
 * comparison (`eqx_1`, `eqy_2`) and a spread's term-level `let` (`spread_3`).
 * Every one of them is a `fresh` result `g`, or `g` followed by `_` and a
 * suffix. A source local spelled the same way was captured: `const add_1 =
 * 100; const b = a + 1; return add_1 + b` emitted `let add_1 ← add a 1` and
 * returned 4 (Node: 102), silently.
 *
 * The supply of a declaration is total by construction. {@link reservingFresh}
 * refuses (skips) a candidate `g` when
 *
 *  1. `g` is a name of the declaration's source — any Lean name that an id
 *     anywhere in the declaration spells (its locals, parameters, lambda
 *     parameters, catch and loop bindings, callees, constants read), a
 *     function, constant or type declaration of the module — or a name of the
 *     emitter's own vocabulary ({@link LeanNames.isVocabulary}); or
 *  2. some such name is `g_…` (starts with `g` followed by `_`), so no name
 *     derived from `g` by appending `_<suffix>` can be one either.
 *
 * So no invented name, nor any name derived from one, equals a name the
 * source can mention, whatever that name is; and two invented names differ
 * (the counter gives each candidate its own trailing `_<digits>`, and a derived
 * suffix is never all digits). The counter is only skipped on a collision, so
 * a declaration without one emits exactly what it emitted before.
 *
 * The other direction — a source local spelled like a name the emitted Lean
 * uses UNQUALIFIED (`none`, `some`, `pure`, `throwJs`, the error-type binder
 * `ε`, the type and namespace heads) — is `scoped-names.ts`'s: such a local is
 * named apart (`«none#0»`), because `const none = …; return undefined` would
 * otherwise return the local (`return none`). */

// ---------------------------------------------------------------------------
// The root namespace and the module layout (pure functions of `(path, root)`)
// ---------------------------------------------------------------------------

/** The root namespace of the generated Lean when none is chosen: the
 * repository corpus (`lean/TsLeanCorpus/**`). */
export const DEFAULT_LEAN_ROOT = "TsLeanCorpus"

/** Root names a generated tree must not take: the TsLean library every
 * generated file imports and opens, the Lean toolchain's own roots, the
 * keywords that are capitalised, and the names the emitted Lean uses
 * unqualified (`Option`, `List`, …: a namespace of that name would change
 * what they resolve to inside the generated modules). */
const RESERVED_LEAN_ROOTS: ReadonlySet<string> = new Set([
  "TsLean", "Init", "Std", "Lean", "Lake", "Type", "Prop", "Sort",
  "Option", "List", "Bool", "Unit", "Int", "Nat", "String", "Array", "IO", "Except", "ExceptT", "Id",
])

/** Why `root` cannot be the root namespace of a generated tree, or `null`.
 * It is one Lean identifier component (the root module `<Root>.lean` and the
 * directory `<Root>/` hold the tree), capitalised like every module name the
 * translator derives. */
export function leanRootProblem(root: string): string | null {
  if (!/^[A-Z][A-Za-z0-9_]*$/.test(root)) return `the root namespace must be one capitalised Lean identifier ([A-Z][A-Za-z0-9_]*), got ${JSON.stringify(root)}`
  if (RESERVED_LEAN_ROOTS.has(root)) return `the root namespace ${root} is reserved (the TsLean library, a Lean toolchain root, a keyword, or a name the generated Lean uses unqualified)`
  if (RESERVED_FILE_NAME.test(root)) return `the root namespace ${root} is a reserved file name on some operating systems, and Lean refuses it`
  return null
}

/** The parts of a module name that Lean refuses, in any case: the device names of Windows ("module name … is not portable",
 * `checkComponentPortability` of Lean 4.34). Its other names end in a superscript digit, which no part of ours has. */
const RESERVED_FILE_NAME = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])$/i

/** The keywords of Lean that a capitalised part can spell. */
const LEAN_KEYWORD = /^(?:Type|Prop|Sort)$/

/** Whether the generated layout has a module of its own at this part of a name: `<Root>.External`, `<Root>.Shapes`, the folder `<Root>.Oracle`, and
 * `<Root>.<M>.Oracle`. Without regard to case, as files are compared. */
const isOfTheLayout = (part: string, at: number, parts: number): boolean =>
  (/^oracle$/i.test(part) && (at === 0 || at === parts - 1)) || (/^(?:external|shapes)$/i.test(part) && parts === 1)

function pascalCase(s: string): string {
  return s
    .split(/[-_.]/)
    .map((w) => (w === "" ? "" : w.charAt(0).toUpperCase() + w.slice(1)))
    .join("")
}

/** A module's repository-relative path as its PascalCase Lean module suffix.
 * `apps/ledger-service.ts` → `Apps.LedgerService`. A part that Lean does not take as a file name, a keyword of Lean and a part that
 * the generated layout has for itself get a `_`, which no other part has: `apps/nul.ts` → `Apps.Nul_` (T-P6-731), `shapes.ts` → `Shapes_` (T-P6-325).
 * Two files that come to one name are refused (`layoutProblems`). */
export function moduleNamespace(modulePath: string): string {
  return modulePath
    .replace(/\.ts$/, "")
    .split("/")
    .map((seg) => pascalCase(seg))
    .map((seg, at, all) => (RESERVED_FILE_NAME.test(seg) || LEAN_KEYWORD.test(seg) || isOfTheLayout(seg, at, all.length) ? `${seg}_` : seg))
    .join(".")
}

/** The Lean namespace prefix for a module: `<Root>.<PascalPath>`. */
export function namespacePrefix(modulePath: string, root: string): string {
  return `${root}.${moduleNamespace(modulePath)}`
}

/** Two modules with the same basename produce distinct namespaces because the
 * full path is encoded (e.g. `apps/a/util.ts` and `lib/b/util.ts` have
 * different PascalPaths). This helper exposes the collision check for tests. */
export function checkModuleCollision(a: string, b: string): void {
  if (a !== b && moduleNamespace(a) === moduleNamespace(b)) {
    throw new Error(`module namespace collision: "${a}" and "${b}"`)
  }
}

/** The Lean module and file of a TS module under `root`: `<Root>.<M>` and
 * `<Root>/<M>.lean` (`apps/ledger-service.ts` → `TsLeanCorpus.Apps.LedgerService`,
 * `TsLeanCorpus/Apps/LedgerService.lean`). Pure: no index is needed.
 *
 * Internal to the translator: a consumer reads `Translation.modules`. */
export function leanModuleAndFile(path: string, root: string): { readonly lean: string; readonly file: string } {
  const suffix = moduleNamespace(path)
  return { lean: `${root}.${suffix}`, file: `${root}/${suffix.split(".").join("/")}.lean` }
}

// ---------------------------------------------------------------------------
// The vocabulary the emitted Lean uses unqualified
// ---------------------------------------------------------------------------

/** The classes a structure or an inductive of the emission derives. The ONE list: the clause ({@link DERIVING_CLAUSE})
 * and the vocabulary are made from it. */
const DERIVED_CLASSES = ["Repr", "BEq"] as const

/** The `deriving` clause of a type declaration of `Shapes.lean` (`typeof-unions.ts`, `shapes.ts`). A declaration of a module
 * has none: it reaches itself or an unknown type (`shapes.ts`), and no class is derived for it. So Lean declares no instance
 * (`instReprRecord_X`) in the namespace of a module, where a function could have its name (`derived-instance-names.test.ts`
 * reads that from Lean's environment, T-P6-245). */
export const DERIVING_CLAUSE = `deriving ${DERIVED_CLASSES.join(", ")}`

/** The identifiers the emitted Lean uses unqualified, or as the head of a
 * qualified name (`TsLean.JsNum.add`): a local of that spelling would capture
 * them. `name-capture.test.ts` checks that every free identifier of the
 * emitted corpus and fixtures is a source name, an invented name, a closed
 * binder or one of these. `true`/`false` are JavaScript reserved words (no
 * local spells them), and a Lean keyword is guillemet-escaped by
 * `mangleIdent`, which makes it an ordinary identifier.
 *
 * The root namespace is part of the vocabulary too, but it is the root of the
 * translation ({@link LeanNames.root}); `TsLeanCorpus` here is the default
 * one, and it is vocabulary under another root only as a name the corpus
 * text may hold. */
export const EMITTER_VOCABULARY: ReadonlySet<string> = new Set([
  // Lean core terms and types the emission writes unqualified (`pure v`,
  // `some v`, `none`, `(Option T)`, `(List T)`, `Bool`, `Unit`, `(n : Int)`,
  // `Option.map`, `List.map`).
  "pure", "some", "none", "Option", "List", "Bool", "Unit", "Int",
  // The result type of a record's or a union's decoder (`codec.ts`): a module
  // `a.ts` that declares `Except` encloses the codecs of `a/inner.ts` (T-P6-211).
  "Except",
  // The classes of a `deriving` clause: in `a/inner.ts`, Lean asks for a handler of the function `Repr` that `a.ts`
  // declares, and there is none (T-P6-211).
  ...DERIVED_CLASSES,
  // The library and corpus namespaces (`TsLean.JsNum.add`; every reference
  // to a module declaration, `TsLeanCorpus.Apps.M.f`, T-P2-55) and the
  // library's `throwJs`.
  "TsLean", "TsLeanCorpus", "throwJs",
  // The head of the Lean core names written with their namespace
  // (`_root_.Option.map`, `_root_.List.map`, `_root_.Int.repr`; T-P2-55
  // review): a local `_root_` would make them projections of itself.
  "_root_",
  // The error type of a generic `def` (`{ε : Type}`), named in lambda and
  // loop types and in `TsLean.Loop.run (ε := ε)`.
  "ε",
])

/** The declaration names of a module: `Record_`, `Enum_`, `Alias_`,
 * `Union_` and `Sum_` (and the shape abbreviations, `Shape_`) are type names, and the
 * union helpers live under them (`Union_X.tsTag`, `Sum_X.tsTypeof`). */
const TYPE_NAME = /^(?:Record|Enum|Alias|Union|Sum|Shape)_/

/** {@link EMITTER_VOCABULARY} for a translation under `root`: the default
 * root's own spelling is vocabulary only under the default root, and `root` is
 * vocabulary under every root (a cross-module callee is `<Root>.M.f`, so a
 * local spelled like the root would capture it; T-P2-43). */
function inVocabulary(name: string, root: string): boolean {
  return name === root || (name !== DEFAULT_LEAN_ROOT && EMITTER_VOCABULARY.has(name))
}

/** Is `name` (a source spelling) one the emitted Lean uses unqualified,
 * under `root`? */
export function isEmitterVocabulary(name: string, root: string): boolean {
  return inVocabulary(name, root) || TYPE_NAME.test(name)
}

// ---------------------------------------------------------------------------
// Spellings of a source name
// ---------------------------------------------------------------------------

/** The Lean name of a module function or constant. A declaration spelled
 * like the emitter's vocabulary (`export const none = …`, `function some`)
 * would shadow it in its module's namespace — Lean prefers the namespace's
 * `none` to the root one, so `return undefined`, emitted `return none`,
 * returned the constant (measured, T-P2-40) — so it is named with a trailing
 * `'`, which no JavaScript identifier contains and no invented name carries. */
export function declLeanName(name: string, root: string): string {
  return isEmitterVocabulary(name, root) ? mangleIdent(`${name}'`) : mangleIdent(name)
}

/** The name of a type declaration: `Record_<Name>`, `Enum_<Name>`,
 * `Alias_<Name>`, `Union_<Name>` or `Sum_<Name>` (a `typeofUnion`), keyed on the declaration kind. `<Name>`
 * keeps `[A-Za-z0-9_]` and spells every other UTF-16 unit `ᵤXXXX` (its hex;
 * `ᵤ` is a Lean identifier character, so the name stays plain and composes,
 * `enc_<name>`, `<name>.mk`). The spelling is injective (`ᵤ` itself is
 * escaped): synthesized names differing only in a lone surrogate, U+FFFD or
 * punctuation (`Shape\uD801`, `Shape\uDC01`, `Shape�`; `a-b`, `a_b`)
 * are distinct Lean names, where `_` for each merged them (T-P2-48). */
export function declName(id: string, kind: TsirTypeDecl["k"] = "record"): string {
  const fragment = idName(id).replaceAll(/[^a-zA-Z0-9_]/g, (c) => `ᵤ${c.charCodeAt(0).toString(16).toUpperCase().padStart(4, "0")}`)
  const prefix = { record: "Record", enum: "Enum", alias: "Alias", union: "Union", typeofUnion: "Sum" }[kind]
  return `${prefix}_${fragment}`
}

/** The local-variable name of a TSIR local/decl id (`l:x`, `v:m.ts#f`). A
 * local's name is its id without `l:`: `l:x#2` is `x#2` (emitted `«x#2»`),
 * the name `scoped-names.ts` kept for a binding that a visible binding of `x`
 * would otherwise shadow (T-P0-58). It is NOT {@link idName}, which is the
 * source name (`x`). */
function localName(id: string): string {
  const text = String(id)
  return text.startsWith("l:") ? text.slice(2) : idName(text)
}

/** The name a TSIR reference SPELLS in its module: a module declaration
 * (`v:`) by {@link declLeanName}, a local by its (already scoped) name. */
function refLeanName(id: string, root: string): string {
  return id.startsWith("v:") ? declLeanName(localName(id), root) : mangleIdent(localName(id))
}

/** The stem of an invented name made from `base`, which may be any text of the source: a local, a function, a field, a
 * tag. Every character outside `[A-Za-z0-9_]` is written `_`, and a stem that would start with a digit, where Lean reads
 * a number, starts with `_` (a field `0`, a tag `404`, T-P6-247). Two texts may share a stem: the counter of the supply
 * keeps the names apart. */
function inventedStem(base: string): string {
  return base.replaceAll(/[^a-zA-Z0-9_]/g, "_").replace(/^(?=[0-9])/, "_")
}

// ---------------------------------------------------------------------------
// The reserving fresh supply
// ---------------------------------------------------------------------------

/** Every Lean name an id under `value` spells: the `l:` and `v:` ids anywhere
 * in a TSIR declaration (`program.ts` `mentionedIds`, the one walk), a
 * superset of the names its body can mention; an over-approximation only
 * skips a counter value. */
export function sourceLeanNames(value: unknown, root: string, out: Set<string> = new Set()): Set<string> {
  for (const id of mentionedIds(value)) {
    if (id.startsWith("l:") || id.startsWith("v:")) {
      out.add(localName(id))
      out.add(refLeanName(id, root))
    }
  }
  return out
}

/** The names no declaration of `module` may invent: the module's function,
 * constant and type declaration names. Computed once per module by
 * {@link LeanNames.forDeclaration} (T-OUT-22: per declaration it made the
 * module's translation quadratic in its declarations). */
export function moduleDeclarationNames(module: TsirModule | undefined, root: string): ReadonlySet<string> {
  const out = new Set<string>()
  for (const fn of module?.functions ?? []) out.add(declLeanName(fn.name, root))
  for (const c of module?.constants ?? []) out.add(declLeanName(c.name, root))
  for (const t of module?.types ?? []) out.add(declName(t.id, t.k))
  return out
}

/** The names a declaration of `module` must not invent: its own source names
 * and the module's function, constant and type declaration names. */
export function declarationNames(declaration: unknown, module: TsirModule | undefined, root: string): ReadonlySet<string> {
  const out = sourceLeanNames(declaration, root)
  for (const name of moduleDeclarationNames(module, root)) out.add(name)
  return out
}

/** A set of reserved names with the set of their `_` prefixes (`a_b_c` holds
 * `a` and `a_b`): what {@link reservingFresh} refuses. Build a module's once
 * and layer each declaration's own on it ({@link reservedLayer}). */
export interface Reserved {
  has(name: string): boolean
  hasPrefix(name: string): boolean
}

/** The {@link Reserved} of `names`, over `parent` (the module's, when the
 * names are a declaration's own). */
export function reservedLayer(names: ReadonlySet<string>, parent?: Reserved): Reserved {
  const prefixes = new Set<string>()
  for (const name of names) {
    for (let i = name.indexOf("_"); i > 0; i = name.indexOf("_", i + 1)) prefixes.add(name.slice(0, i))
  }
  return {
    has: (name) => names.has(name) || (parent?.has(name) ?? false),
    hasPrefix: (name) => prefixes.has(name) || (parent?.hasPrefix(name) ?? false),
  }
}

/** A `fresh` that never returns a name {@link declarationNames} (or the
 * vocabulary) holds, nor one a held name extends with `_…` (see the module
 * comment). `generated`, when given, records each name handed out. */
export function reservingFresh(fresh: (base: string) => string, reserved: ReadonlySet<string> | Reserved, root: string, generated?: Set<string>): (base: string) => string {
  const held: Reserved = reserved instanceof Set ? reservedLayer(reserved) : (reserved as Reserved)
  // The vocabulary SET only: the type-name pattern would hold for every
  // candidate of a base like `Record_X` (a function of that name), and the
  // module's own type names are in `reserved` already.
  const collides = (name: string): boolean => held.has(name) || held.hasPrefix(name) || inVocabulary(name, root)
  return (base: string): string => {
    let name = fresh(base)
    while (collides(name)) name = fresh(base)
    generated?.add(name)
    return name
  }
}

// ---------------------------------------------------------------------------
// The name environment of a translation
// ---------------------------------------------------------------------------

/** A layout the Lean names cannot hold (`TSL-E510`). */
export interface LayoutProblem {
  readonly code: "TSL-E510"
  readonly module: string
  readonly message: string
}

/** The names a declaration's emission uses, handed out by
 * {@link LeanNames.forDeclaration}. */
export interface DeclarationNames {
  /** The declaration with its locals renamed for emission (`scoped-names.ts`). */
  readonly source: TsirFunction | TsirConst
  /** The emitted name of a local id (`l:x#2` → `x#2`, emitted `«x#2»`; T-P0-58). */
  local(id: string): string
  /** The reserving supply (T-P2-40): never a name of the source, nor one derived from it. A plain Lean identifier for any
   *  `base` ({@link LeanNames.moduleFresh}): a caller passes a source name as it is. */
  fresh(base: string): string
  /** The names handed out so far. */
  readonly invented: ReadonlySet<string>
}

export interface LeanNames {
  readonly root: string
  /** TSL-E510: module-name components that are not Lean identifiers or are keywords; reserved layout modules
   *  (<Root>.External/Shapes/Oracle, <Root>.<M>.Oracle); two modules mapping to one Lean module (case-insensitive);
   *  a component spelled like the root or `TsLean` (T-P2-55). One per module involved, sorted by path. The clash of a
   *  module `<m>/codec.ts` with the codecs of `<m>.ts` needs the codec names, so it is `codecClashProblems`'s (`codec.ts`). */
  layoutProblems(): readonly LayoutProblem[]
  module(path: string): { readonly lean: string; readonly file: string }
  /** `<Root>.<M>.Oracle` */
  oracleModule(path: string): string
  /** `<Root>.Oracle.<M>` */
  oracleNamespace(path: string): string
  /** The namespace of a module's record and union codecs, in the module's own file: `<Root>.<M>.Codec` (T-VAL-05). */
  codecNamespace(path: string): string
  /** The file of a module's oracle, relative to the root directory: `<M>/Oracle.lean`. */
  oracleFile(path: string): string
  readonly oracleRoot: string
  readonly external: string
  readonly shapes: string
  /** EMITTER_VOCABULARY ∪ {root} ∪ type-name heads. */
  isVocabulary(name: string): boolean
  /** The declaration-site (unqualified) name of a `v:`/`t:` declaration. `kind` names a type declaration's kind
   *  when the caller knows it (default: the program's, else a record). */
  site(id: string, kind?: TsirTypeDecl["k"]): string
  /** The fully qualified reference to a `v:`/`t:` declaration (a value, a callee or a type); a local is its name. */
  ref(id: string, kind?: TsirTypeDecl["k"]): string
  /** The fresh supply of a module: one counter, shared by its declarations. Each name is one plain Lean identifier,
   *  whatever the base ({@link inventedStem}), so it is written as it is. */
  moduleFresh(path: string): (base: string) => string
  /** The emitted name of a local id (`l:x#2` → `x#2`); the name of a module declaration for a `v:` id. */
  local(id: string): string
  /** The binding a spec reads the result of its function by (`__result`). */
  readonly specResult: string
  /** Once per declaration, in emission order (constants in source order, then functions in emit order,
   *  per module); throws an internal error otherwise. */
  forDeclaration(id: string): DeclarationNames
}

/** The name a spec reads the result of its function by. */
const SPEC_RESULT = idName(RESULT_LOCAL)

const bug = (message: string): never => {
  throw new Error(`ts-lean internal error: ${message}`)
}

/** The name environment of `index`'s program under `root`. Throws when `root`
 * cannot be a root namespace ({@link leanRootProblem}). */
export function leanNames(index: ProgramIndex, root: string): LeanNames {
  const problem = leanRootProblem(root)
  if (problem !== null) throw new Error(problem)
  const supplies = new Map<string, (base: string) => string>()
  const moduleFresh = (path: string): ((base: string) => string) => {
    let supply = supplies.get(path)
    if (supply === undefined) {
      let counter = 0
      supply = (base: string): string => `${inventedStem(base)}_${++counter}`
      supplies.set(path, supply)
    }
    return supply
  }

  const modules = new Map(index.modules.map((m) => [m.path as string, m]))
  const typeKind = (id: string, kind: TsirTypeDecl["k"] | undefined): TsirTypeDecl["k"] => {
    if (kind !== undefined) return kind
    const declared = index.declaration(id)
    return declared?.kind === "type" ? declared.node.k : "record"
  }

  const site = (id: string, kind?: TsirTypeDecl["k"]): string => {
    if (id.startsWith("t:")) return declName(id, typeKind(id, kind))
    return refLeanName(id, root)
  }
  const ref = (id: string, kind?: TsirTypeDecl["k"]): string => {
    const path = idModule(id)
    if (id.startsWith("v:") && path !== undefined) return `${namespacePrefix(path, root)}.${refLeanName(id, root)}`
    if (id.startsWith("t:")) return path === undefined ? declName(id, typeKind(id, kind)) : `${namespacePrefix(path, root)}.${declName(id, typeKind(id, kind))}`
    return refLeanName(id, root)
  }

  const layoutProblems = (): readonly LayoutProblem[] => {
    const problems: LayoutProblem[] = []
    const owners = new Map<string, string>()
    for (const path of [...modules.keys()].sort()) endingAt(`the layout of the module ${path}`, () => {
      const suffix = moduleNamespace(path)
      const segments = suffix.split(".")
      const refuse = (why: string): void => {
        problems.push({ code: "TSL-E510", module: path, message: `module ${path} maps to the Lean module <Root>.${suffix}, ${why}` })
      }
      const bad = segments.find((seg) => !/^[A-Za-z][A-Za-z0-9]*_?$/.test(seg))
      if (bad !== undefined) {
        refuse(`and ${JSON.stringify(bad)} is not a Lean module name component (a letter, then letters and digits): rename the file`)
        return
      }
      const heading = segments.find((seg) => seg === root || seg === "TsLean")
      if (heading !== undefined) {
        refuse(`whose component ${heading} is spelled like ${heading === root ? "the root namespace" : "the TsLean library"}: a qualified name ${heading}.… (every reference the generated Lean makes) would resolve inside it: rename the file`)
        return
      }
      const lower = segments.map((seg) => seg.toLowerCase())
      const key = lower.join(".")
      const owner = owners.get(key)
      if (owner !== undefined) {
        refuse(`as does module ${owner} (Lean module and file names are compared without case): rename one of them`)
        return
      }
      owners.set(key, path)
    })
    problems.sort((a, b) => (a.module < b.module ? -1 : a.module > b.module ? 1 : 0))
    return problems
  }

  // The emission order of each module (callee-first over constants and
  // functions, T-OUT-13), the cursor into it, and what was handed out.
  const orders = new Map<string, { readonly expected: readonly string[]; next: number }>()
  const handed = new Set<string>()
  const orderOf = (path: string): { readonly expected: readonly string[]; next: number } => {
    let order = orders.get(path)
    if (order === undefined) {
      const module = modules.get(path)!
      order = { expected: index.emitOrder(path).flatMap((group) => group.members), next: 0 }
      orders.set(path, order)
    }
    return order
  }

  // The module's part of every declaration's reserved names, built once per module (T-OUT-22).
  const moduleLayers = new Map<string, Reserved>()
  const moduleReserved = (path: string): Reserved => {
    let layer = moduleLayers.get(path)
    if (layer === undefined) {
      layer = reservedLayer(moduleDeclarationNames(modules.get(path), root))
      moduleLayers.set(path, layer)
    }
    return layer
  }

  const forDeclaration = (id: string): DeclarationNames => {
    const declared = index.declaration(id)
    if (declared === undefined || declared.kind === "type") return bug(`forDeclaration(${id}): not a function or constant of the program`)
    if (handed.has(id)) bug(`forDeclaration(${id}) called twice`)
    const order = orderOf(declared.module)
    const expected = order.expected[order.next]
    if (expected !== id) bug(`forDeclaration(${id}) out of emission order (callee-first over constants and functions): ${expected ?? "nothing"} is next in ${declared.module}`)
    order.next += 1
    handed.add(id)
    const vocabulary = (name: string): boolean => isEmitterVocabulary(name, root)
    let source: TsirFunction | TsirConst
    let own: ReadonlySet<string>
    if (declared.kind === "function") {
      const fn = withEmissionNames(declared.node, vocabulary)
      source = fn
      own = sourceLeanNames(fn, root)
    } else {
      const value = exprWithEmissionNames(declared.node.value, vocabulary)
      source = { ...declared.node, value }
      own = sourceLeanNames(value, root)
    }
    // `declarationNames`, as the module's layer (once per module) under the declaration's own names.
    const invented = new Set<string>()
    const fresh = reservingFresh(moduleFresh(declared.module), reservedLayer(own, moduleReserved(declared.module)), root, invented)
    return { source, local: localName, fresh, invented }
  }

  return {
    root,
    layoutProblems,
    module: (path) => leanModuleAndFile(path, root),
    oracleModule: (path) => `${namespacePrefix(path, root)}.Oracle`,
    oracleNamespace: (path) => `${root}.Oracle.${moduleNamespace(path)}`,
    codecNamespace: (path) => `${namespacePrefix(path, root)}.Codec`,
    oracleFile: (path) => `${moduleNamespace(path).split(".").join("/")}/Oracle.lean`,
    oracleRoot: `${root}.Oracle`,
    external: `${root}.External`,
    shapes: `${root}.Shapes`,
    isVocabulary: (name) => isEmitterVocabulary(name, root),
    site,
    ref,
    moduleFresh,
    forDeclaration,
    local: localName,
    specResult: SPEC_RESULT,
  }
}
