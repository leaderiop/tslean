/**
 * CCR-EL-087 differential — the `Layer.succeed(Tag, {...})` DI-wiring
 * golden: the REAL TS fixture (extracted verbatim into the Lean model,
 * `signatureCount` alone) is driven through real Effect with BOTH of real
 * qadi's own Layer constructions, and the stub row must match the Lean
 * smoke theorem in proof/Proof/SignatureHistory.lean
 * (signatureCount_stub). Neither Layer construction is itself extracted —
 * this test is the proof that skipping them at extraction time doesn't
 * mean they're untested: the real runtime code still behaves correctly,
 * el-check just never needs to look inside it (svc-0's Ports record is
 * abstract in every proof that touches it).
 *
 * Deterministic: fixed rows, no randomness (DP-M16 discipline).
 */
import { describe, expect, it } from "vitest"
import { Effect, Layer } from "effect"
import {
  SignatureHistory,
  SignatureHistoryNone,
  signatureCount,
  signatureHistoryFromSignatures,
  type SignatureQuery,
} from "../../fixtures/apps/signature-history.ts"

const run = (query: SignatureQuery, layer: Layer.Layer<SignatureHistory>): Promise<number> =>
  Effect.runPromise(Effect.provide(signatureCount(query), layer))

describe("CCR-EL-087 differential: Layer.succeed DI wiring, TS fixture through real Effect vs Lean stub theorem", () => {
  it("SignatureHistoryNone answers 0 for any query: signatureCount_stub row", async () => {
    const result = await run({ subjectId: "s1", resourceId: undefined }, SignatureHistoryNone)
    expect(result).toBe(0)
  })

  it("agrees for any query (the trivial contract holds on every stub row, not just one)", async () => {
    for (const q of [
      { subjectId: "s1", resourceId: undefined },
      { subjectId: "s2", resourceId: "r1" },
    ]) {
      expect(await run(q, SignatureHistoryNone)).toBe(0)
    }
  })

  it("signatureHistoryFromSignatures groups by (subjectId, resourceId) and counts each group", async () => {
    const layer = signatureHistoryFromSignatures([
      { subjectId: "s1", meaning: "approve" },
      { subjectId: "s1", meaning: "reject" },
      { subjectId: "s2", resourceId: "r1", meaning: "approve" },
    ])
    expect(await run({ subjectId: "s1", resourceId: undefined }, layer)).toBe(2)
    expect(await run({ subjectId: "s2", resourceId: "r1" }, layer)).toBe(1)
    expect(await run({ subjectId: "s2", resourceId: undefined }, layer)).toBe(0)
  })
})
