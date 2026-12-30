import { chmodSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { expect, it } from "vitest"
import { removeScratch, runCli, tempDir } from "./support/verify-run.ts"

/* T-P6-627: `analyze` replays a counterexample in the program that the user runs. Node loads this project only as the output of its compiler: the import has
 * no ending. */

removeScratch()

const FILES = {
  "package.json": "{}\n",
  "tsconfig.json": JSON.stringify({ compilerOptions: { strict: true, noEmit: true, target: "es2024", module: "commonjs", moduleResolution: "bundler", types: [] }, include: ["src/**/*.ts"] }),
  "src/one.ts": "export const one: number = 1\n",
  "src/input.ts": `import { one } from "./one"\nexport const shown = (): number => one\n//@ ensures __result === n\nexport function wrong(n: number): number {\n  return n + 1\n}\n`,
}

const wrongOf = (compiler: Readonly<Record<string, string>>): { readonly verdict: string; readonly said: string } => {
  const dir = tempDir("tsl-analyze-form-")
  for (const [name, text] of Object.entries({ ...FILES, ...compiler })) {
    mkdirSync(dirname(join(dir, name)), { recursive: true })
    writeFileSync(join(dir, name), text)
    if (name.endsWith("/tsc")) chmodSync(join(dir, name), 0o755)
  }
  const out = join(dir, "a.json")
  const run = runCli(["analyze", "--project", join(dir, "tsconfig.json"), "--lean-replay", "off", "--out", out])
  const { functions } = JSON.parse(readFileSync(out, "utf8")) as { readonly functions: readonly { readonly fn: string; readonly verdict: string }[] }
  return { verdict: functions.filter((r) => r.fn === "wrong").map((r) => r.verdict).join(), said: run.stderr }
}

it("a counterexample of a CommonJS project is replayed in the output of its compiler", { timeout: 300_000 }, () => {
  const { verdict, said } = wrongOf({})
  expect(verdict, said).toContain("REFUTED")
  expect(said).not.toContain("was not compiled")
})
it("where the compiler writes nothing, Node runs the sources, and the run says so", { timeout: 300_000 }, () => {
  const { verdict, said } = wrongOf({ "node_modules/.bin/tsc": "#!/bin/sh\necho 'Version 5.4.2'\n" })
  expect(verdict).not.toContain("REFUTED")
  expect(said).toContain("the project was not compiled to CommonJS: src/input.ts has no output; Node runs its sources as ES modules")
})
