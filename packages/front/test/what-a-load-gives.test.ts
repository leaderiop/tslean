import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

import { afterAll, describe, expect, it } from "vitest"
import { extractProgram } from "../src/extract.ts"
import { firstAwait, saidIn } from "../src/lower/loads-the-project.ts"
import { WORK } from "../src/node-file.ts"
import { withProject } from "../src/project.ts"
import { outputOf, runCommand } from "../../../tests/support/run-command.mjs"
import { programConfig } from "./support/program-config.ts"

type Files = Readonly<Record<string, string>>
const scratch: string[] = []
afterAll(() => {
  for (const dir of scratch) rmSync(dir, { recursive: true, force: true })
})
const TSC = fileURLToPath(new URL("../../../node_modules/typescript/bin/tsc", import.meta.url))

const says = (code: string): boolean => outputOf(process.execPath, ["--no-warnings", "--input-type=module", "-e", code]).trim() === "true"
/** What this engine does, asked and not taken from its version: Node 26 does both, Node 22 neither. What ts-lean answers holds for each of them. */
const ENGINE = {
  /** An ES module sees the exports object of a CommonJS file under this name too, so an `export *` of the file hands it on, and a `require` of that module gives it. */
  givesTheWhole: says(`import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
const dir = mkdtempSync(${JSON.stringify(join(tmpdir(), "tsl-engine-"))})
writeFileSync(dir + "/k.cjs", "exports.rate = 2")
console.log("module.exports" in await import(dir + "/k.cjs"))
rmSync(dir, { recursive: true })`),
  readsUsing: says('let reads = true\ntry { new Function("{ using x = null }") } catch { reads = false }\nconsole.log(reads)'),
}

/** `total(1)` in Node, or the code of the error with which the loading ends. `says`: what the refusal of `total` says. */
type Row = readonly [name: string, files: Files, inNode: string, says?: string]
const total = (value: string): string => `export const total = (n: number): number => ${value}\n`
const RATE = `import { rate } from "./m.mjs"\n${total("n + rate")}`
const DEFAULT = `import d from "./m.mjs"\n${total("Math.max(n, d)")}`
const WHOLE = 'export const rate = 2\nconst whole = { rate: 7 }\nexport { whole as "module.exports" }\n'
const marked = (mark: string): string => `const d = 5\nexport { d as default }\n${mark}\n`
const WAITS = "export const rate = 2\nawait 0\n"
const NEVER = "ERR_REQUIRE_ASYNC_MODULE"
const AWAIT = "always fails, for an `await` runs while that module loads"
const CYCLE = "Node refuses such a cycle"
const dep = (code: string, more: Files = {}): Files => ({ "node_modules/dep/package.json": '{ "name": "dep", "type": "module", "main": "./i.js", "types": "./i.d.ts" }', "node_modules/dep/i.d.ts": "export declare const rate: number\n", "node_modules/dep/i.js": code, ...more })
const COMMONJS: Files = { "node_modules/dep/package.json": '{ "name": "dep", "main": "./i.js", "types": "./i.d.ts" }' }
const PACKAGE = `import { rate } from "dep"\nexport const two = (): number => rate\n${total("n + 2")}`

/** A CommonJS package with this line, where `w.mjs` waits. */
const lineOf = (line: string): Files => ({ ...dep(`exports.rate = 2;\n${line}\n`, { ...COMMONJS, "node_modules/dep/w.mjs": "await 0\n" }), "main.ts": PACKAGE })
const ASKS = '{ require("./w.mjs") }'

