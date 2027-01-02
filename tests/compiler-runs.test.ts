import { execFileSync } from "node:child_process"
import { readFileSync } from "node:fs"
import path from "node:path"
import { expect, it } from "vitest"

/* T-P6-867: the compiler does what the tsconfig of a project says, so a run on a project of the user writes into it unless the options are taken away. Who starts it asks
 * `packages/front/src/compiler-runs.ts` for the command. Everybody else would have to name the program, and each place that does stands here. */

const ROOT = path.resolve(import.meta.dirname, "..")

/** The ways to name the program of the compiler: its path, in one text or in parts, its package, and as a command. */
const NAMES = [
  /\.bin(?:\/|["'`]\s*,\s*["'`])tsc\b/,
  /\bbin(?:\/|["'`]\s*,\s*["'`])tsc\b/,
  /\blib\/tsc\b/,
  /@typescript\/typescript-/,
  /\bgetExePath\b/,
  /\bcompilerProgram\b/,
  /\bcompiler-program\b/,
  /\b(?:spawn|spawnSync|exec|execSync|execFile|execFileSync|fork)\(\s*["'`](?:npx |pnpm exec )?tsc\b/,
  /\b(?:npx|pnpm exec|pnpm dlx|yarn|bunx)(?:\s+-\S+)*\s+tsc\b/,
  /["'`]tsc["'`]/,
]

/** Each file that does, and why it may. */
const MAY: Readonly<Record<string, string>> = {
  "packages/front/src/tsapi/compiler-program.ts": "finds the program",
  "packages/front/src/compiler-runs.ts": "makes every command",
  "scripts/check-fixture-types.mjs": "the types of our own fixtures",
  "scripts/check-test-types.mjs": "the types of our own tests",
  "scripts/dpg1-pack.mjs": "asks only for the version",
  "scripts/lib/step-record.mjs": "names the file as an input of a step, and starts nothing",
  "scripts/ts-canary.sh": "the types of our own packages",
}

/** Without its comments, as far as a line shows them. */
const codeOf = (text: string): string => text.replace(/^\s*(?:\/?\*|\/\/|#).*$/gm, "")
const naming = (sources: Iterable<readonly [file: string, text: string]>): readonly string[] => [...sources].filter(([, text]) => NAMES.some((name) => name.test(codeOf(text)))).map(([file]) => file).sort()

const SOURCES = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "packages", "scripts"], { cwd: ROOT, encoding: "utf8" })
  .split("\n")
  .filter((file) => /\.(?:[cm]?[jt]s|sh)$/.test(file) && (file.startsWith("scripts/") || /^packages\/[^/]+\/src\//.test(file)))

it("nobody starts the compiler but through `compiler-runs.ts`, and the places that start it on projects of our own are these", () => {
  expect(SOURCES.length).toBeGreaterThan(300)
  // A new name here: take the command from `compilerRun`. Only a run on a project of our own may stand in the list.
  expect(naming(SOURCES.map((file) => [file, readFileSync(path.join(ROOT, file), "utf8")]))).toEqual(Object.keys(MAY).sort())
})

it.each([
  'spawnSync(path.join(root, "node_modules/.bin/tsc"), ["-p", tsconfig])',
  'spawnSync(path.join(root, "node_modules", ".bin", "tsc"), ["-p", tsconfig])',
  'execFile(process.execPath, [join(typescript, "bin/tsc"), "-p", tsconfig])',
  'import { compilerProgram } from "@ts-lean/front"',
  'spawnSync("npx", ["tsc", "-p", tsconfig])',
  'execSync(`npx --no-install tsc -p ${tsconfig}`)',
  'execSync("tsc -p " + tsconfig)',
  'require(`@typescript/typescript-${platform}-${arch}/package.json`)',
])("a run that goes around it is found: %s", (text) => {
  expect(naming([["a.ts", `const a = 1\n${text}\n`]])).toEqual(["a.ts"])
})

it("the functions of ts-lean for it, a message that names the command and a comment are none", () => {
  expect(naming([["a.ts", 'spawnSync(compilerRun({ for: "errors", tsconfig }).program)\n'], ["b.ts", "const hint = `Build the referenced projects first: tsc -b ${project}`\n"], ["c.ts", '/** As `npx tsc` says. */\n// spawnSync("tsc")\n']])).toEqual([])
})
