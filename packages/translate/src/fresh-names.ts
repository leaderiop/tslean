import type { TsirModule } from "@ts-lean/tsir"
import { currentLeanRoot, namespacePrefix } from "./layout.ts"
import { declName, leanName, localName, moduleOfId } from "./types.ts"

/** Names the translator invents, kept apart from the names of the source
 * (T-P2-40).
 *
 * The emitter binds names of its own in the emitted `do` blocks: the ANF
 * temporaries of `bindMonadic` (`add_3`, `mapM_7`, `x_some_4`, `g_2_8`), the
 * loop names (`loop_12` and the names derived from it, `loop_12_s0`,
 * `loop_12_st`, `loop_12_ctl`, `loop_12_rest`, `loop_12_xs`), a `try` outcome
 * (`try_5`), a dispatch binder (`ret_6`), the payloads of an optional-number
 * comparison (`eqx_1`, `eqy_2`) and a spread's term-level `let` (`spread_3`).
 * Every one of them is a `ctx.fresh` result `g`, or `g` followed by `_` and a
 * suffix. A source local spelled the same way was captured: `const add_1 =
 * 100; const b = a + 1; return add_1 + b` emitted `let add_1 ← add a 1` and
 * returned 4 (Node: 102), silently.
 *
 * The supply of a declaration is total by construction. `reservingFresh`
 * refuses (skips) a candidate `g` when
 *
 *  1. `g` is a name of the declaration's source — any Lean name that an id
 *     anywhere in the declaration spells (its locals, parameters, lambda
 *     parameters, catch and loop bindings, callees, constants read), a
 *     function, constant or type declaration of the module — or a name of the
 *     emitter's own vocabulary ({@link isEmitterVocabulary}); or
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

/** The identifiers the emitted Lean uses unqualified, or as the head of a
 * qualified name (`TsLean.JsNum.add`): a local of that spelling would capture
 * them. `name-capture.test.ts` checks that every free identifier of the
 * emitted corpus and fixtures is a source name, an invented name, a closed
 * binder or one of these. `true`/`false` are JavaScript reserved words (no
 * local spells them), and a Lean keyword is guillemet-escaped by
 * `mangleIdent`, which makes it an ordinary identifier. */
