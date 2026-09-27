/**
 * Reference implementation — Use Case C: authorization (PRD §13, REQ-EL-003).
 *
 * Extraction-corpus form (MOD-EL-001 v0 + CCR-EL-008): Effect.gen with the
 * E channel exercised — `return yield* Effect.fail(e)` lowers to Except.error;
 * the success return lowers to Except.ok. Grants are explicit (user,
 * permission) pairs — single representation, no Map/Set, nothing thrown.
 *
 * Provenance: features/authorization.feature — owning scenarios BDD-S10..S13
 * (REQ-EL-003); born planned.
 */
import { Effect } from "effect"

export interface Grant {
  readonly user: string
  readonly permission: string
}

export type Grants = ReadonlyArray<Grant>

export type AuthorizationError = "AuthorizationDenied"

const authorizationDenied: AuthorizationError = "AuthorizationDenied"

/** The success payload: the operation that was authorized for execution. */
export interface Execution {
  readonly user: string
  readonly permission: string
}

export const authorize = (
  grants: Grants,
  user: string,
  permission: string,
): Effect.Effect<Execution, AuthorizationError> =>
  Effect.gen(function* () {
    const hit = grants.find((g) => g.user === user && g.permission === permission)
    if (hit === undefined) {
      return yield* Effect.fail(authorizationDenied)
    }
    return { user, permission }
  })
