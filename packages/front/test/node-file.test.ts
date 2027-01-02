import { mkdirSync, mkdtempSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { pathToFileURL } from "node:url"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { outputOf } from "../../../tests/support/run-command.mjs"
import { nodeFile, type ImportKind, type NodeFile } from "../src/node-file.ts"

/** T-P6-546: `nodeFile` holds the resolution rules of Node, so every row is compared with the Node that runs the test. */

type Files = Readonly<Record<string, string>>
interface Row {
  readonly name: string
  readonly files: Files
  readonly links?: Files
  /** Without the ending `.mjs`. */
  readonly from?: string
  readonly texts: ReadonlyArray<string>
}

const AT = "export const at = import.meta.url\n"
const js = (...names: ReadonlyArray<string>): Files => Object.fromEntries(names.map((name) => [name, name.endsWith(".json") ? "{}" : name.endsWith(".cjs") ? "exports.at = __filename\n" : AT]))
const pkg = (value: object): string => JSON.stringify({ type: "module", ...value })
const installed = (value: object, ...names: ReadonlyArray<string>): Files => ({ "node_modules/p/package.json": pkg({ name: "p", ...value }), ...js(...names.map((name) => `node_modules/p/${name}`)) })
const V = js("v1.mjs", "v2.mjs", "v3.mjs")

const ROWS: ReadonlyArray<Row> = [
  {
    name: "relative",
    files: { ...js("v.js", "d/index.js", "d/v.mjs", "s%41.mjs", "sA.mjs", "s.mjs", "e.js", "x y.mjs", "ä.mjs"), "e": "" },
    texts: ["./v.js", "./v", "./v.ts", "./d", "./d/", ".", "./", "..", "../", "./d/../v.js", "./s%41.mjs", "./%73.mjs", "./s.mjs?x", "./s.mjs#x", "./s#1.mjs", "./gone.mjs", "./d%2Fv.mjs", "./d\\v.mjs", "./x y.mjs", "./x%20y.mjs", "./ä.mjs", "./%zz.mjs", ".hidden", "...", ""],
  },
  { name: "from a folder", files: js("v.mjs", "d/v.mjs"), from: "d/a", texts: ["./v.mjs", "../v.mjs", "../d/v.mjs", ".."] },
  { name: "a folder with a main file", files: { "d/package.json": '{"main":"m.js"}', "d/m.js": "", "g/package.json": '{"main":"gone.js"}', "g/index.js": "" }, texts: ["./d", "./g"] },
  { name: "through a link, from the real place", files: js("real/v.mjs", "v.mjs"), links: { "l/a.mjs": "../real/a.mjs", "k.mjs": "real/v.mjs" }, from: "real/a", texts: ["./v.mjs", "../k.mjs"] },
  {
    name: "imports of the own package",
    files: {
      ...V, ...js("w/one.mjs", "w/two.mjs"), ...installed({ exports: "./i.mjs" }, "i.mjs"),
      "package.json": pkg({
        imports: {
          "#types": { types: "./v1.mjs", default: "./v2.mjs" }, "#kind": { import: "./v1.mjs", require: "./v2.mjs" }, "#kinds": { require: "./v2.mjs", node: "./v1.mjs" },
          "#nested": { node: { types: "./v1.mjs", import: "./v2.mjs" }, default: "./v3.mjs" }, "#open": { node: { browser: "./v1.mjs" }, default: "./v3.mjs" },
          "#list": ["bad", { browser: "./v1.mjs" }, "./v2.mjs"], "#listgone": ["./gone.mjs", "./v2.mjs"], "#listnull": [null, "./v2.mjs"], "#listbad": ["/x"], "#empty": [], "#null": null, "#number": 1, "#index": { 0: "./v1.mjs" },
          "#w/*": "./w/*.mjs", "#w/two": "./v1.mjs", "#w/*.x": "./v3.mjs", "#n/*": null, "#p": "p", "#fs": "fs", "#nodefs": "node:fs", "#url": "file:///x.mjs", "#up": "../v1.mjs", "#dots": "./w/../v1.mjs", "#modules": "./node_modules/p/i.mjs", "#%6e": "./%6eode_modules/p/i.mjs",
          "#percent": "./v%31.mjs", "#query": "./v1.mjs?x", "#sync": { "module-sync": "./v1.mjs", default: "./v2.mjs" }, "#gone": "./gone.mjs", "#last": { default: "./v1.mjs", node: "./v2.mjs" },
        },
      }),
    },
    texts: ["#types", "#kind", "#kinds", "#nested", "#open", "#list", "#listgone", "#listnull", "#listbad", "#empty", "#null", "#number", "#index", "#w/one", "#w/two", "#w/one.x", "#w/", "#w/../v1", "#w/gone", "#n/x", "#p", "#fs", "#nodefs", "#url", "#up", "#dots", "#modules", "#%6e", "#percent", "#query", "#sync", "#gone", "#last", "#other", "#"],
  },
  { name: "imports without a package.json that has them", files: { "package.json": pkg({}) }, texts: ["#x"] },
  { name: "imports of the nearest package.json only", files: { ...V, "package.json": pkg({ imports: { "#v": "./v1.mjs" } }), "d/package.json": "{}" }, from: "d/a", texts: ["#v"] },
  {
    name: "the own name",
    files: { ...V, "package.json": pkg({ name: "me", exports: { ".": "./v1.mjs", "./two": { types: "./v1.mjs", default: "./v2.mjs" }, "./f/*": "./*.mjs", "./f/v3": null } }) },
    texts: ["me", "me/two", "me/f/v2", "me/f/v3", "me/gone", "me/v1.mjs", "me/f/"],
  },
  { name: "the own name without exports", files: { ...V, "package.json": pkg({ name: "me", main: "./v1.mjs" }) }, texts: ["me", "me/v1.mjs"] },
  { name: "a package with exports", files: installed({ exports: { ".": { require: "./r.cjs", default: "./i.mjs" }, "./s": "./s.mjs" }, main: "s.mjs" }, "i.mjs", "r.cjs", "s.mjs"), texts: ["p", "p/s", "p/s.mjs", "p/", "p/package.json"] },
  { name: "exports as one text", files: installed({ exports: "./i.mjs" }, "i.mjs"), texts: ["p", "p/i.mjs"] },
  { name: "exports as a list", files: installed({ exports: ["./i.mjs"] }, "i.mjs"), texts: ["p"] },
  { name: "exports that are mixed", files: installed({ exports: { ".": "./i.mjs", node: "./i.mjs" } }, "i.mjs"), texts: ["p"] },
  { name: "exports that are empty", files: installed({ exports: {} }, "index.js"), texts: ["p"] },
  { name: "exports that are neither a text, a list nor an object", files: { ...installed({ exports: true, main: "i.js" }, "i.js"), "node_modules/q/package.json": pkg({ exports: 1, main: "i.js" }), "node_modules/q/i.js": "" }, texts: ["p", "p/i.js", "q"] },
  { name: "a name that ends in / with a pattern", files: installed({ exports: { "./*": "./*a.mjs", "./e/": "./e/a.mjs", "./f/*": "./d/a.mjs" } }, "d/a.mjs", "e/a.mjs"), texts: ["p/d/", "p/e/", "p/f/", "p/f/x/", "p/"] },
  { name: "imports that lead to a package without exports", files: { "package.json": pkg({ imports: { "#q/*": "q/*", "#q": "q" } }), "node_modules/q/x.js": "", "node_modules/q/index.js": "", "node_modules/q/d/index.js": "" }, texts: ["#q/x", "#q/x.js", "#q/d", "#q", "q/x", "q/d"] },
  { name: "exports that are null", files: installed({ exports: null, main: "i.js" }, "i.js"), texts: ["p"] },
  { name: "a main file", files: installed({ main: "lib/i" }, "lib/i.js", "s.js", "d/index.js", "s%41.js", "sA.js"), texts: ["p", "p/s.js", "p/s", "p/d", "p/s%41.js", "p/gone.js"] },
  { name: "a main file that is a folder", files: installed({ main: "lib" }, "lib/index.js"), texts: ["p"] },
  { name: "a main file that is missing", files: installed({ main: "gone" }, "index.js"), texts: ["p"] },
  { name: "no main file", files: installed({}, "index.js"), texts: ["p"] },
  { name: "nothing to load", files: installed({}, "x.js"), texts: ["p"] },
  { name: "a file where the folder of the package would be, and the package further up", files: { ...installed({ exports: "./i.mjs" }, "i.mjs"), "d/node_modules/p": "" }, from: "d/a", texts: ["p", "p/i.mjs"] },
  {
    name: "a file with the name of a package and an ending",
    files: { ...installed({ exports: "./i.cjs" }, "i.cjs"), "d/node_modules/p.js": "", "d/node_modules/p.mjs": "", "node_modules/j.json": "{}", "node_modules/@s/p.js": "", "node_modules/p.js": "" },
    from: "d/a", texts: ["p", "p.js", "p.mjs", "j", "j.json", "@s/p", "q", "p/i"],
  },
  {
    name: "a folder and a file with the name of a package",
    files: {
      ...installed({ exports: "./i.cjs" }, "i.cjs"), "node_modules/p.js": "", "node_modules/q/package.json": '{"main":"m.js"}', "node_modules/q/m.js": "", "node_modules/q.js": "",
      "node_modules/r/index.js": "", "node_modules/r.json": "{}", "node_modules/@s/t/index.js": "", "node_modules/@s/t.js": "",
    },
    texts: ["p", "q", "q/", "q.js", "r", "r/", "@s/t"],
  },
  { name: "without a package.json", files: js("node_modules/q/x.cjs"), texts: ["q", "q/x.cjs"] },
  { name: "a name with a scope", files: { "node_modules/@s/p/package.json": pkg({ exports: { ".": "./i.mjs", "./x": "./i.mjs" } }), ...js("node_modules/@s/p/i.mjs") }, texts: ["@s/p", "@s/p/x", "@s", "@s/", "@s/q"] },
  { name: "names that no package can have", files: {}, texts: ["%70", "a\\b", "gone", "@/v", "~/v"] },
  {
    name: "a nearer package without the file",
    files: { ...installed({}, "x.cjs", "index.js"), "d/node_modules/p/package.json": "{}", "d/node_modules/p/y.cjs": "" },
    from: "d/a",
    texts: ["p", "p/x.cjs", "p/y.cjs"],
  },
  { name: "from a folder in node_modules", files: js("node_modules/p/index.js", "node_modules/q/index.js", "node_modules/node_modules/q/index.js"), from: "node_modules/p/a", texts: ["q"] },
  { name: "from node_modules itself", files: js("node_modules/node_modules/q/index.js"), from: "node_modules/a", texts: ["q"] },
  { name: "a package that is a link", files: { "pk/package.json": pkg({ exports: "./i.mjs" }), ...js("pk/i.mjs") }, links: { "node_modules/pk": "../pk" }, texts: ["pk"] },
  { name: "modules of Node, also with a package of that name", files: { "node_modules/fs/index.js": "", "node_modules/test/index.js": AT }, texts: ["fs", "node:fs", "fs/promises", "test", "node:test"] },
]

let root = ""
type Told = { readonly file: string } | { readonly error: string } | { readonly builtin: true }
/** By the conditions that Node was started with. */
const told = new Map<string, Readonly<Record<string, Told>>>()

const folderOf = (index: number): string => join(root, String(index))
const fromOf = (row: Row, index: number): string => join(folderOf(index), `${row.from ?? "a"}.mjs`)
const KINDS: ReadonlyArray<ImportKind> = ["import", "require"]

const ASK = `
import { createRequire } from "node:module"
import { pathToFileURL } from "node:url"
import { readFileSync } from "node:fs"
const answers = {}
for (const [key, from, text, kind] of JSON.parse(readFileSync(process.argv[2], "utf8"))) {
  try {
    if (kind === "require") {
      const file = createRequire(from).resolve(text)
      answers[key] = file.startsWith("/") ? { file: pathToFileURL(file).href } : { builtin: true }
    } else {
      const { ask } = await import(pathToFileURL(from).href)
      const url = ask(text)
      const module = url.startsWith("node:") ? undefined : await import(url)
      answers[key] = module === undefined ? { builtin: true } : { file: url }
    }
  } catch (error) {
    answers[key] = { error: String(error.code ?? error.name) }
  }
}
console.log(JSON.stringify(answers))
`

const write = (folder: string, files: Files, links: Files = {}): void => {
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(folder, name)), { recursive: true })
    writeFileSync(join(folder, name), text)
  }
  for (const [name, target] of Object.entries(links)) {
    mkdirSync(dirname(join(folder, name)), { recursive: true })
    symlinkSync(target, join(folder, name))
  }
}

