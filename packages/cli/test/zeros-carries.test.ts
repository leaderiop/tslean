import { readFileSync } from "node:fs"
import { join } from "node:path"
import { expect, it } from "vitest"

/* T-P6-680: what `verify` takes for a function that never looks at the values it passes on is proven to be one. */

it("a function of Lean that only passes a value on is proven to do so", () => {
  const text = (file: string) => readFileSync(join(import.meta.dirname, "../../../lean", file), "utf8")
  const listed = /^def carries .*?\[(.*?)\]/ms.exec(text("TsLeanJudge.lean"))![1]!.split(",").map((name) => name.trim().replace("``", ""))
  const proven = [...text("TsLean/Tests/Carries.lean").matchAll(/^theorem (\S+)/gm)].map((m) => m[1]!)
  expect(proven).toEqual(listed)
})
