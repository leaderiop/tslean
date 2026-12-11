import { expect, it } from "vitest"
import { double } from "../src/calc.ts"

// tests/mutation-timeouts.test.ts lists this file as known-flaky: the only killer of every `double` mutant.
it("doubles", () => expect(double(3)).toBe(6))