beforeAll(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), "tsl-node-file-")))
  // The file that asks is a module, and its own `import.meta.resolve` goes by its place. It looks for no file, so the answer is loaded.
  ROWS.forEach((row, index) => write(folderOf(index), { "package.json": "{}", ...row.files, [`${row.from ?? "a"}.mjs`]: "export const ask = (text) => import.meta.resolve(text)\n" }, row.links))
  write(root, { "ask.mjs": ASK, "questions.json": JSON.stringify(ROWS.flatMap((row, index) => row.texts.flatMap((text) => KINDS.map((kind) => [`${index} ${kind} ${text}`, fromOf(row, index), text, kind])))) })
  for (const conditions of ["", "browser"]) {
    const options = conditions === "" ? [] : [`--conditions=${conditions}`]
    told.set(conditions, JSON.parse(outputOf(process.execPath, ["--no-warnings", ...options, join(root, "ask.mjs"), join(root, "questions.json")])) as Readonly<Record<string, Told>>)
  }
}, 60_000)
afterAll(() => rmSync(root, { recursive: true, force: true }))

/** In the words of the child. Node has one error for each way of finding nothing. */
const said = (answer: NodeFile): string => (answer.is === "file" ? `${pathToFileURL(answer.path).href}${answer.query}` : answer.is)
const heard = (answer: Told): string => ("file" in answer ? answer.file : "builtin" in answer ? "builtin" : "none")

