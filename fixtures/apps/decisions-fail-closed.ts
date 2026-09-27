/**
 * Reference implementation — Phase-2 pilot: qadi authorization decision
 * engine, default-layer and failure-channel kernels (INV-QD-007, INV-QD-006).
 *
 * Extraction-corpus form of qadi `packages/core` Evaluate.ts port boundary.
 * The resolver PORT is modeled total on the success channel (suspension is
 * v1, SUB-R-002): the policy half of evaluate takes the resolved role, and
 * the two qadi DEFAULT resolvers return their defaults verbatim —
 * RelationshipResolverNever returns "Unknown", which matches neither policy
 * branch; CurrentSubjectAnonymous holds no roles. A broken attribute store
 * fails TYPED through the E channel (SUB-R-003), never quietly.
 *
 * Provenance: docs/pilot-charter-qadi.md (DP-P01/P02); owning invariants
 * INV-QD-007 (Defaults fail closed) and INV-QD-006 (Failure is not denial),
 * from qadi/spec/invariants.md.
 */
import { Effect } from "effect"

export type Decision = "Allow" | "Deny"
export type EvalError = "AttributeStoreOutage"

const attributeStoreOutage: EvalError = "AttributeStoreOutage"

/**
 * The policy half of Evaluate.ts: allow iff the resolved role is admin.
 * Total on the success channel — the port calls live at the boundary
 * (services/fibers are v1).
 */
export const evaluate = (role: string): Decision => {
  if (role === "admin") {
    return "Allow"
  }
  return "Deny"
}

/** INV-QD-007 — RelationshipResolverNever: the unwired default resolves "Unknown". */
export const resolverNever = (subject: string): string => "Unknown"

/** INV-QD-007 — CurrentSubjectAnonymous: the default subject holds no roles. */
export const resolverAnonymous = (subject: string): string => "none"

/**
 * INV-QD-006 — the attribute port: a store outage fails TYPED
 * (Effect.fail on the error channel), it never returns a role-shaped
 * sentinel that could masquerade as a resolution.
 */
export const resolveAttribute = (
  subject: string,
  outage: boolean,
): Effect.Effect<string, EvalError> =>
  Effect.gen(function* () {
    if (outage) {
      return yield* Effect.fail(attributeStoreOutage)
    }
    return "Unknown"
  })