/** `main.ts` is CommonJS, `main.mts` and each `.mts` an ES module. */
const WRONG: readonly Row[] = [
  ["the export with the name of the whole", { "m.mts": WHOLE, "main.ts": RATE }, "8", 'gives the value that it exports as "module.exports" (m.mts:3:10)'],
  ["the module as one value", { "m.mts": WHOLE, "main.ts": `import * as m from "./m.mjs"\n${total("n + m.rate")}` }, "8", '"module.exports" (m.mts:3:10)'],
  ["`import =`", { "m.mts": WHOLE, "main.ts": `import m = require("./m.mjs")\n${total("n + m.rate")}` }, "8", '"module.exports" (m.mts:3:10)'],
  ["`import =` in an ES module", { "m.mts": WHOLE, "main.mts": `import m = require("./m.mjs")\n${total("n + m.rate")}` }, "8", '"module.exports" (m.mts:3:10)'],
  ["behind an `export *`", { "n.mts": WHOLE, "m.mts": 'export * from "./n.mjs"\n', "main.ts": RATE }, "8", '"module.exports" (n.mts:3:10)'],
  ["handed on by a CommonJS file", { "m.mts": WHOLE, "k.ts": 'export { rate } from "./m.mjs"\n', "main.ts": `import { rate } from "./k.js"\n${total("n + rate")}` }, "8", "(k.ts:1:22)"],
  ["an `export *` of a CommonJS file", { "k.cts": "export const rate = 2\n", "m.mts": 'export * from "./k.cjs"\nexport const own = 1\n', "main.ts": `import { own } from "./m.mjs"\n${total("n + own")}` }, ENGINE.givesTheWhole ? "NaN" : "2", "hands on all names of code that can be a CommonJS file (m.mts:1:15)"],
  ["an `export *` of a package", { ...dep("exports.rate = 2\n", { "node_modules/dep/package.json": '{ "name": "dep", "main": "./i.js", "types": "./i.d.ts" }' }), "m.mts": 'export * from "dep"\nexport const own = 1\n', "main.ts": `import { own } from "./m.mjs"\n${total("n + own")}` }, ENGINE.givesTheWhole ? "NaN" : "2", "hands on all names of code that can be a CommonJS file (m.mts:1:15)"],
  ["a mark of its own", { "m.mts": marked("export const __esModule = false"), "main.ts": DEFAULT }, "NaN", "exports `__esModule` itself (m.mts:3:14)"],
  ["a mark in a pattern", { "m.mts": marked("export const { a: [__esModule] } = { a: [0] }"), "main.ts": DEFAULT }, "NaN", "(m.mts:3:20)"],
  ["a mark under another name", { "m.mts": marked("const no = false\nexport { no as __esModule }"), "main.ts": DEFAULT }, "NaN", "(m.mts:4:10)"],
  ["a mark behind an `export *`", { "n.mts": "export const __esModule = false\n", "m.mts": marked('export * from "./n.mjs"'), "main.ts": DEFAULT }, "NaN", "(n.mts:1:14)"],
  ["a mark, and the default by its name", { "m.mts": marked("export const __esModule = false"), "main.ts": `import { default as d } from "./m.mjs"\n${total("Math.max(n, d)")}` }, "NaN", "`__esModule`"],
  ["a mark, and the default handed on", { "m.mts": marked("export const __esModule = false"), "k.ts": 'export { default as d } from "./m.mjs"\n', "main.ts": `import { d } from "./k.js"\n${total("Math.max(n, d)")}` }, "NaN", "(k.ts:1:30)"],
  ["an `await`", { "m.mts": WAITS, "main.ts": RATE }, NEVER, `${AWAIT} (m.mts:2:1)`],
  ["an `await` in a module behind", { "n.mts": "export const q = 2\nawait 0\n", "m.mts": 'import "./n.mjs"\nexport const rate = 2\n', "main.ts": RATE }, NEVER, `${AWAIT} (n.mts:2:1)`],
  ["two of them", { "m.mts": "export const rate = 2\nawait 0\nawait 1\n", "main.ts": RATE }, NEVER, `${AWAIT} (m.mts:2:1)`],
  ["`for await`", { "m.mts": "export const rate = 2\nfor await (const x of [] as number[]) void x\n", "main.ts": RATE }, NEVER, `${AWAIT} (m.mts:2:1)`],
  ["`await using`", { "m.mts": "export const rate = 2\nawait using x = null\n", "main.ts": RATE }, NEVER, `${AWAIT} (m.mts:2:1)`],
  ["an import of no name", { "m.mts": WAITS, "main.ts": `import "./m.mjs"\n${total("n")}` }, NEVER, AWAIT],
  ["a CommonJS file that an ES module loads", { "m.mts": WAITS, "k.cts": 'import { rate } from "./m.mjs"\nexport const q = (): number => rate\n', "main.mts": `import { q } from "./k.cjs"\n${total("n + q()")}` }, NEVER, "(k.cts:1:22)"],
  ...['class A { [await "k"]() { return 1 } }', 'const o = { [await "k"]() { return 1 } }', 'const o = { get [await "k"]() { return 1 } }', 'class A { static [await "k"] = 1 }', "class A extends (await Promise.resolve(Object)) {}"].map(
    (code): Row => [`an \`await\` in \`${code}\``, { "m.mts": `export const rate = 2\nexport ${code}\n`, "main.ts": RATE }, NEVER, AWAIT]),
  ["a call of `require`", { "m.mts": WAITS, "main.ts": `declare function require(name: string): unknown\nrequire("./m.mjs")\n${total("n")}` }, NEVER, `(main.ts:2:9) ${AWAIT}`],
  ["a call of `require` in a computed name", { "m.mts": WAITS, "main.ts": `declare function require(name: string): { rate: number }\nexport const o = { [require("./m.mjs").rate]() { return 1 } }\n${total("n")}` }, NEVER, AWAIT],
  ["a cycle", { "m.mts": 'import { b } from "./main.js"\nexport const rate = 2\nexport const z = (): number => b\n', "main.ts": `${RATE}export const b = 2\n` }, "ERR_REQUIRE_CYCLE_MODULE", CYCLE],
  ["a cycle that starts at the ES module", { "k.cts": 'import { a } from "./main.mjs"\nexport const b = (): number => a\n', "main.mts": `import { b } from "./k.cjs"\nexport const a = 1\n${total("n + b()")}` }, "ERR_REQUIRE_CYCLE_MODULE", CYCLE],
  ["the place is the file that asks, behind an `import =`", { "n.mts": WAITS, "m.mts": 'import n = require("./n.mjs")\nexport const rate = 2\nexport const other = (): number => n.rate\n', "main.ts": RATE }, NEVER, "(m.mts:1:20) always fails"],
  ["the place is the file that asks, behind a CommonJS file", { "n.mts": WAITS, "k.cts": 'import { rate } from "./n.mjs"\nexport const q = (): number => rate\n', "m.mts": 'import { q } from "./k.cjs"\nexport const rate = 2\nexport const other = (): number => q()\n', "main.ts": RATE }, NEVER, "(k.cts:1:22) always fails"],
  ["a package that waits", { ...dep("export const rate = 2\nawait 0\n"), "main.ts": PACKAGE }, NEVER, `${AWAIT} (node_modules/dep/i.js:2:1)`],
  ["a package that waits in a file behind", { ...dep('export { rate } from "./more.js"\n', { "node_modules/dep/more.js": "export const rate = await 2\n" }), "main.ts": PACKAGE }, NEVER, `${AWAIT} (node_modules/dep/more.js:1:21)`],
  ["a package that does not say its kind, and waits", { ...dep("export const rate = await 2\n", COMMONJS), "main.ts": PACKAGE }, NEVER, `${AWAIT} (node_modules/dep/i.js:1:21)`],
  ["a package that waits behind an ES module of the project", { ...dep("export const rate = 2\nawait 0\n"), "m.mts": 'import "dep"\nexport const rate = 2\n', "main.ts": RATE }, NEVER, `${AWAIT} (node_modules/dep/i.js:2:1)`],
  ["a CommonJS package that asks for an ES module which waits", { ...dep('exports.rate = require("./w.mjs").rate\n', { ...COMMONJS, "node_modules/dep/w.mjs": "export const rate = await 2\n" }), "main.ts": PACKAGE }, NEVER, "(node_modules/dep/w.mjs:1:21)"],
  ["the same, asked by an ES module", { ...dep('exports.rate = require("./w.mjs").rate\n', { ...COMMONJS, "node_modules/dep/w.mjs": "export const rate = await 2\n" }), "main.mts": PACKAGE }, NEVER, "the code behind it asks by `require` for an ES module, and an `await` runs"],
  ["an ES module of a package that makes a `require`", { ...dep("import { createRequire } from \"node:module\"\nconst require = createRequire(import.meta.url)\nexport const rate = require(\"./w.js\").rate\n", { "node_modules/dep/w.js": "export const rate = await 2\n" }), "main.mts": PACKAGE }, NEVER, "(node_modules/dep/w.js:1:21)"],
  ["the same by another name", { ...dep("import { createRequire } from \"node:module\"\nconst ask = createRequire(import.meta.url)\nexport const rate = ask(\"./w.js\").rate\n", { "node_modules/dep/w.js": "export const rate = await 2\n" }), "main.mts": PACKAGE }, NEVER, "(node_modules/dep/w.js:1:21)"],
  ["the same through a CommonJS file", { ...dep("import { createRequire } from \"node:module\"\nconst ask = createRequire(import.meta.url)\nexport const rate = ask(\"./w.cjs\").rate\n", { "node_modules/dep/w.cjs": "exports.rate = require(\"./w.js\").rate\n", "node_modules/dep/w.js": "export const rate = await 2\n" }), "main.mts": PACKAGE }, NEVER, "(node_modules/dep/w.js:1:21)"],
  ["a function that is called at once", { ...dep('exports.rate = 2;\n(function () { require("./w.mjs") })()\n', { ...COMMONJS, "node_modules/dep/w.mjs": "await 0\n" }), "main.ts": PACKAGE }, NEVER, "(node_modules/dep/w.mjs:1:1)"],
  ["one that is called inside of the brackets", { ...dep('exports.rate = 2;\n(function () { require("./w.mjs") }())\n', { ...COMMONJS, "node_modules/dep/w.mjs": "await 0\n" }), "main.ts": PACKAGE }, NEVER, "(node_modules/dep/w.mjs:1:1)"],
  ["an arrow function that is called at once", { ...dep('exports.rate = 2;\n(() => require("./w.mjs"))()\n', { ...COMMONJS, "node_modules/dep/w.mjs": "await 0\n" }), "main.ts": PACKAGE }, NEVER, "(node_modules/dep/w.mjs:1:1)"],
  ["a function that is called at once by its `call`", { ...dep('exports.rate = 2;\n(function () { require("./w.mjs") }).call(this)\n', { ...COMMONJS, "node_modules/dep/w.mjs": "await 0\n" }), "main.ts": PACKAGE }, NEVER, "(node_modules/dep/w.mjs:1:1)"],
  ["a block", { ...dep('exports.rate = 2\nif (exports.rate) { require("./w.mjs") }\n', { ...COMMONJS, "node_modules/dep/w.mjs": "await 0\n" }), "main.ts": PACKAGE }, NEVER, "(node_modules/dep/w.mjs:1:1)"],
  ["a block of a class", { ...dep('exports.rate = 2\nclass Base {}\nclass A extends (Base) { static { require("./w.mjs") } }\n', { ...COMMONJS, "node_modules/dep/w.mjs": "await 0\n" }), "main.ts": PACKAGE }, NEVER, "(node_modules/dep/w.mjs:1:1)"],
  ["a CommonJS file between the two: its own request fails", { "m.mts": WAITS, "k.cts": 'import { rate } from "./m.mjs"\nexport const again = (): number => rate\n', "main.ts": `import { again } from "./k.cjs"\nexport const two = (): number => again()\n${total("n + 2")}` }, NEVER, "(k.cts:1:22)"],
  ["a file that throws below such an import", { "m.mts": WAITS, "main.ts": `${RATE}throw new Error("below")\n` }, NEVER, AWAIT],
  ["a cycle in a package", { ...dep("import c from \"./c.cjs\"\nexport const rate = c.rate\n", { "node_modules/dep/c.cjs": "require(\"./i.js\")\nexports.rate = 2\n" }), "main.mts": PACKAGE }, "ERR_REQUIRE_CYCLE_MODULE", "that module loads the file that asks for it (node_modules/dep/c.cjs:1:1)"],
  ["a cycle in a package, asked for from its CommonJS file", { ...dep("exports.rate = require(\"./w.mjs\").rate\n", { ...COMMONJS, "node_modules/dep/w.mjs": "import \"./i.js\"\nexport const rate = 2\n" }), "main.ts": PACKAGE }, "ERR_REQUIRE_CYCLE_MODULE", "that module loads the file that asks for it (node_modules/dep/i.js:1:16)"],
  ["an `await` in what decorates a parameter", { "tsconfig.json": programConfig({ compilerOptions: { target: "es2024", lib: ["ES2024"], strict: true, types: [], module: "nodenext", moduleResolution: "nodenext", experimentalDecorators: true }, include: ["*.ts", "*.mts"] }), "m.mts": "const d = (x: unknown) => (...a: unknown[]): void => void [x, a]\nexport const rate = 2\nexport class A { m(@d(await 0) p: number) { return p } }\n", "main.ts": RATE }, NEVER, `${AWAIT} (m.mts:3:23)`],
  ["an `await` in what decorates a method", { "tsconfig.json": programConfig({ compilerOptions: { target: "es2024", lib: ["ES2024"], strict: true, types: [], module: "nodenext", moduleResolution: "nodenext", experimentalDecorators: true }, include: ["*.ts", "*.mts"] }), "m.mts": "const d = (x: unknown) => (...a: unknown[]): void => void [x, a]\nexport const rate = 2\nexport class A { @d(await 0) m(p: number) { return p } }\n", "main.ts": RATE }, NEVER, `${AWAIT} (m.mts:3:21)`],
  ["a package whose CommonJS file asks for one of its ES modules", { ...dep('import c from "./c.cjs"\nexport const rate = c.rate\n', { "node_modules/dep/c.cjs": 'exports.rate = require("./w.js").rate\n', "node_modules/dep/w.js": 'export { rate } from "./x.js"\n', "node_modules/dep/x.js": "export const rate = await 2\n" }), "main.mts": PACKAGE }, NEVER, "(node_modules/dep/x.js:1:21)"],
  ["a CommonJS package that asks for it in a block below a call", { ...dep('exports.rate = 2\nObject(1)\n{ require("./w.mjs") }\n', { ...COMMONJS, "node_modules/dep/w.mjs": "await 0\n" }), "main.ts": PACKAGE }, NEVER, "(node_modules/dep/w.mjs:1:1)"],
  ...[`new function () ${ASKS}`, `new (function () ${ASKS})`, `new class { constructor() ${ASKS} }`, `new (class A extends Object { constructor() ${ASKS} })()`, `(() => ${ASKS})?.()`, `((() => ${ASKS}))()`, `(() => ${ASKS})["call"]()`, `(() => require("./w.mjs"))()`,
    `(0, () => ${ASKS})()`, `void function named() ${ASKS}()`, `(function () ${ASKS})\`\``, `((() => ${ASKS}).bind(null))()`, `new class extends ((base) => base)({ a: Object }.a) { constructor() { super(); require("./w.mjs") } }`,
    `class A extends ((base) => base)(Object) { static x = require("./w.mjs") }`, `class A extends (Object) { static x = require("./w.mjs") }`]
    .map((line): Row => [`a CommonJS package that uses a function where it is written: ${line}`, lineOf(line), NEVER, "(node_modules/dep/w.mjs:1:1)"]),
  ...[`try ${ASKS} catch {}`, `if (false) ${ASKS}`].map((line): Row => [`Node loads it, and the message says only that it can fail: ${line}`, lineOf(line), "3", "can fail, for the code behind it asks by `require` for an ES module, and an `await` runs while that module loads (node_modules/dep/w.mjs:1:1), and Node waits in no `require`: where that line runs and nothing catches its error"]),
  ["a CommonJS package that asks for the ES module which loads it", { ...dep('exports.rate = 2\nrequire("../../main.mjs")\n', COMMONJS), "main.mts": PACKAGE }, "ERR_REQUIRE_CYCLE_MODULE", "and that module loads the importing file"],
  ["own JavaScript that waits", { "m.d.mts": "export declare const rate: number\n", "m.mjs": WAITS, "main.ts": `import { rate } from "./m.mjs"\nexport const two = (): number => rate\n${total("n + 2")}` }, NEVER, `${AWAIT} (m.mjs:2:1)`],
  ["a module that gets the name of the whole from another", { "n.mts": "export const r = { rate: 7 }\n", "m.mts": 'export { r as "module.exports" } from "./n.mjs"\nexport const rate = 2\n', "main.ts": RATE }, "8", '"module.exports" (m.mts:1:10)'],
  ["the module itself as the name of the whole", { "n.mts": "export const rate = 7\n", "m.mts": 'export * as "module.exports" from "./n.mjs"\nexport const rate = 2\n', "main.ts": RATE }, "8", '"module.exports" (m.mts:1:8)'],
  ["a mark that only defaults to true", { "m.mts": marked("const held: { __esModule?: boolean } = { __esModule: false }\nexport const { __esModule = true } = held"), "main.ts": DEFAULT }, "NaN", "`__esModule`"],
  ["a mark that changes", { "m.mts": marked("export let __esModule = true\n__esModule = false"), "main.ts": DEFAULT }, "NaN", "`__esModule`"],
  ["a package that loads a file of the project which waits", { ...dep('import "../../w.mjs"\nexport const rate = 2\n'), "w.mts": "await 0\nexport {}\n", "main.ts": PACKAGE }, NEVER, `${AWAIT} (w.mts:1:1)`],
  ["a package that loads the file which asks for it", { ...dep('import "../../main.js"\nexport const rate = 2\n'), "main.ts": PACKAGE }, "ERR_REQUIRE_CYCLE_MODULE", CYCLE],
]
const RIGHT: readonly Row[] = [
  ["an ES module asks", { "m.mts": WHOLE, "main.mts": RATE }, "3"],
  ["an ES module stands between", { "m.mts": WHOLE, "n.mts": 'import { rate as q } from "./m.mjs"\nexport const rate = q\n', "main.ts": RATE.replace("m.mjs", "n.mjs") }, "3"],
  ["a type with the name of the whole", { "m.mts": 'export const rate = 2\ntype R = number\nexport type { R as "module.exports" }\n', "main.ts": RATE }, "3"],
  ["a type with the name of the whole, beside a value", { "m.mts": 'const rate = 2\ntype R = number\nexport { rate, type R as "module.exports" }\n', "main.ts": RATE }, "3"],
  ["a default export whose function has the name of the mark", { "m.mts": "export default function __esModule(n: number): number { return n + 1 }\n", "main.ts": `import d from "./m.mjs"\n${total("d(n)")}` }, "2"],
  ["a mark that is only declared", { "m.mts": marked("export declare const __esModule: boolean"), "main.ts": DEFAULT }, "5"],
  ["a package that has another file for `require`", { ...dep("exports.rate = 2\n", { "node_modules/dep/package.json": '{ "name": "dep", "types": "./i.d.ts", "exports": { ".": { "types": "./i.d.ts", "import": "./w.mjs", "require": "./i.js" } } }', "node_modules/dep/w.mjs": "export const rate = await 2\n" }), "main.ts": PACKAGE }, "3"],
  ["an import of no name does not see the value", { "m.mts": WHOLE, "main.ts": `import "./m.mjs"\n${total("n")}` }, "1"],
  ["an export by name of a CommonJS file", { "k.cts": "export const rate = 2\n", "m.mts": 'export { rate } from "./k.cjs"\n', "main.ts": RATE }, "3"],
  ["the mark that Node would set", { "m.mts": marked("export const __esModule = true"), "main.ts": DEFAULT }, "5"],
  ["a name beside the mark", { "m.mts": "export const rate = 2\nexport const __esModule = false\n", "main.ts": RATE }, "3"],
  ["a default export by its name alone", { "m.mts": "const d = 5\nexport { d as default }\n", "main.mts": DEFAULT }, "5"],
  ["a CommonJS file with names of its own after `export *`", { "k.cts": "export const rate = 2\n", "m.cts": 'export * from "./k.cjs"\nexport const own = 1\n', "main.ts": `import { own, rate } from "./m.cjs"\n${total("n + own + rate")}` }, "4"],
  ["an `export *` of types", { "n.mts": WHOLE, "m.mts": 'export type * from "./n.mjs"\nexport const rate = 2\n', "main.ts": RATE }, "3"],
  ["two modules that hand on each other's names", { "n.mts": 'export * from "./m.mjs"\nexport const z = 1\n', "m.mts": 'export * from "./n.mjs"\nexport const rate = 2\n', "main.ts": RATE }, "3"],
  ["a cycle of CommonJS files", { "k.cts": 'import { b } from "./main.js"\nexport const later = (): number => b\n', "main.ts": `import { later } from "./k.cjs"\nexport const b = 2\nexport const two = (): number => later()\n${total("n + 2")}` }, "3"],
  ["no mark at all", { "m.mts": marked(""), "main.ts": DEFAULT }, "5"],
  ["an ES module asks one that waits", { "m.mts": WAITS, "main.mts": RATE }, "3"],
  ["an `await` in a function", { "m.mts": "export const rate = 2\nexport const f = async (): Promise<void> => { await 0 }\n", "main.ts": RATE }, "3"],
  ["an import of a type", { "m.mts": "await 0\nexport type T = number\n", "main.ts": `import { type T } from "./m.mjs"\nexport const total = (n: T): number => n\n` }, "1"],
  ["a module that is loaded later", { "w.mts": WAITS, "m.mts": 'export const later = (): Promise<unknown> => import("./w.mjs")\nexport const rate = 2\n', "main.ts": RATE }, "3"],
  ["a cycle of types", { "m.mts": 'import type { N } from "./main.js"\nexport const rate: N = 2\n', "main.ts": `${RATE}export type N = number\n` }, "3"],
  ["a cycle that a function closes", { "k.cts": 'declare function require(name: string): unknown\nexport const later = (): unknown => require("./main.js")\n', "m.mts": 'import "./k.cjs"\nexport const rate = 2\n', "main.ts": RATE }, "3"],
  ["a package that waits in a function", { ...dep("export const rate = 2\nexport const f = async () => await 0\n"), "main.ts": PACKAGE }, "3"],
  ["a CommonJS package that asks for an ES module", { ...dep('exports.rate = require("./w.mjs").rate\n', { ...COMMONJS, "node_modules/dep/w.mjs": "export const rate = 2\n" }), "main.ts": PACKAGE }, "3"],
  ["a cycle of ES modules in a package", { ...dep('import "./o.js"\nexport const rate = 2\n', { "node_modules/dep/o.js": 'import "./i.js"\n' }), "main.ts": PACKAGE }, "3"],
  ["a cycle of CommonJS files in a package behind an ES module", { ...dep("import c from \"./c.cjs\"\nexport const rate = c.rate\n", { "node_modules/dep/c.cjs": "exports.rate = 2\nrequire(\"./d.cjs\")\n", "node_modules/dep/d.cjs": "require(\"./c.cjs\")\n" }), "main.mts": PACKAGE }, "3"],
  ["a CommonJS package that loads a waiting module later", { ...dep('exports.rate = 2\nexports.later = () => import("./w.mjs")\n', { ...COMMONJS, "node_modules/dep/w.mjs": "await 0\n" }), "main.ts": PACKAGE }, "3"],
  ["a package that asks for a waiting module in a function", { ...dep('exports.rate = 2\nexports.later = () => require("./w.mjs")\n', { ...COMMONJS, "node_modules/dep/w.mjs": "await 0\n" }), "main.ts": PACKAGE }, "3"],
  ["a package with a method that asks for a waiting module", { ...dep('exports.rate = 2\nexports.o = { later() { return require("./w.mjs") } }\nexports.f = function (x) { if (x) { require("./w.mjs") } }\n', { ...COMMONJS, "node_modules/dep/w.mjs": "await 0\n" }), "main.ts": PACKAGE }, "3"],
  ["a package that asks for the file in a function", { ...dep('import { createRequire } from "node:module"\nconst ask = createRequire(import.meta.url)\nexport const rate = 2\nexport const later = () => ask("./w.mjs")\n', { "node_modules/dep/w.mjs": 'import "./i.js"\n' }), "main.ts": PACKAGE }, "3"],
  ["a `require` in a function", { "m.mts": WAITS, "main.ts": `declare function require(name: string): unknown\nexport const later = (): unknown => require("./m.mjs")\n${total("n")}` }, "1"],
  ["a `require` in the default of a parameter", { "m.mts": WAITS, "main.ts": `declare function require(name: string): { rate: number }\nexport const o = { m(p = require("./m.mjs").rate) { return p } }\n${total("n")}` }, "1"],
  ...[`exports.later = () => ${ASKS}`, `exports.later = (() => ${ASKS})`, `const later = () => ${ASKS}\n[1].map(String)`, `function later() ${ASKS}`, `class A { constructor() ${ASKS} }`, `new class { later() ${ASKS} }`, `new function () { this.later = () => ${ASKS} }`,
    `Promise.resolve().then(() => ${ASKS}).catch(() => 0)`, `if ((() => ${ASKS})) (1)`, `const later = (f = () => ${ASKS}) => f`,
    `(() => { const later = () => ${ASKS}; return later })()`, `const g = () => (f) => ({ x: f })\ng()(() => ${ASKS}).x`, `const o = { delete: (f) => ({ x: f }) }\no.delete(() => ${ASKS}).x`].map((line): Row => [`a CommonJS package with a function that runs later, or never: ${line}`, lineOf(line), "3"]),
  ["a package that waits, for an ES module", { ...dep("export const rate = 2\nawait 0\n"), "main.mts": PACKAGE }, "3"],
  ["a package that loads a file of the project which waits, for an ES module", { ...dep('import "../../w.mjs"\nexport const rate = 2\n'), "w.mts": "await 0\nexport {}\n", "main.mts": PACKAGE }, "3"],
  ["a package that loads the ES module which asks for it", { ...dep('import "../../main.mjs"\nexport const rate = 2\n'), "main.mts": PACKAGE }, "3"],
  ["an `await` in a parameter of a method", { "m.mts": "export const rate = 2\nexport class A { async m(p: () => Promise<void> = async () => { await 0 }) { await p() } }\n", "main.ts": RATE }, "3"],
  ["a package that loads another one later", { ...dep('export const rate = 2\nexport const f = () => import("./more.js")\n', { "node_modules/dep/more.js": "await 0\n" }), "main.ts": PACKAGE }, "3"],
  ["a package that loads another one later, and not in a function", { ...dep('export const rate = 2\nimport("./more.js")\n', { "node_modules/dep/more.js": "await 0\n" }), "main.ts": PACKAGE }, "3"],
  ["a package of CommonJS with a value `from` and a text below it", { ...dep('exports.rate = 2\nconst from = 1\nfrom\n"./w.mjs"\n', { "node_modules/dep/package.json": '{ "name": "dep", "main": "./i.js", "types": "./i.d.ts" }', "node_modules/dep/w.mjs": "await 0\n" }), "main.ts": PACKAGE }, "3"],
  ["a package of CommonJS behind an ES module of the project", { ...dep("exports.rate = 2\nexports.await = 1\n", { "node_modules/dep/package.json": '{ "name": "dep", "main": "./i.js", "types": "./i.d.ts" }' }), "m.mts": 'import "dep"\nexport const rate = 2\n', "main.ts": RATE }, "3"],
  ["a package of CommonJS", { ...dep("exports.rate = 2\nexports.await = 1\n", { "node_modules/dep/package.json": '{ "name": "dep", "main": "./i.js", "types": "./i.d.ts" }' }), "main.ts": PACKAGE }, "3"],
]