describe("nodeFile names the file that Node loads", () => {
  it.each(ROWS.map((row, index) => [row.name, row, index] as const))("%s", (_, row, index) => {
    const mine: string[] = []
    const nodes: string[] = []
    for (const text of row.texts) {
      for (const kind of KINDS) {
        const { answer, otherwise } = nodeFile(fromOf(row, index), text, kind)
        const browser = otherwise.find(({ conditions }) => conditions.join() === "browser")?.answer ?? answer
        const key = `${index} ${kind} ${text}`
        mine.push(`${kind} "${text}": ${said(answer)}, for a browser ${said(browser)}`)
        nodes.push(`${kind} "${text}": ${heard(told.get("")![key]!)}, for a browser ${heard(told.get("browser")![key]!)}`)
      }
    }
    expect(mine).toEqual(nodes)
  })

  it("an answer that is no path, and an address", () => {
    const from = fromOf(ROWS[0]!, 0)
    expect(nodeFile(from, "data:text/javascript,1", "import").answer.is).toBe("unknown")
    expect(nodeFile(from, "https://example.com/x.js", "import").answer.is).toBe("unknown")
    expect(nodeFile(from, pathToFileURL(join(folderOf(0), "s.mjs")).href, "import").answer).toEqual({ is: "file", path: join(folderOf(0), "s.mjs"), query: "" })
    expect(nodeFile(join(root, "gone.mjs"), "./v.mjs", "import").answer.is).toBe("unknown")
  })
})

