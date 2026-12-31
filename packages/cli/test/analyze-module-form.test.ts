import { chmodSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { expect, it } from "vitest"
import { removeScratch, runCli, tempDir } from "./support/verify-run.ts"

/* T-P6-627: `analyze` replays a counterexample in the program that the user runs. Node loads this project only as the output of its compiler: the import has
 * no ending. */

removeScratch()

const FILES = {
  "package.json": "{}\n",
  "tsconfig.json": JSON.stringify({ compilerOptions: { strict: true, noEmit: true, target: "es2024", module: "commonjs", moduleResolution: "bundler", types: [], generateTrace: "trace" } }),
  // Not compiled: it has a declaration.
  "src/plain.d.ts": "export declare const plain: number\n",
  "src/plain.js": "exports.plain = 1\n",
  "src/one.ts": "export const one: number = 1\n",
  "src/input.ts": `import { one } from "./one"\nimport { plain } from "./plain.js"\nexport const both = (): number => one + plain\nexport const shown = (): number => one\n//@ ensures __result === n\nexport function wrong(n: number): number {\n  return n + 1\n}\n`,
  "src/spend.ts": `import { one } from "./one"\nexport const shown = (): number => one\nexport class Money {\n  readonly n: number\n  constructor(n: number) {\n    this.n = n\n  }\n}\n//@ ensures __result <= 3\nexport function spend(y: Money): number {\n  return y.n\n}\n`,
}

const wrongOf = (compiler: Readonly<Record<string, string>>): { readonly verdict: string; readonly made: string; readonly said: string; readonly sourcesRan?: { readonly why: string; readonly files: readonly string[] }; readonly files: readonly string[] } => {
  const dir = tempDir("tsl-analyze-form-")
  for (const [name, text] of Object.entries({ ...FILES, ...compiler })) {
    mkdirSync(dirname(join(dir, name)), { recursive: true })
    writeFileSync(join(dir, name), text)
    if (name.endsWith("/tsc")) chmodSync(join(dir, name), 0o755)
  }
  const out = join(dir, "a.json")
  const run = runCli(["analyze", "--project", join(dir, "tsconfig.json"), "--lean-replay", "off", "--out", out])
  const { functions, sourcesRan } = JSON.parse(readFileSync(out, "utf8")) as { readonly sourcesRan?: { readonly why: string; readonly files: readonly string[] }; readonly functions: readonly { readonly fn: string; readonly verdict: string; readonly made?: readonly { readonly call?: string }[] }[] }
  const spent = functions.filter((r) => r.fn === "spend")
  return { made: spent.map((r) => `${r.verdict} ${r.made?.[0]?.call?.replace(/\(.*/, "") ?? ""}`).join(), verdict: functions.filter((r) => r.fn === "wrong").map((r) => r.verdict).join(), said: run.stderr, files: readdirSync(dir).sort(), ...(sourcesRan === undefined ? {} : { sourcesRan }) }
}

it("a counterexample of a CommonJS project is replayed in the output of its compiler", { timeout: 300_000 }, () => {
  const { verdict, made, said, files, sourcesRan } = wrongOf({})
  expect(verdict, said).toContain("REFUTED")
  // The constructor is that of the output too: the source of its file does not load.
  expect(made, said).toContain("REFUTED new Money")
  expect(said).not.toContain("was not compiled")
  expect(sourcesRan).toBeUndefined()
  // The compiler wrote nothing into the project.
  expect(files).toEqual(["a.json", "a.timings.json", "package.json", "src", "tsconfig.json"])
})
it("where the compiler writes nothing, Node runs the sources, and the run says so", { timeout: 300_000 }, () => {
  const { verdict, said, sourcesRan } = wrongOf({ "node_modules/.bin/tsc": "#!/bin/sh\necho 'Version 5.4.2'\n" })
  expect(verdict).not.toContain("REFUTED")
  expect(sourcesRan).toEqual({ why: expect.stringMatching(/^the project was not compiled to CommonJS: .*tsc does not say the files of .*tsconfig\.json: Version 5\.4\.2$/), files: ["src/input.ts", "src/one.ts", "src/spend.ts"] })
  expect(said).toContain(`${sourcesRan!.why}; Node runs its sources as ES modules`)
})
