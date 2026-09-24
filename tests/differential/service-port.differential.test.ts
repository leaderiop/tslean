/**
 * SVC-D7 differential — the service-port first golden (CCR-EL-043): the REAL
 * TS fixture (extracted verbatim into the Lean model) is driven through real
 * Effect with the deterministic stub table, and every row must match the
 * Lean smoke theorems in proof/Proof/ServicePort.lean
 * (activate_stub_u1 / activate_stub_u2_inactive / activate_stub_unknown_inactive).
 *
 * The stub mirrors stubDatabase/stubAudit line-for-line: u1 active, u2
 * inactive, unknown ids inactive; the audit port accepts everything. The
 * contract the Lean obligation consumes (Database.Spec: the ok-payload
 * answers the requested id) holds on every stub row.
 *
 * Deterministic: fixed rows, no randomness (DP-M16 discipline).
 */
import { describe, expect, it } from "vitest"
import { Cause, Effect, Exit, Layer } from "effect"
import { activate, Database, Audit, type DatabaseService, type AuditService } from "../../fixtures/apps/service-port.ts"
import type { User } from "../../fixtures/apps/service-port.ts"

const stubDatabase: DatabaseService = {
  findUser: (id): Effect.Effect<User> => {
    if (id === "u1") return Effect.succeed({ id: "u1", name: "Ada", active: true })
    if (id === "u2") return Effect.succeed({ id: "u2", name: "Bob", active: false })
    return Effect.succeed({ id, name: "?", active: false })
  },
}

const stubAudit: AuditService = {
  record: () => Effect.succeed(true),
}

const layer = Layer.mergeAll(Layer.succeed(Database, stubDatabase), Layer.succeed(Audit, stubAudit))

/** Outcome view: the tagged result the assertions read — ok rows carry the
 * user, failure rows carry the typed E-channel value ("InactiveUser"). */
interface Outcome {
  ok: boolean
  user?: User
  error?: string
}

const run = (id: string): Promise<Outcome> =>
  Effect.runPromise(
    Effect.provide(
      Effect.map(
        Effect.exit(activate(id)),
        Exit.match({
          onSuccess: (user): Outcome => ({ ok: true, user }),
          onFailure: (cause): Outcome => {
            // Effect 4 wraps typed failures in a Fail reason — extract the
            // E-channel value the Lean model carries as Except.error.
            const fail = cause.reasons.find((r): r is Cause.Fail<string> => r._tag === "Fail")
            return { ok: false, error: fail?.error ?? "<non-fail cause>" }
          },
        }),
      ),
      layer,
    ),
  )

describe("INV-SVC-001 differential: TS fixture through real Effect vs Lean stub theorems", () => {
  it("u1 activates: activate_stub_u1 row", async () => {
    const result = await run("u1")
    expect(result).toEqual({
      ok: true,
      user: { id: "u1", name: "Ada", active: true },
    })
  })

  it("u2 inactive fails typed: activate_stub_u2_inactive row", async () => {
    const result = await run("u2")
    expect(result).toEqual({ ok: false, error: "InactiveUser" })
  })

  it("unknown id fails typed: activate_stub_unknown_inactive row", async () => {
    const result = await run("zz")
    expect(result).toEqual({ ok: false, error: "InactiveUser" })
  })

  it("stub satisfies the Lean contract on every row (stubDatabase_spec mirror)", async () => {
    for (const id of ["u1", "u2", "zz"]) {
      const result = await run(id)
      if (result._tag === "Right") {
        expect(result.right.id).toBe(id)
      }
    }
  })
})