describe("what is not the same in each Node is said, and not guessed", () => {
  it("names that begin with #/ (24.14 and 25.4)", () => {
    const folder = join(root, "slash")
    write(folder, { "package.json": pkg({ imports: { "#/*": "./*.mjs" } }), "v.mjs": AT, "a.mjs": "" })
    expect(nodeFile(join(folder, "a.mjs"), "#/v", "import").answer).toEqual({ is: "file", path: join(folder, "v.mjs"), query: "", note: expect.stringMatching(/24\.14/) as string })
  })

  it("the modules of Node that need no node:", () => {
    const from = fromOf(ROWS[0]!, 0)
    const names = JSON.parse(outputOf(process.execPath, ["-p", "JSON.stringify(require('module').builtinModules)"])) as ReadonlyArray<string>
    const wrong = names.filter((name) => !name.startsWith("node:")).filter((name) => nodeFile(from, name, "import").answer.is !== (name.startsWith("_stream_") ? "unknown" : "builtin"))
    expect(wrong).toEqual([])
  })

  it("conditions inside conditions", () => {
    const folder = join(root, "conditions")
    write(folder, { "package.json": pkg({ imports: { "#v": { dev: { browser: "./v1.mjs" }, browser: "./v2.mjs", types: "./v3.mjs", default: "./v3.mjs" } } }), ...V, "a.mjs": "" })
    const { answer, otherwise } = nodeFile(join(folder, "a.mjs"), "#v", "import")
    expect(said(answer)).toMatch(/v3\.mjs$/)
    expect(otherwise.map(({ conditions, answer: other }) => `${conditions.join("+")} ${said(other).slice(-6)}`)).toEqual(["dev+browser v1.mjs", "browser v2.mjs"])
  })

  it("a package.json that cannot be read", () => {
    const folder = join(root, "broken")
    write(folder, { "package.json": "{", "node_modules/p/package.json": "[]", "sub/package.json": "{}", "a.mjs": "", "sub/a.mjs": "" })
    expect(nodeFile(join(folder, "a.mjs"), "#v", "import").answer.is).toBe("unknown")
    expect(nodeFile(join(folder, "sub/a.mjs"), "p", "import").answer.is).toBe("unknown")
  })
})