function write(files: Files, options: Readonly<Record<string, string>> = { module: "nodenext", moduleResolution: "nodenext" }): string {
  const dir = mkdtempSync(join(tmpdir(), "tsl-what-a-load-gives-"))
  scratch.push(dir)
  const compilerOptions = { target: "es2024", strict: true, types: [], ...options, lib: options["lib"]?.split(",") ?? ["ES2024", "ESNext.Disposable"] }
  for (const [name, text] of Object.entries({ "tsconfig.json": programConfig({ compilerOptions, include: ["*.ts", "*.mts", "*.cts"] }), "package.json": '{ "type": "commonjs" }', ...files })) {
    mkdirSync(dirname(join(dir, name)), { recursive: true })
    writeFileSync(join(dir, name), text)
  }
  return dir
}
function inNode(dir: string, main: string): string {
  runCommand(process.execPath, [TSC, "-p", dir])
  writeFileSync(join(dir, "run.mjs"), `console.log(await import("./${main}").then((m) => String(Number.isInteger(m.total?.(0) ?? 0) ? m.total(1) : NaN), (error) => error.code).catch(() => "NaN"))\n`)
  return outputOf(process.execPath, ["--no-warnings", join(dir, "run.mjs")]).trim()
}
async function judged(dir: string) {
  const { outcomes, program } = await extractProgram(join(dir, "tsconfig.json"), { repoRoot: dir })
  return { status: outcomes.find(({ decl }) => decl.endsWith("#total"))?.status, messages: program.diagnostics.filter(({ message }) => message.includes("total of main")).map(({ message }) => message) }
}
const named = (rows: readonly Row[]) => rows.map((row) => [row[0], row] as const)
const mainOf = (files: Files): string => ("main.mts" in files ? "main.mjs" : "main.js")

