import { forEachNode } from "@ts-lean/tsir"
// Realm assumptions (T-P3-06, spec/components/007 §10, ADR-EL-012). The
// model assumes a benign realm: builtins unmodified, no Proxies, no
// accessors/valueOf on data types, no cross-await shared mutable state,
// bounded recursion, and (T-P3-11, H-12 option b) declared properties are
// own, enumerable data properties, and (T-P6-52, H-17 / D-17) a value typed `Date`
// is a Date object of this realm, and (T-P6-54, D-17) local time reads one host
// offset function per run, and (T-P6-322) nothing outgrows the engine,
// and (T-P6-514) the program runs in Node. Two of the ten are enforced structurally
// where possible (accessor/valueOf on user data types → TSL-E310; shared
// mutable state across await → TSL-E308, P5-05's lane); the rest are
// reported — every verification report states them verbatim. The sixth is
// what a first-position spread over a non-exact value relies on (spec 007
// §6): each declaration that does carries its own located `a:realm.6.…`
// reliance besides the module-wide `a:realm.6`. The seventh is what each use
// of a `Date`, a `Map`, a `Set` or an `Effect` that the program did not make relies on: it carries a located
// `a:realm.7.…` reliance besides the module-wide `a:realm.7` (`library-object.ts`). The eighth
// is what every local-time read relies on (a local getter, `getTimezoneOffset`, a
// local setter): each carries a located `a:realm.8.…` besides the module-wide
// `a:realm.8`. The fifth is located where a `try` can
// answer for a full stack: `a:realm.5.…` (`caught-overflow.ts`). The ninth and the tenth are module-wide only: any call that makes a text or
// fills a list relies on the ninth. Where the arguments of a call alone show it to be false, the
// catalogue names the `RangeError` instead (`textFits`).
//
// `class` getters in library `.d.ts` files (e.g. `Map.prototype.size`) are
// fine: modelled built-ins. Only user data types matter (the pitfall).

import type { Assumption, DeclId, SourceSpan, TsirProgram } from "@ts-lean/tsir"
import { builtinRef, formOfValue } from "@ts-lean/tsir/builtins"
import type { BuiltinRef, CallForm } from "@ts-lean/tsir/builtins"

/** The two parts of realm assumption 7 (T-P6-846). A located reliance names the one that it is about. */
export const LIBRARY_OBJECTS =
  "a value typed `Date`, `Map`, `ReadonlyMap`, `Set` or `ReadonlySet` was made by the `Date`, `Map` or `Set` of this realm itself, not by a class that extends it and not by hand: its prototype is the one of that constructor, and it has no own member with the name of a built-in one, or with a well-known symbol as its key (`Symbol.iterator`, `Symbol.toPrimitive`, `Symbol.isConcatSpreadable` and the others)"
export const LIBRARY_EFFECTS = "an `Effect` from code that is not verified is as the library `effect` made it, with no member of its own in place of one that the library gives it, such as its iterator or its `value`"

/** The ten realm assumptions, verbatim from spec 007 §10. */
export const REALM_ASSUMPTIONS: readonly string[] = [
  "builtins unmodified, and no native code that is loaded into the process, whichever way it got in, changes them or a value of the program",
  "no Proxies",
  "no accessors/`valueOf` on data types",
  "no cross-`await` shared mutable state",
  "bounded recursion depth (no `RangeError` stack overflow)",
  "declared properties are own, enumerable data properties",
  `${LIBRARY_OBJECTS}; ${LIBRARY_EFFECTS}`,
  "every local-time operation of a run reads one host time-zone offset function, which does not change during the run (e.g. `process.env.TZ` is not reassigned; Node 26 breaks this by itself where a zone changes its offset twice within 19 days: its answer in between can depend on the dates read before), and LocalTime and UTC are computed from it as ECMA-262 §21.4.1.25-26 specify",
  "no text, list, `Map`, `Set` or `bigint` grows past the greatest size the JavaScript engine allows (no `RangeError` such as `Invalid string length`; a text has at most 536870888 UTF-16 code units in Node)",
  "the program runs in Node: its global object has the names that Node gives it, and none that only a browser has (e.g. `top` or `document.defaultView`)",
]

/** The module-wide id of realm assumption 5; a located reliance is `a:realm.5.<name>.<n>`, at a `try` that can answer for a full stack (T-P6-312). */
export const REALM_FIVE = "a:realm.5"

/** The module-wide id of realm assumption 7 (T-P6-52); a located reliance is `a:realm.7.<name>.<n>`. */
export const REALM_SEVEN = "a:realm.7"

/** The module-wide id of realm assumption 8 (T-P6-54); a located reliance is `a:realm.8.<name>.<n>`. */
export const REALM_EIGHT = "a:realm.8"

