/**
 * CCR-EL-057 differential — the class-form svc-0 golden: the REAL TS
 * fixture (extracted verbatim into the Lean model) is driven through real
 * Effect with a deterministic stub, and every row must match the Lean
 * smoke theorem in proof/Proof/ClassServicePort.lean (lookupName_stub).
 *
 * The stub mirrors stubDirectory line-for-line: every id resolves to a
 * user named "Ada" carrying that same id — the contract the Lean
 * obligation consumes (Directory.Spec: the ok-payload answers the
 * requested id) holds on every stub row.
 *
 * Deterministic: fixed rows, no randomness (DP-M16 discipline).
 */
import { describe, expect, it } from "vitest"
import { Effect, Layer } from "effect"
import { Directory, lookupName, type DirectoryShape } from "../../fixtures/apps/class-service-port.ts"

const stubDirectory: DirectoryShape = {
  findUser: (id) => Effect.succeed({ id, name: "Ada" }),
}

const layer = Layer.succeed(Directory, stubDirectory)

const run = (id: string): Promise<string> => Effect.runPromise(Effect.provide(lookupName(id), layer))

describe("CCR-EL-057 differential: class-form TS fixture through real Effect vs Lean stub theorem", () => {
  it("u1 resolves to Ada: lookupName_stub row", async () => {
    const result = await run("u1")
    expect(result).toBe("Ada")
  })

  it("agrees for any id (Directory.Spec holds on every stub row, not just u1)", async () => {
    for (const id of ["u1", "u2", "anything"]) {
      const result = await run(id)
      expect(result).toBe("Ada")
    }
  })
})