describe("what a `require` of an ES module gives (T-P6-862)", () => {
  it.each(named(WRONG))("%s: refused, and the place is named", async (_, [, files, answer, says]) => {
    const dir = write(files)
    expect(inNode(dir, mainOf(files))).toBe(answer)
    const { status, messages } = await judged(dir)
    expect(status).toBe("refused")
    expect(messages.join("\n")).toContain(says)
  })

  it.each(named(RIGHT))("%s: translated", async (_, [, files, answer]) => {
    const dir = write(files)
    expect(inNode(dir, mainOf(files))).toBe(answer)
    expect((await judged(dir)).status).toBe("extracted")
  })

  it("a `package.json` that nobody can read: each file can be of both kinds", async () => {
    const { status, messages } = await judged(write({ "package.json": "{", "m.mts": WHOLE, "main.ts": RATE }))
    expect(status).toBe("refused")
    expect(messages.join("\n")).toContain('"module.exports" (m.mts:3:10)')
  })

  it("a CommonJS package that asks for the CommonJS file which loads it: the file loads", async () => {
    const dir = write({ ...dep('exports.rate = 2\nrequire("../../main.js")\n', COMMONJS), "main.ts": PACKAGE })
    expect(inNode(dir, "main.js")).toBe("3")
    // `TSL-E244` refuses it: the package can write what the file holds.
    const { messages } = await judged(dir)
    expect(messages.join("\n")).not.toContain("never loads")
  })

  it("a CommonJS program that imports Effect loads, though Effect has members and exports of the name `await`", async () => {
    const dir = write({ "main.ts": `import { Effect } from "effect"\nexport const made = (n: number): Effect.Effect<number> => Effect.succeed(n)\n${total("n + 2")}` }, { module: "nodenext", moduleResolution: "nodenext", lib: "ES2024,ESNext.Disposable,DOM" })
    mkdirSync(join(dir, "node_modules"))
    symlinkSync(fileURLToPath(new URL("../../../node_modules/effect", import.meta.url)), join(dir, "node_modules/effect"))
    expect(inNode(dir, "main.js")).toBe("3")
    expect(await judged(dir)).toEqual({ status: "extracted", messages: [] })
  })

  it("an `export *` of a module of Node has no such name", async () => {
    const dir = write({ "node.d.ts": 'declare module "node:path" { export const sep: string }\n', "m.mts": 'export * from "node:path"\nexport const rate = 2\n', "main.ts": RATE })
    const { program } = await extractProgram(join(dir, "tsconfig.json"), { repoRoot: dir })
    expect(program.diagnostics.map(({ message }) => message).join("\n")).not.toContain("module.exports")
  })

  it.each([
    ["commonjs", { "m.mts": WHOLE, "main.ts": RATE }, "8", "refused"],
    ["commonjs", { "m.mts": marked("export const __esModule = false"), "main.ts": DEFAULT }, "NaN", "refused"],
    ["commonjs", { "m.mts": marked("export const __esModule = true"), "main.ts": DEFAULT }, "5", "extracted"],
    ["commonjs", { "m.mts": marked(""), "main.ts": DEFAULT }, "5", "extracted"],
    ["preserve", { "package.json": '{ "type": "module" }', "m.mts": WHOLE, "main.ts": RATE }, "3", "extracted"],
    ["preserve", { "package.json": '{ "type": "module" }', "m.mts": marked("export const __esModule = false"), "main.ts": DEFAULT }, "5", "extracted"],
  ] as const)("module: %s, %j: %s in Node, %s", async (module, files, answer, status) => {
    const dir = write(files, { module, moduleResolution: "bundler" })
    expect(inNode(dir, mainOf(files))).toBe(answer)
    expect((await judged(dir)).status).toBe(status)
  })

  const AWAIT_USING = "{ await using x = null }"
  const CODE = ["await 0", "const f = async () => load()\nawait 0", "const f = (x) => x, g = await load()", "const f = async () => load(); await 0", "Object(async () => load(), await 0)", "if (c) { await 0 }", "const f = async () => { await 1 }\nawait 0",
    "const f = `${await b}`", "const f = [(x) => x, await b]", "for await (const x of list) {}", AWAIT_USING, "const f = async () => `${b}`\nObject(await 0)", "const f = { b: await load() }", "const f = (x) => x\nconst g = await load()",
    "const f = c ? () => b : await load()", "const f = c ? async () => b : await load()", "const f = c ? (x) => x ? 1 : 2 : await load()", "const f = c ? async (x) => x ? 1 : 2 : await load()", "const f = async (x) => x ? 1 : 2\nawait 0",
    "const f = async x => x\n{ await 0 }", "const f = async () => { load() }\n(await 0)", "const f = async x => x\n!(await 0)", "const f = async x => x\n~(await 0)", "const f = async x => x\n++list[await 0]",
    "const f = async () => type\nawait 0", "const f = async () => from\nawait 0", "const f = async () => of\nawait 0", "const f = async () => this\nawait 0", "const f = async () => /a/\nawait 0", "const f = async () => n++\nawait 0", "const f = async () => o.in\nawait 0",
    "const f = async () => class {}\nawait 0", "const f = async () => function () {}\nawait 0", "const f = async () => ({})\nawait 0", "const f = async () => load /* c\n */ await 0", "const f = async () => async () => b\nawait 0",
    "class A extends Object.bind(0) { [await k]() {} }", "class A { async [await k]() {} }", "const f = { async: await 0 }", "const { x = await 0 } = {}", "export default await 0", "const async = 1\nawait 0", "const async = 1\nasync\nif (async) { await 0 }", "const f = [() => b][await 0]",
    "const f = { await() { return 1 } }", "class A { await() { return 1 } }", "class A { await()\n{ return 1 } }", "class A { await = 1 }", "class A { static await(x) { return x } }", "class A { await(x) { return x }\n[await k]() {} }", "await (0)\n{ n = 1 }", "export { k as await }", "export { from as await, k as other }", "import { await as named } from \"data:text/javascript,const k = 1; export { k as await }\"", "import { k as named, await as other } from \"data:text/javascript,export const k = 1; export { k as await }\"",
    "class A { await() { return 1 } m() { return this.await() } }", "class A { await; b = 1 }", "const f = { await: 1, b: 2 }", "await +1", "await -n", "await /a/", "await `a`", "await [1]", "await (1)", "await as\nvar as = 1", "await function () {}", "await class {}", "await !c",
    "async function f(x, y = async () => await load()) {}", "const f = async (x = async () => { await 0 }) => 1", "class A { async m(x = async () => await load()) {} }",
    "const f = async () => await load()", "const f = async () => { await load() }", "const f = async () => Object(await load(), [await load()])", "async function f() { await load() }", "const f = { async b() { await load() } }", "class A { async b() { await load() } }",
    "const f = { await: () => 1 }\nf.await()", "const f = async () => b ||\n  await load()", "const f = async () =>\n  await load()", "const f = async () => c\n  ? await load() : 1", "const f = async () => c ? 1 :\n await load()", "const f = async () => `${await b}`", "const f = async () => k in\n(await o)", "// await 0", "const f = \"await\"", "const f = async () => o\n  instanceof (await load2())",
    "if (async) { await 0 }", "while (async) { await 0; break }", "for (const x of async) { await 0 }", "switch (async) { case 1: await 0 }", "if (c && async) { await 0 }", "async (1)\n{ await 0 }", "let q = [async]\n{ await 0 }", "let q = async\n{ await 0 }", "async [k](1)\n{ await 0 }",
    "async in (o)\n{ await 0 }", "const C = class async extends (Object) { static [await k] = 1 }", "const f = { async if() { await 0 } }", "const f = { async \"m\"() { await 0 } }", "const f = { async 1() { await 0 } }", "class A { async #m() { await 0 } }", "const f = async function in1() { await 0 }", "const f = async function* () { await 0 }",
    "const f = async x => x ? await 1 : 2", "const g = { async *m() { await 0 } }", "const g = { async ['m']() { await 0 } }", "const g = async function* () { await 0 }", "const g = { async m(x = 1) { await 0 } }", "const g = class { static async m() { await 0 } }", "const f = async () => load\n(await 0)", "const f = async x => y => x\nconst g = 1"]
  it("a module of a package is read as words once in a process, and once more for the `await`", async () => {
    const dir = write({ ...dep("exports.rate = 2\nrequire(\"./w.mjs\")\n", { ...COMMONJS, "node_modules/dep/w.mjs": "export const later = async () => { await 0 }\n" }), "main.ts": PACKAGE })
    const reads: number[] = []
    for (let i = 0; i < 2; i++) {
      const before = WORK.texts
      expect((await judged(dir)).status).toBe("extracted")
      reads.push(WORK.texts - before)
    }
    expect(reads).toEqual([3, 0])
  })

  it("the reader finds an `await` that runs where Node does", () => {
    const files = CODE.map((code, i) => [`w${i}.mjs`, `const b = 1, c = true, k = "k", load = async () => 2, load2 = async () => Object, from = 1, type = 1, of = 1, list = [], o = { in: 1 }\nlet n = 0\n${code}\nexport {}\n`] as const)
    const dir = write(Object.fromEntries(files))
    writeFileSync(join(dir, "ask.cjs"), `const loads = (i) => { try { require("./w" + i + ".mjs"); return "loads" } catch (error) { return error.code === "${NEVER}" ? "waits" : String(error) } }\nconsole.log(JSON.stringify([${CODE.map((_, i) => `loads(${i})`).join()}]))\n`)
    const node = JSON.parse(outputOf(process.execPath, ["--no-warnings", join(dir, "ask.cjs")])) as readonly string[]
    // An engine that does not read `using` says so, of this row alone. The reader finds the `await` there too.
    const unread = node.filter((said) => said.startsWith("SyntaxError"))
    expect(unread).toHaveLength(ENGINE.readsUsing ? 0 : 1)
    const inNode = (code: string, i: number): string => (!ENGINE.readsUsing && code === AWAIT_USING ? "waits" : node[i]!)
    expect(CODE.map((code, i) => `${code}: ${firstAwait(files[i]![1]) === undefined ? "loads" : "waits"}`)).toEqual(CODE.map((code, i) => `${code}: ${inNode(code, i)}`))
  })
  it("where the compiler leaves `await using` as it stands, the file is refused, whatever this engine reads", () => {
    const errorsFor = (target: string): readonly string[] => withProject({ repoRoot: "/", tsconfig: join(write({ "m.mts": `${AWAIT_USING}\nexport const rate = 2\n` }, { module: "nodenext", moduleResolution: "nodenext", target }), "tsconfig.json") }, ({ errors }) => errors.map(({ code, message }) => `${code} ${message}`))
    expect(errorsFor("esnext")).toEqual([expect.stringMatching(/^TSL-E015 .*`using` declaration\. Node 22 loads nothing of this file/)])
    expect(errorsFor("es2024")).toEqual([])
  })
  // Node cannot read such a file: the program gets an answer of ours all the same, no exception, and no run without an end. So this is asked in a process with a limit.
  it("a text that ends anywhere, and brackets that do not match, are read to their end", () => {
    const whole = [...CODE, "exports.rate = 2\nrequire(\"./w\")\nconst f = x => x", "(class extends (A) { constructor() { require('./w') } }) =>", "if (a) { } ( ( function (b) { eval(c) } ) ( async d =>"]
    const cut = whole.flatMap((code) => Array.from(code.matchAll(/\s|(?<=\W)|(?=\W)|$/g), ({ index }) => code.slice(0, index)))
    expect(cut.length).toBeGreaterThan(2000)
    const empty = ["async x => )", "async x => ;", "async x => }", "f(async x => )", "async x =>", "x =>", "x => )", "} [ ) new => { require('./w') } =>"]
    const script = `import { readFileSync } from "node:fs"
import { firstAwait, saidIn } from ${JSON.stringify(new URL("../src/lower/loads-the-project.ts", import.meta.url).href)}
const broken = (text, i) => { try { saidIn(String(i), text); firstAwait(text); return false } catch { return true } }
console.log(JSON.stringify(JSON.parse(readFileSync(0, "utf8")).filter(broken)))`
    const run = outputOf(process.execPath, ["--no-warnings", "--experimental-strip-types", "--input-type=module", "-e", script], { input: JSON.stringify([...empty, ...cut]), processorMs: 60_000 })
    expect(JSON.parse(run)).toEqual([])
    expect(["require('./w')\nconst f = x =>", "const f = x => ) require('./w')"].map((text, i) => saidIn(`/cut/${i}.js`, text).loads)).toMatchObject([[{ isInFunction: false }], [{ isInFunction: false }]])
  })
  // In doubt an `await` runs.
  it.each(["let x\nconst f = async () => x +=\n  await 0"])("%s: refused, though Node loads it", (code) => expect(firstAwait(`export {}\n${code}\n`)).toBeDefined())
  it("the script that asks the engine about each ES module of a folder names one that the two judge otherwise", () => {
    const ask = (files: Files): readonly [number, string] => {
      const script = fileURLToPath(new URL("../../../scripts/await-against-engine.mjs", import.meta.url))
      const { code, stdout } = runCommand(process.execPath, ["--no-warnings", "--experimental-vm-modules", script, write(files)])
      return [code, stdout]
    }
    const files = { "w.mjs": "await 0\nexport {}\n", "n.mjs": "export const f = async () => await 0\n", "c.cjs": "exports.await = 1\n" }
    expect(ask(files)).toEqual([0, "await-against-engine: 2 files, 2 ES modules with the word, 1 wait, 0 that the engine does not read, 0 different\n"])
    const [code, said] = ask({ ...files, "d.mjs": "let x\nexport const f = async () => x +=\n  await 0\n" })
    expect([code, said.split("\n")[0]]).toEqual([1, expect.stringMatching(/d\.mjs: the engine does not wait, the front end at line 3$/)])
  })
})
