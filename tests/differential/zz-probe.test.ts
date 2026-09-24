import { expect, it } from "vitest"
import { Effect, Layer } from "effect"
import { activate, Database, Audit, type DatabaseService, type AuditService, type User } from "../../fixtures/apps/service-port.ts"

const stubDatabase: DatabaseService = {
  findUser: (id): Effect.Effect<User> => Effect.succeed({ id, name: "X", active: true }),
}
const stubAudit: AuditService = { record: () => Effect.succeed(true) }
const layer = Layer.mergeAll(Layer.succeed(Database, stubDatabase), Layer.succeed(Audit, stubAudit))

it("probe failure shape", async () => {
  const out = await Effect.runPromise(
    Effect.provide(
      Effect.mapBoth(activate("u1"), {
        onSuccess: (u) => ({ ok: true, u }),
        onFailure: (e) => ({ ok: false, e }),
      }),
      layer,
    ),
  )
  console.log("PROBE:", JSON.stringify(out))
  expect(1).toBe(1)
})