describe("asking runs nothing", () => {
  it("not the file that is found, no hook of NODE_OPTIONS, and none that somebody registered", () => {
    const folder = join(root, "runs")
    const mark = join(folder, "ran")
    const RUNS = `import { writeFileSync } from "node:fs"\nwriteFileSync(${JSON.stringify(mark)}, "")\n`
    write(folder, {
      "package.json": pkg({ imports: { "#v": "./v1.mjs" } }), "a.mjs": RUNS, "v1.mjs": RUNS, "v2.mjs": AT,
      "node_modules/p/package.json": pkg({ exports: "./i.mjs" }), "node_modules/p/i.mjs": RUNS, "node_modules/p/package.js": RUNS,
      // It answers v2.mjs for everything that a.mjs asks.
      "hook.mjs": `import { registerHooks } from "node:module"\nglobalThis.asked = 0\nregisterHooks({ resolve(text, context, next) { if (text === "#v" || text === "p") { globalThis.asked++; return { url: new URL("./v2.mjs", import.meta.url).href, shortCircuit: true } } return next(text, context) } })\n`,
      "main.mjs": `import { createRequire } from "node:module"
import { nodeFile } from ${JSON.stringify(new URL("../src/node-file.ts", import.meta.url).href)}
const from = ${JSON.stringify(join(folder, "a.mjs"))}
const mine = ["import", "require"].flatMap((kind) => ["#v", "p"].map((text) => nodeFile(from, text, kind).answer.path))
const { asked } = globalThis
// The hook is there: Node itself does go through it.
await import("#v").catch(() => {})
console.log(JSON.stringify({ mine, asked, then: globalThis.asked }))
`,
    })
    const output = outputOf(process.execPath, ["--no-warnings", "--experimental-strip-types", join(folder, "main.mjs")], { env: { ...process.env, NODE_OPTIONS: `--import=${pathToFileURL(join(folder, "hook.mjs")).href}` } })
    const [v, p] = [join(folder, "v1.mjs"), join(folder, "node_modules/p/i.mjs")]
    expect(JSON.parse(output)).toEqual({ mine: [v, p, v, p], asked: 0, then: 1 })
    nodeFile(join(folder, "a.mjs"), "p", "import")
    expect(statSync(mark, { throwIfNoEntry: false })).toBeUndefined()
  })
})