export const EMITTER_VOCABULARY: ReadonlySet<string> = new Set([
  // Lean core terms and types the emission writes unqualified (`pure v`,
  // `some v`, `none`, `(Option T)`, `(List T)`, `Bool`, `Unit`, `(n : Int)`,
  // `Option.map`, `List.map`).
  "pure", "some", "none", "Option", "List", "Bool", "Unit", "Int",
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

/** The declaration names of a module: `Record_`, `Enum_`, `Alias_` and
 * `Union_` (and the shape abbreviations, `Shape_`) are type names, and the
 * union helpers live under them (`Union_X.tsTag`). */
const TYPE_NAME = /^(?:Record|Enum|Alias|Union|Shape)_/

/** Is `name` (a source spelling) one the emitted Lean uses unqualified? */
export function isEmitterVocabulary(name: string): boolean {
  return inVocabulary(name) || TYPE_NAME.test(name)
}

/** {@link EMITTER_VOCABULARY}, plus the root namespace being emitted under
 * when it is not the default (`withLeanRoot`, T-P2-43): a cross-module callee
 * is `<Root>.M.f`, so a local spelled like the root would capture it. */
function inVocabulary(name: string): boolean {
  return EMITTER_VOCABULARY.has(name) || name === currentLeanRoot()
}

/** The Lean name of a module function or constant. A declaration spelled
 * like the emitter's vocabulary (`export const none = …`, `function some`)
 * would shadow it in its module's namespace — Lean prefers the namespace's
 * `none` to the root one, so `return undefined`, emitted `return none`,
 * returned the constant (measured, T-P2-40) — so it is named with a trailing
 * `'`, which no JavaScript identifier contains and no invented name carries. */
export function declLeanName(name: string): string {
  return isEmitterVocabulary(name) ? leanName(`${name}'`) : leanName(name)
}

/** The name a TSIR reference SPELLS in its module: a module declaration
 * (`v:`) by {@link declLeanName}, a local by its (already scoped) name. What
 * a declaration's `def` line declares, and the names the fresh supply keeps
 * apart; a reference is emitted {@link valueRef}. */
export function refLeanName(id: string): string {
  return id.startsWith("v:") ? declLeanName(localName(id)) : leanName(localName(id))
}

/** THE spelling of a reference to a TSIR value (T-P2-55). A module
 * declaration (`v:<module>#name`, a constant or a function, of this module or
 * another) is its Lean name qualified by its owning module's namespace,
 * `<Root>.<Module>.name`: a bare `name` is resolved by Lean from the
 * namespace it is written in, so another module's `LIMIT` read in a module
 * that declares its own `LIMIT` elaborated to the local one (JS 64, Lean 3,
 * verify passing; T-P2-12 review), and a local binder, an ancestor
 * namespace or `open TsLean` could supply it as well. The qualified name is
 * captured only by a namespace component or binder spelled like the root
 * (refused by the layout, `TSL-E510`, and kept apart by `scoped-names.ts` and
 * {@link declLeanName}). A local (`l:`) is its binder's name. */
export function valueRef(id: string): string {
  const path = moduleOfId(id)
  return id.startsWith("v:") && path !== null ? `${namespacePrefix(path)}.${refLeanName(id)}` : refLeanName(id)
}

/** Every Lean name an id under `value` spells: the `l:` and `v:` strings
 * anywhere in a TSIR declaration (a superset of the names its body can
 * mention; an over-approximation only skips a counter value). */
export function sourceLeanNames(value: unknown, out: Set<string> = new Set()): Set<string> {
  if (typeof value === "string") {
    if (value.startsWith("l:") || value.startsWith("v:")) {
      const name = localName(value)
      out.add(name)
      out.add(refLeanName(value))
    }
    return out
  }
  if (value === null || typeof value !== "object") return out
  if (Array.isArray(value)) {
    for (const item of value) sourceLeanNames(item, out)
    return out
  }
  for (const child of Object.values(value as Record<string, unknown>)) sourceLeanNames(child, out)
  return out
}

/** The names a declaration of `module` must not invent: its own source names
 * and the module's function, constant and type declaration names. */
export function declarationNames(declaration: unknown, module: TsirModule | undefined): ReadonlySet<string> {
  const out = sourceLeanNames(declaration)
  for (const fn of module?.functions ?? []) out.add(declLeanName(fn.name))
  for (const c of module?.constants ?? []) out.add(declLeanName(c.name))
  for (const t of module?.types ?? []) out.add(declName(t.id, t.k))
  return out
}

/** A `fresh` that never returns a name {@link declarationNames} (or the
 * vocabulary) holds, nor one a held name extends with `_…` (see the module
 * comment). `generated`, when given, records each name handed out (the
 * validator in `name-capture.test.ts` reads it per declaration). */
export function reservingFresh(fresh: (base: string) => string, reserved: ReadonlySet<string>, generated?: Set<string>): (base: string) => string {
  const prefixes = new Set<string>()
  for (const name of reserved) {
    for (let i = name.indexOf("_"); i > 0; i = name.indexOf("_", i + 1)) prefixes.add(name.slice(0, i))
  }
  // The vocabulary SET only: the type-name pattern would hold for every
  // candidate of a base like `Record_X` (a function of that name), and the
  // module's own type names are in `reserved` already.
  const collides = (name: string): boolean => reserved.has(name) || prefixes.has(name) || inVocabulary(name)
  return (base: string): string => {
    let name = fresh(base)
    while (collides(name)) name = fresh(base)
    generated?.add(name)
    return name
  }
}

/** The record of the names handed out to declaration `key` (`f:<name>`,
 * `c:<name>`), when the context keeps one. */
export function generatedFor(generated: Map<string, Set<string>> | undefined, key: string): Set<string> | undefined {
  if (generated === undefined) return undefined
  const own = generated.get(key) ?? new Set<string>()
  generated.set(key, own)
  return own
}