/** One place that relies on a realm assumption. */
export interface LocatedReliance {
  readonly decl: DeclId
  readonly span: SourceSpan
  readonly note: string
}

/** How a reliance note names a local-time call: the member, or for the string parse the call itself (T-P6-55), spelled
 * from the resolved member and never from the source text. */
function localTimeCall(reads: NonNullable<CallForm["readsLocalTime"]>, model: string): string {
  const ref = builtinRef(model as never)
  if (reads === "always") return `\`Date#${ref?.member ?? model}\` reads local time`
  const callee = ref?.placement === "constructor" ? `new ${ref.owner}` : ref === undefined ? model : `${ref.owner}.${ref.member}`
  return `\`${callee}(s)\` reads local time for a date-time string without an offset`
}

/** The realm.8 reliances of a program (T-P6-54, spec 007 §10): every `libCall` whose form reads local time
 * (the row's `readsLocalTime`: the local getters and setters of `Date`; T-P6-55: the string parse), on any
 * receiver, per declaration (function or constant) in source order. Each reads the host offset function through `LocalTime` / `UTC` (ECMA-262 §21.4.1.25-26), which realm.8 assumes is one function
 * for the whole run; the model takes it as a parameter (`TsLean.JsDate.Zone`), so no theorem fixes a zone. */
export function localTimeReliances(program: TsirProgram): LocatedReliance[] {
  const out: LocatedReliance[] = []
  for (const module of program.modules) {
    const decls: { readonly id: DeclId; readonly body: unknown }[] = [
      ...module.functions.map((fn) => ({ id: fn.id as DeclId, body: fn })),
      ...module.constants.map((c) => ({ id: c.id as DeclId, body: c })),
    ]
    for (const decl of decls) {
      const found: { readonly span: SourceSpan; readonly call: string }[] = []
      forEachNode(decl.body, (node) => {
        const reads = node["k"] === "libCall" ? formOfValue(node["form"])?.readsLocalTime : undefined
        if (reads !== undefined && typeof node["model"] === "string") {
          found.push({ span: node["span"] as SourceSpan, call: localTimeCall(reads, node["model"]) })
        }
      })
      found.sort((a, b) => a.span.start - b.span.start)
      for (const f of found) {
        out.push({
          decl: decl.id,
          span: f.span,
          note: `${decl.id} relies on realm assumption 8 (${REALM_ASSUMPTIONS[7]}): ${f.call}, so its value is the one the run's host offset function gives (spec 007 §10)`,
        })
      }
    }
  }
  return out
}

/** Build the ten `realm` assumptions for one module span. Ids are stable
 * (`realm.<n>`) and deterministic — no timestamps. */
export function realmAssumptions(span: SourceSpan): readonly Assumption[] {
  return REALM_ASSUMPTIONS.map((note, i) => ({
    id: `a:realm.${i + 1}` as Assumption["id"],
    k: "realm" as const,
    span,
    note,
  }))
}

/** Attach the realm assumptions to every module of a program. The
 * extraction seam calls this once per program (T-P3-08 wires the call). */
export function attachRealmAssumptions(program: TsirProgram, span: SourceSpan): void {
  for (const mod of program.modules) {
    const existing = new Set(mod.assumptions.map((a) => a.id))
    for (const assumption of realmAssumptions(span)) {
      if (!existing.has(assumption.id)) {
        ;(mod.assumptions as Assumption[]).push(assumption)
      }
    }
  }
}

/** `TSL-E310` message for a catalogue row with `facts.realm === "refused"`
 * (`Reflect.get`/`set`/…, `Object.defineProperty`/…, `new Proxy`,
 * `Proxy.revocable`): their presence makes ordinary property reads and
 * built-in calls effectful. The caller (`lower/expr.ts#lowerCall`) selects the
 * row by resolved origin (ADR-EL-005); the name is spelled from the ref, never
 * from the source text. */
export function realmOperationRefusal(ref: BuiltinRef): string {
  const name = ref.placement === "constructor" ? `new ${ref.owner}` : `${ref.owner}.${ref.member}`
  return `\`${name}\` is refused (TSL-E310): the realm assumes no Proxies and no reflected mutation — the model cannot observe the indirection.`
}

/** `TSL-E310` refusal for a user data type whose declared member is an
 * accessor or exposes a `valueOf` coercion path. The caller passes only
 * user record types; modelled built-ins never reach here. */
export function accessorRefusal(recordName: string, memberName: string): string {
  return `${recordName}.${memberName} is an accessor/valueOf member (TSL-E310): the realm assumes no accessors or valueOf coercion paths on data types — use a plain readonly field.`
}
