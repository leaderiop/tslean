import { readFileSync } from "node:fs"
import path from "node:path"
import { expect, it } from "vitest"

import { outputOf } from "./support/run-command.mjs"

/* T-P6-867: what runs code of the program, or of its packages, gets nothing from who started ts-lean. A file that `--require` loads first also runs in each worker, and what
 * it changes there would count as the program's. This list has every place that loads code by a name that it is given, or starts a Node (EL-COMP-009 §8.3, the table). */

const ROOT = path.resolve(import.meta.dirname, "..")

interface Place {
  /** The lines of the file that do it. One more: say here what it runs. */
  readonly lines: number
  readonly runs: string
  /** Of a place that runs the code of somebody else: the test that shows its clean start, by its file and a part of its title. Without one it has none yet, and `runs` names the task. */
  readonly shown?: readonly [file: string, title: string]
}

const THEIRS: Readonly<Record<string, Place>> = {
  "packages/drt/src/tsrunner.ts": { lines: 5, runs: "the program, in a worker", shown: ["packages/drt/test/one-throw.test.ts", "changes nothing in the program that is compared"] },
  "packages/drt/src/effect.ts": { lines: 2, runs: "the program's copy of Effect, in the worker of tsrunner.ts", shown: ["packages/drt/test/one-throw.test.ts", "changes nothing in the program that is compared"] },
  "packages/cli/src/pipeline/own-calls.ts": { lines: 4, runs: "the tests of the program, in a Node of its own", shown: ["packages/cli/test/libraries-against-node.test.ts", "the calls of a test are those without the files"] },
  "packages/cli/src/pipeline/emitted-form.ts": { lines: 1, runs: "the compiler that the project has", shown: ["packages/cli/test/emitted-form.test.ts", "is not loaded by the compiler of the project"] },
  "packages/front/src/node-reads.ts": { lines: 2, runs: "nothing of the program: node-reads-child.ts, which reads its text, in a thread and in a Node of its own", shown: ["packages/front/test/node-reads.test.ts", "has options for Node of its own"] },
  "packages/front/src/node-reads-child.ts": { lines: 2, runs: "nothing of the program: it makes a module of the text and never runs it", shown: ["packages/front/test/node-reads.test.ts", "has options for Node of its own"] },
  "packages/drt/src/schema.ts": { lines: 1, runs: "nothing of the program: it starts schema-thread.ts", shown: ["packages/drt/test/schema.test.ts", "gets nothing from who started ts-lean"] },
  "packages/drt/src/schema-thread.ts": { lines: 1, runs: "the module of a schema and its checks, in a worker of its own", shown: ["packages/drt/test/schema.test.ts", "gets nothing from who started ts-lean"] },
}
const OURS: Readonly<Record<string, Place>> = {
  "packages/cli/src/main.ts": { lines: 1, runs: "a command of ts-lean" },
  "packages/cli/src/commands/drt.ts": { lines: 1, runs: "ts-lean itself, for a part of the cases" },
  "packages/cli/src/commands/analyze.ts": { lines: 1, runs: "the oracle that `--oracle` names" },
  "packages/drt/src/left-threads.ts": { lines: 2, runs: "one `process.exit`" },
  "packages/drt/src/zones.ts": { lines: 3, runs: "its own table of a time zone" },
  "packages/front/src/registry/index.ts": { lines: 1, runs: "the registry" },
  "packages/front/src/tsapi/compiler-program.ts": { lines: 3, runs: "nothing: it finds our compiler" },
  "packages/front/src/lower/loads-the-project.ts": { lines: 1, runs: "nothing: a list of names" },
  "packages/front/src/lower/module-init.ts": { lines: 1, runs: "nothing: the words of a message" },
  "packages/front/src/lower/node-exports.ts": { lines: 1, runs: "nothing: a list of names" },
  "packages/front/src/lower/node-global-members.ts": { lines: 1, runs: "nothing: a list of names" },
  "packages/smt/src/z3-instance.ts": { lines: 2, runs: "nothing: it finds a file of z3" },
}

/** The ways to run what is not written at the place. */
const WAYS = [
  /\bimport\((?!\s*["'][^"']*["']\s*\))/,
  /\brequire\((?!["'])/,
  /\bcreateRequire\b/,
  /\bnew Worker\(/,
  /\bexecPath\b/,
  /\bnode:vm\b/,
  /\bnew Function\(/,
  /(?<![.\w"'`])eval\(/,
  /\bcompilerOf\(/,
  /\bspawn\w*\(\s*["'`]node\b/,
]
const linesOf = (text: string): number => text.split("\n").filter((line) => !/^\s*(?:\/?\*|\/\/)/.test(line) && WAYS.some((way) => way.test(line))).length

it("every place that runs code which it is given is known, and says whose code that is", () => {
  const sources = outputOf("git", ["ls-files", "--cached", "--others", "--exclude-standard", "packages"], { cwd: ROOT }).split("\n").filter((file) => /^packages\/[^/]+\/src\/.*\.ts$/.test(file) && !file.endsWith(".d.ts"))
  expect(sources.length).toBeGreaterThan(300)
  const found = sources.flatMap((file) => { const lines = linesOf(readFileSync(path.join(ROOT, file), "utf8")); return lines === 0 ? [] : [[file, lines] as const] })
  // A new place: give what it runs the environment of `withoutNodeOptions` and fixed options, show it by a test, and name both here and in the table of EL-COMP-009.
  expect(Object.fromEntries(found)).toEqual(Object.fromEntries(Object.entries({ ...THEIRS, ...OURS }).map(([file, { lines }]) => [file, lines])))
})

it("each place that runs the code of somebody else has a test of its clean start, or the task that gives it one, and stands in the table of the spec", () => {
  const spec = readFileSync(path.join(ROOT, "spec/components/009-drt-encoding.md"), "utf8")
  for (const [file, { shown, runs }] of Object.entries(THEIRS)) {
    if (shown === undefined) expect(runs, file).toMatch(/T-P6-\d+$/)
    else expect(readFileSync(path.join(ROOT, shown[0]), "utf8"), file).toContain(shown[1])
    expect(spec, file).toContain(`\`${file}\``)
  }
})

it.each([
  "const m = await import(pathToFileURL(file).href)",
  "const m = await import(`./${name}.ts`)",
  "const w = new Worker(SOURCE, { eval: true })",
  "spawnSync(process.execPath, [file])",
  'execFile("x", [host.execPath, file])',
  'spawn("node", [file])',
  "createRequire(file)(name)",
  'import { runInThisContext } from "node:vm"',
  "const f = new Function(text)",
  "const v = eval(text)",
])("a new place is found: %s", (line) => {
  expect(linesOf(`const a = 1\n${line}\n`)).toBe(1)
})

it("a module that is named at the place, a type and a comment are none", () => {
  expect(linesOf('const m = await import("@ts-lean/front")\nconst fs = require("node:fs")\n// new Worker(x)\n/** `eval(x)` */\n')).toBe(0)
})
