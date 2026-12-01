/**
 * A curated recursive reformulation of real qadi's `Simplify.ts`'s
 * `simplify` (CCR-EL-088, SUB-R-204) — the same "honest substitute"
 * technique CCR-EL-064's `json-depth-guard.ts` established: real qadi's own
 * `simplify` walks with an explicit array-backed stack and a reference-
 * identity `Map<Policy, Policy>` memo table, neither of which this dialect
 * can model directly (a JS object's own reference identity has no Lean
 * analogue — two structurally-equal `Policy` values just ARE the same Lean
 * value). But the memo table is provably irrelevant to the RESULT: `rebuild`
 * (real qadi's own per-tag rewrite) is a pure function of a node and its
 * already-simplified children, so recomputing a shared subtree's simplified
 * form twice — which is all skipping the memo ever causes — produces the
 * exact same value both times. This file is a plain, structurally-recursive
 * `simplify` differentially verified (tests/differential/simplify-policy.differential.test.ts)
 * against the REAL, unmodified, exported `simplify` over a wide grid of
 * generated policy trees, including trees with genuine reference sharing
 * (the one case where memoized and unmemoized walks could in principle
 * disagree, and — per the argument above — provably never do).
 *
 * `Policy`'s own 10 real "leaf" tags (`HasPermission`/`HasRole`/…) are all
 * treated IDENTICALLY by real qadi's own `rebuild` (`(p) => () => p` for
 * every one) — this fixture keeps two representative leaves
 * (`HasPermission`/`HasRole`) rather than all ten, since a third, fourth, …
 * copy of the identical one-line case would test nothing the first two
 * don't already cover. Every tag with its OWN distinct rebuild logic
 * (`AllOf`/`AnyOf`/`Not`/`Labeled`/`Obliged`/`Rules`) is kept in full.
 */

export type FieldStrategy = "Union" | "Intersection" | "First";
export type Combining = "FirstApplicable" | "DenyOverrides";
export type RuleEffect = "Allow" | "Deny";

export interface PolicyRule {
  readonly condition: Policy;
  readonly effect: RuleEffect;
}

export type Policy =
  | { readonly _tag: "HasPermission"; readonly label: string }
  | { readonly _tag: "HasRole"; readonly label: string }
  | {
      readonly _tag: "AllOf";
      readonly policies: ReadonlyArray<Policy>;
      readonly fieldStrategy: FieldStrategy;
    }
  | {
      readonly _tag: "AnyOf";
      readonly policies: ReadonlyArray<Policy>;
      readonly fieldStrategy: FieldStrategy;
    }
  | { readonly _tag: "Rules"; readonly rules: ReadonlyArray<PolicyRule>; readonly combining: Combining }
  | { readonly _tag: "Not"; readonly policy: Policy }
  | { readonly _tag: "Obliged"; readonly obligation: string; readonly policy: Policy }
  | { readonly _tag: "Labeled"; readonly label: string; readonly policy: Policy };

/**
 * Absorbs an `AllOf` child sharing the SAME `fieldStrategy` into its
 * parent's own children — real qadi's `flatten`/`absorbable` combination,
 * specialized to `AllOf` rather than parameterized by a runtime `tag`
 * string (this dialect only recognizes `_tag` compared against a STRING
 * LITERAL, never a variable — `flattenAnyOf` below is the `AnyOf` sibling,
 * not a code-shared generalization, for the same reason).
 */
const flattenOneAllOf = (child: Policy, fieldStrategy: FieldStrategy): ReadonlyArray<Policy> => {
  if (child._tag === "AllOf") {
    if (child.fieldStrategy === fieldStrategy) return child.policies;
    return [child];
  }
  return [child];
};

const flattenAllOf = (
  policies: ReadonlyArray<Policy>,
  fieldStrategy: FieldStrategy,
): ReadonlyArray<Policy> => policies.map((child) => flattenOneAllOf(child, fieldStrategy)).flat();

const flattenOneAnyOf = (child: Policy, fieldStrategy: FieldStrategy): ReadonlyArray<Policy> => {
  if (child._tag === "AnyOf") {
    if (child.fieldStrategy === fieldStrategy) return child.policies;
    return [child];
  }
  return [child];
};

const flattenAnyOf = (
  policies: ReadonlyArray<Policy>,
  fieldStrategy: FieldStrategy,
): ReadonlyArray<Policy> => policies.map((child) => flattenOneAnyOf(child, fieldStrategy)).flat();

/**
 * Rewrites a policy to an equivalent one with fewer nodes — see this file's
 * own top-of-file doc comment for why a plain structural recursion is a
 * sound stand-in for real qadi's explicit-stack, memoized walk.
 */
export const simplify = (policy: Policy): Policy => {
  switch (policy._tag) {
    case "HasPermission":
      return policy;
    case "HasRole":
      return policy;
    case "Not":
      return { _tag: "Not", policy: simplify(policy.policy) };
    case "Labeled":
      return { _tag: "Labeled", label: policy.label, policy: simplify(policy.policy) };
    case "Obliged":
      return { _tag: "Obliged", obligation: policy.obligation, policy: simplify(policy.policy) };
    case "Rules": {
      const rules = policy.rules.map((rule) => ({
        ...rule,
        condition: simplify(rule.condition),
      }));
      return { _tag: "Rules", rules: rules, combining: policy.combining };
    }
    case "AllOf": {
      const simplified = policy.policies.map((child) => simplify(child));
      const flattened = flattenAllOf(simplified, policy.fieldStrategy);
      return flattened.length === 1
        ? flattened[0]!
        : { _tag: "AllOf", policies: flattened, fieldStrategy: policy.fieldStrategy };
    }
    case "AnyOf": {
      const simplified = policy.policies.map((child) => simplify(child));
      const flattened = flattenAnyOf(simplified, policy.fieldStrategy);
      return flattened.length === 1
        ? flattened[0]!
        : { _tag: "AnyOf", policies: flattened, fieldStrategy: policy.fieldStrategy };
    }
  }
};
