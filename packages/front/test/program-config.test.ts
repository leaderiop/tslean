import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { withProject } from "../src/project.ts"
import { programConfig } from "./support/program-config.ts"

/* T-P6-477: the small programs of the tests leave out the check of TypeScript's own declaration files, and nothing else. */

const scratch = mkdtempSync(join(tmpdir(), "tslean-program-config-"))
afterAll(() => rmSync(scratch, { recursive: true, force: true }))

const OPTIONS = { target: "es2024", strict: true, noEmit: true, module: "esnext", moduleResolution: "bundler", types: [] }
let made = 0
/** The errors of a program, with the check of the library or without it. */
const errors = (files: Readonly<Record<string, string>>, skipDefaultLibCheck: boolean): readonly string[] => {
  const root = join(scratch, String(made++))
  mkdirSync(root)
  writeFileSync(join(root, "tsconfig.json"), programConfig({ compilerOptions: { ...OPTIONS, ...(skipDefaultLibCheck ? {} : { skipDefaultLibCheck }) }, include: ["*.ts"] }))
  for (const [name, text] of Object.entries(files)) writeFileSync(join(root, name), text)
  return withProject({ repoRoot: root, tsconfig: "tsconfig.json" }, (project) => {
    expect(project.options.skipDefaultLibCheck).toBe(skipDefaultLibCheck)
    return project.errors.map((error) => `${error.span.file}:${error.span.line} ${error.message}`)
  })
}

describe("what a small program is still checked for", () => {
  it("the library itself has no error: the full check, `lib.dom.d.ts` included", () => {
    expect(errors({ "a.ts": "export const x: number = document.title.length\n" }, false)).toEqual([])
  })

  it.each([
    ["a declaration file of its own", { "a.ts": "export const x = 1\n", "own.d.ts": "interface A { x: number }\ninterface B extends A { x: string }\n" }, "TS2430"],
    ["a wrong merge with an interface of the library", { "a.ts": "export {}\ndeclare global { interface Array<T> { length: string } }\n" }, "TS2717"],
    ["a global of the library declared again", { "a.ts": "declare const name: number\n" }, "TS2451"],
    ["other type parameters than the library's", { "a.ts": "interface Map<K> { z: K }\n" }, "TS2428"],
    ["a class of the library whose member it breaks", { "a.ts": "export {}\ndeclare global { interface Error { name: number } }\n" }, "TS2717"],
  ])("%s: the same errors as with the full check", (_, files, code) => {
    const full = errors(files, false)
    expect(full.join("\n")).toContain(code)
    expect(errors(files, true)).toEqual(full)
  })
})

/** The files that write a configuration without the helper, or name one of the two options, each with its reason. */
const OWN_CONFIG: Readonly<Record<string, string>> = {
  "compiler-options.test.ts": "it tests the options themselves, `skipLibCheck` among them",
  "front-hygiene.test.ts": "its program loads the declarations of the `typescript` package, which have errors of their own",
  "program-config.test.ts": "it tests the helper",
  "support/program-config.ts": "the helper",
  "support/specs-fixture.ts": "a committed fixture with one more file",
  "write.test.ts": "a TSIR document, no configuration",
}
/** The text without its calls of `programConfig`. */
function withoutHelper(text: string): string {
  let out = text
  for (let at = out.indexOf("programConfig("); at >= 0; at = out.indexOf("programConfig(")) {
    let depth = 0
    let end = at + "programConfig".length
    for (; end < out.length; end++) if (out[end] === "(") depth++
      else if (out[end] === ")" && --depth === 0) break
    out = out.slice(0, at) + out.slice(end + 1)
  }
  return out
}
/** Does a test write a configuration by itself, or name one of the two options? Outside the calls of the helper, `compilerOptions` may be a
 * variable, a member that is read, a type, part of a TSIR document, or the name of TypeScript's declaration file; else it is written. One that only extends another has the options of
 * that one. NOT SEEN: a configuration that names no `compilerOptions` (one read from a file and changed, say) and is written through a
 * variable, or to a file whose name is not `tsconfig….json`. */
