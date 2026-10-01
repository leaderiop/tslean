// Realm assumptions (T-P3-06, spec/components/007 §10, ADR-EL-012). The
// model assumes a benign realm: builtins unmodified, no Proxies, no
// accessors/valueOf on data types, no cross-await shared mutable state,
// bounded recursion, and (T-P3-11, H-12 option b) declared properties are
// own, enumerable data properties. Two of the six are enforced structurally
// where possible (accessor/valueOf on user data types → TSL-E310; shared
// mutable state across await → TSL-E308, P5-05's lane); the rest are
// reported — every verification report states them verbatim. The sixth is
// what a first-position spread over a non-exact value relies on (spec 007
// §6): each declaration that does carries its own located `a:realm.6.…`
// reliance besides the module-wide `a:realm.6`.
//
// `class` getters in library `.d.ts` files (e.g. `Map.prototype.size`) are
// fine: modelled built-ins. Only user data types matter (the pitfall).

import type { Assumption, SourceSpan, TsirProgram } from "@ts-lean/tsir"

/** The six realm assumptions, verbatim from spec 007 §10. */
export const REALM_ASSUMPTIONS: readonly string[] = [
  "builtins unmodified",
  "no Proxies",
  "no accessors/`valueOf` on data types",
  "no cross-`await` shared mutable state",
  "bounded recursion depth (no `RangeError` stack overflow)",
  "declared properties are own, enumerable data properties",
]

/** Build the six `realm` assumptions for one module span. Ids are stable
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

/** The reflected realm operations that are refused outright, keyed by
 * resolved origin id (never callee text, ADR-EL-005): their presence makes
 * ordinary property reads and built-in calls effectful. `es/Proxy#constructor`
 * is `new Proxy(...)`, recognised the way `new Map`/`new Set` are
 * (`isEsGlobalAt`, T-BUG-05/T-P3-12) since a bare global identifier resolves
 * to no origin through `resolveOrigin`. */
const REALM_REFUSED: ReadonlySet<string> = new Set([
  "es/Proxy#constructor",
  "es/ProxyConstructor#revocable",
  "es/Reflect#get",
  "es/Reflect#set",
  "es/Reflect#has",
  "es/Reflect#ownKeys",
  "es/Reflect#defineProperty",
  "es/Reflect#setPrototypeOf",
  "es/Reflect#deleteProperty",
  "es/ObjectConstructor#defineProperty",
  "es/ObjectConstructor#defineProperties",
  "es/ObjectConstructor#setPrototypeOf",
])

/** `TSL-E310` refusal for a reflected realm operation, keyed by resolved
 * origin id, or undefined when `originId` is not one. */
export function realmOperationRefusal(originId: string): string | undefined {
  if (!REALM_REFUSED.has(originId)) return undefined
  return `${originId} is refused (TSL-E310): the realm assumes no Proxies and no reflected mutation — the model cannot observe the indirection.`
}

/** `TSL-E310` refusal for a user data type whose declared member is an
 * accessor or exposes a `valueOf` coercion path. The caller passes only
 * user record types; modelled built-ins never reach here. */
export function accessorRefusal(recordName: string, memberName: string): string {
  return `${recordName}.${memberName} is an accessor/valueOf member (TSL-E310): the realm assumes no accessors or valueOf coercion paths on data types — use a plain readonly field.`
}
