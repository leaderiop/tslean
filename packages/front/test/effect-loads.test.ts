import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

import { TABLE, tableOfEffect } from "../../../scripts/gen-effect-loads.mjs"
import { saidIn } from "../src/lower/loads-the-project.ts"
import { WORK } from "../src/node-file.ts"

/** T-P6-876: what the files of Effect load is kept, by their content. So no extraction reads them as words, and a file that somebody changed is read. */
describe("what the files of Effect load is kept", () => {
  const text = readFileSync(fileURLToPath(new URL("../../../node_modules/effect/dist/Option.js", import.meta.url)), "utf8")
  const reads = (path: string, code: string): { readonly names: readonly (string | undefined)[]; readonly texts: number } => {
    const before = WORK.texts
    const names = saidIn(path, code).loads.map(({ name }) => name)
    return { names, texts: WORK.texts - before }
  }

  // After a change of the reader, or of the installed release: node --experimental-strip-types scripts/gen-effect-loads.mjs
  it("the table is what the reader says of each file now", () => {
    expect(readFileSync(TABLE, "utf8")).toBe(tableOfEffect())
  })

  it("a file of the release is not read as words, whatever its place is called", () => {
    const { names, texts } = reads("/elsewhere/one.js", text)
    expect([names.includes("./Equal.js"), texts]).toEqual([true, 0])
  })

  it.each([
    ["one more import", `${text}\nimport "../../../own.js"\n`],
    ["another sign in a comment", text.replace("/**", "/*!")],
  ])("a file with %s is read, though its name is the same", (what, changed) => {
    expect(changed).not.toBe(text)
    const whole = reads(`/changed/${what}/Option.js`, changed)
    expect(whole.texts).toBe(1)
    expect(whole.names.includes("../../../own.js")).toBe(what === "one more import")
  })
})