const writesItsOwn = (text: string): boolean =>
  /\bskip(?:Default)?LibCheck\b/.test(text) ||
  [
    /(?<!\.|\b(?:const|let)\s)\bcompilerOptions\b(?!\s*:\s*(?:object|Readonly<|Record<)|: \{\}, typescriptVersion|\.d\.ts\b)/,
    /tsconfig[\w.]*\.json["'`]?\)?\s*[,:]\s*(?:`\$\{)?JSON\.stringify\((?!\{ extends: )/,
    /writeFileSync\(tsconfig\w*,\s*(?:`\$\{)?JSON\.stringify\(/,
  ].some((form) => form.test(withoutHelper(text)))

describe("a test of the front end that writes a `tsconfig.json` uses `programConfig`", () => {
  it.each([
    'writeFileSync(join(dir, "tsconfig.json"), JSON.stringify({ compilerOptions: { strict: true } }))',
    'const TSCONFIG = JSON.stringify({\n  include: ["a.ts"],\n  compilerOptions: { strict: true },\n})',
    'writeFileSync(join(dir, "tsconfig.json"), JSON.stringify(options))',
    "writeFileSync(tsconfigPath, `${JSON.stringify(options)}`)",
    "const TEXT = '{ \"compilerOptions\": {} }'",
    'const config = { compilerOptions: { strict: true } }\nconst text = JSON.stringify(config)\nwriteFileSync(join(dir, "tsconfig.json"), text)',
    'JSON.stringify({ references: [{ path: "x" }], compilerOptions: { strict: true } })',
    'JSON.stringify({ watchOptions: {}, compilerOptions })',
    '`{ "include": ["a.ts"], "compilerOptions": { "strict": true } }`',
    'const CONFIG = "project.json"\nwriteFileSync(join(dir, CONFIG), json({ compilerOptions: { strict: true } }))',
    'writeFileSync(join(dir, "jsconfig.json"), JSON.stringify({ "compilerOptions": { checkJs: true } }))',
    // The helper once, and another configuration by hand.
    'write(programConfig({ compilerOptions: { lib: lib(1) } }))\nwrite(JSON.stringify({ compilerOptions: {} }))',
    "programConfig({ compilerOptions: { skipLibCheck: true } })",
  ])("the guard sees %s", (text) => {
    expect(writesItsOwn(text)).toBe(true)
  })

  it.each([
    'writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { strict: true } }))',
    '"app/tsconfig.json": JSON.stringify({ extends: "../tsconfig.base.json", include: ["a.ts"] })',
    'const compilerOptions = { strict: true }\nconst text = programConfig({ include: ["a.ts"], compilerOptions })\nexpect(read.compilerOptions).toEqual({})',
    'function project(source: string, compilerOptions: Record<string, unknown>): string { return programConfig({ compilerOptions: { ...compilerOptions } }) }',
    'const program = { project: { tsconfig: "t", compilerOptions: {}, typescriptVersion: "7" }, modules: [] }',
    'readFileSync(join(typescript, "dist/api/compilerOptions.d.ts"), "utf8")',
    'extractProgram(${JSON.stringify(join(dir, "tsconfig.json"))}, { repoRoot: ${JSON.stringify(dir)} })',
  ])("the guard lets pass %s", (text) => {
    expect(writesItsOwn(text)).toBe(false)
  })

  it("every file does, but those that say why not", () => {
    const filesOf = (dir: string): readonly string[] =>
      readdirSync(join(import.meta.dirname, dir), { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? (entry.name === "fixtures" ? [] : filesOf(`${dir}${entry.name}/`)) : entry.name.endsWith(".ts") ? [`${dir}${entry.name}`] : []))
    const own = filesOf("").filter((name) => writesItsOwn(readFileSync(join(import.meta.dirname, name), "utf8")))
    expect(own.length).toBeLessThan(filesOf("").length)
    expect([...own].sort(), "write it with `programConfig` (support/program-config.ts), or say here why not").toEqual(Object.keys(OWN_CONFIG).sort())
  })
})
