/**
 * §93 pilot — INV-PILOT-020 (CCR-EL-070): closes the one real gap
 * CCR-EL-069 left open — `Rule`/`Policy` MUTUAL recursion (qadi's own
 * Policy.ts idiom): `interface Rule { readonly condition: Policy; readonly
 * effect: RuleEffect }`, and `Policy`'s own `Rules` variant embeds
 * `readonly rules: ReadonlyArray<Rule>`. A genuine cycle spanning TWO
 * separate declarations (an interface and a union), not a single type's
 * own self-reference (SUB-R-179's `Matcher`, CCR-EL-069) — Lean's ordinary
 * top-to-bottom declaration order can't express this (each would
 * reference a not-yet-declared name), so both land inside one `mutual …
 * end` block, `deriving Inhabited` split into separate `deriving instance
 * Inhabited for …` commands AFTER the block closes (verified against the
 * real compiler: `deriving Inhabited` INLINE inside a `mutual` block fails
 * even for the member that doesn't itself need the other's instance —
 * Lean's derive handler can't see a mutual sibling's instance mid-block).
 *
 * Reduced to the SHAPE that creates the cycle (a subset of Policy's real
 * 16 variants, matching real Policy.ts's own declaration order: `Rule`
 * before `Policy`) — a curated, honestly-disclosed demo, not a
 * byte-faithful mirror of the full real type.
 */
export type RuleEffect = "Permit" | "Deny"

export interface Rule {
  readonly condition: Policy
  readonly effect: RuleEffect
}

export type Policy =
  | { readonly _tag: "HasRole"; readonly role: string }
  | { readonly _tag: "Not"; readonly policy: Policy }
  | { readonly _tag: "AllOf"; readonly policies: ReadonlyArray<Policy> }
  | { readonly _tag: "Rules"; readonly rules: ReadonlyArray<Rule> }

export const hasRole = (role: string): Policy => ({ _tag: "HasRole", role })
export const not = (policy: Policy): Policy => ({ _tag: "Not", policy })
export const allOf = (policies: ReadonlyArray<Policy>): Policy => ({ _tag: "AllOf", policies })
export const rules = (rs: ReadonlyArray<Rule>): Policy => ({ _tag: "Rules", rules: rs })

export const makeRule = (condition: Policy, effect: RuleEffect): Rule => ({ condition, effect })

/** Reads the rule's own effect — exercises a plain struct field read where
 * the struct's OTHER field is the mutually-recursive union. */
export const ruleEffect = (r: Rule): RuleEffect => r.effect

/** True for a `Rules` policy, false otherwise — exercises `unionTagIs` on
 * a union that is itself half of a mutual-recursion cycle. */
export const isRules = (p: Policy): boolean => {
  if (p._tag === "Rules") {
    return true
  } else {
    return false
  }
}

/** The number of rules a `Rules` policy carries, `0` otherwise —
 * exercises `unionUnwrap` projecting a `List Rule` field out of the
 * mutually-recursive union. */
export const ruleCount = (p: Policy): number => {
  if (p._tag === "Rules") {
    return p.rules.length
  } else {
    return 0
  }
}
