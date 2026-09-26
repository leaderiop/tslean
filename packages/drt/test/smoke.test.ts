import { describe, expect, it } from "vitest"

import { VERSION } from "../src/index.ts"

describe("@ts-lean/drt", () => {
  it("exports its package version", () => {
    expect(VERSION).toBe("0.0.0")
  })
})
