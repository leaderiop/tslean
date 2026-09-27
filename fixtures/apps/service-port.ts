/**
 * svc-0 first golden — the service-port dialect (CCR-EL-043, EL-COUNCIL-07-SVC).
 *
 * Two ports declared with Context.GenericTag; `yield* Tag` binds the port
 * value; `yield* port.op(x)` is a named port call. Requirements lower to the
 * module `Ports` record passed explicitly — structures, never classes; the
 * program proof is parametric over any handler satisfying the port contract
 * (proof/Proof/ServicePort.lean). Scoped provide / Layer / memoization are
 * OUT of svc-0 and refuse with located diagnostics.
 *
 * Provenance: EL-COUNCIL-07-SVC §5 (SVC-D1/D3/D4); PRD §22-27; the qadi
 * port-calls precedent (an unwired port names its absence).
 */
import { Context, Effect } from "effect"

export interface User {
  id: string
  name: string
  active: boolean
}

/** The database port: fetch a user by id. */
export interface DatabaseService {
  findUser(id: string): Effect.Effect<User>
}

/** The audit port: record an event, report whether it was accepted. */
export interface AuditService {
  record(event: string): Effect.Effect<boolean>
}
export const Database = Context.Service<DatabaseService>("Database")
export const Audit = Context.Service<AuditService>("Audit")

export type PortError = "InactiveUser"

const inactiveUser: PortError = "InactiveUser"

/**
 * Activate a user: fetch through the Database port, fail typed on the E
 * channel when inactive, announce through the Audit port. The business
 * invariant (activate_returns_requested_user) consumes only the Database
 * contract — never a concrete handler.
 */
export const activate = (
  id: string,
): Effect.Effect<User, PortError, DatabaseService | AuditService> =>
  Effect.gen(function* () {
    const db = yield* Database
    const user = yield* db.findUser(id)
    if (user.active === false) {
      return yield* Effect.fail(inactiveUser)
    }
    const audit = yield* Audit
    const stamped = yield* audit.record(`activated:${user.name}`)
    if (stamped === false) {
      return yield* Effect.fail(inactiveUser)
    }
    return user
  })
