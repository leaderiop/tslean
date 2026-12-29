import { existsSync, globSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { expect, it } from "vitest"

/** T-P6-566: the type checker believes a hand-written `.d.mts`, and nothing else compares it with the script beside it. A name that only the types
 * have is `undefined` in the test that imports it. Names, not types: a wrong type of a parameter is not seen here. */

/** The names that a file exports as values, those of `export * from` a file beside it too. */
function exported(file: string): readonly string[] {
  const text = readFileSync(file, "utf8").replace(/^\s*\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, "")
  const declared = [...text.matchAll(/^export (?:declare )?(?:async )?(?:const|let|function\*?|class) +([\w$]+)/gm)].map(([, name]) => name!)
  const listed = [...text.matchAll(/^export \{([^}]*)\}/gm)].flatMap(([, names]) => names!.split(",").map((one) => one.trim()).filter((one) => one !== "" && !one.startsWith("type ")).map((one) => one.split(" as ").at(-1)!.trim()))
  const starred = [...text.matchAll(/^export \* from "(\.[^"]+)"/gm)].flatMap(([, from]) => exported(path.join(path.dirname(file), from!)))
  return [...declared, ...listed, ...starred]
}
/** What the types of a script name and the script does not export. */
const invented = (types: string): readonly string[] => {
  const script = types.replace(/\.d\.mts$/, ".mjs")
  const has = new Set(existsSync(script) ? exported(script) : [])
  return exported(types).filter((name) => !has.has(name)).map((name) => `${types}: ${name}`)
}

it("the types of each script name only what it exports", () => {
  const all = globSync(["scripts/**/*.d.mts", "tests/**/*.d.mts"])
  expect(all).toContain("scripts/check-assumptions.d.mts")
  for (const types of all) expect(exported(types).length, types).toBeGreaterThan(0)
  expect(all.flatMap(invented)).toEqual([])
})

it("a name that the script does not export is told, however the script writes its exports", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "tsl-script-types-"))
  try {
    const of = (script: string): readonly string[] => {
      writeFileSync(path.join(dir, "beside.mjs"), "export const far = 1\n")
      writeFileSync(path.join(dir, "a.mjs"), script)
      writeFileSync(path.join(dir, "a.d.mts"), "export interface Shape { readonly a: 1 }\nexport function f(): void\nexport const c: 1\nexport const far: 1\n")
      return invented(path.join(dir, "a.d.mts")).map((one) => one.split(": ").at(-1)!)
    }
    expect(of('export async function f() {}\nconst x = 1\nexport { x as c }\nexport * from "./beside.mjs"\n')).toEqual([])
    expect(of("function f() {}\n// export const c = 1\nexport const far = 1\n")).toEqual(["f", "c"])
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
