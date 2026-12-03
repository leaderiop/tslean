import { describe, expect, it } from "vitest"
import { clamp, sign } from "../src/calc.ts"

describe("clamp", () => {
  it("raises a value below the range", () => expect(clamp(-5, 0, 10)).toBe(0))
  it("lowers a value above the range", () => expect(clamp(50, 0, 10)).toBe(10))
  it("keeps a value inside the range", () => expect(clamp(5, 0, 10)).toBe(5))
  it("keeps the bounds", () => {
    expect(clamp(0, 0, 10)).toBe(0)
    expect(clamp(10, 0, 10)).toBe(10)
  })
})

describe("sign", () => {
  it("names zero non-negative", () => expect(sign(0)).toBe("non-negative"))
  it("names a negative value", () => expect(sign(-1)).toBe("negative"))
})
