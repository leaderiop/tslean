import { describe, expect, it } from "vitest"
import { clamp, settle } from "../src/calc.ts"

describe("settle", () => {
  it("settles at once when fast", async () => expect(await settle(true)).toBe("settled"))
})

describe("clamp", () => {
  it("raises a value below the range", () => expect(clamp(-5, 0, 10)).toBe(0))
  it("lowers a value above the range", () => expect(clamp(50, 0, 10)).toBe(10))
  it("keeps a value inside the range", () => expect(clamp(5, 0, 10)).toBe(5))
})
