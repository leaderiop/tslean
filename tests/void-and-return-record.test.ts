/**
 * §93 pilot (CCR-EL-079) — standalone behavioral check of
 * fixtures/apps/void-and-return-record.ts's `Sink`/`fieldsKey`, NOT a
 * differential test: synthetic demos of the SUB-R-187/188 `void`-return
 * and inline-object-literal-RETURN-type capabilities (qadi's own
 * `DecisionSink.ts`/`Policy.ts` `fieldsKey`/`depthKey` idiom), not
 * byte-faithful mirrors of a specific real qadi function.
 *
 * Deterministic: fixed grid, no randomness (DP-M16 discipline).
 */
import { describe, expect, it } from "vitest"
import { fieldsKey, type Sink } from "../fixtures/apps/void-and-return-record.ts"

describe("CCR-EL-079: void-and-return-record.ts", () => {
  it("Sink's void-returning field is constructible and callable", () => {
    const calls: Array<string> = []
    const sink: Sink = { record: (label) => void calls.push(label) }
    sink.record("hello")
    expect(calls).toEqual(["hello"])
  })

  it("fieldsKey returns an empty record for undefined, a populated one otherwise", () => {
    expect(fieldsKey(undefined)).toEqual({})
    expect(fieldsKey(["a", "b"])).toEqual({ fields: ["a", "b"] })
  })
})
