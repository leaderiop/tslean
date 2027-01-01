#!/usr/bin/env node
/**
 * Records the built-ins of the language that Node 22 does not have and Node 26 has (T-P6-830):
 *
 *   node scripts/node-lacks.mjs <node of 22.12> <node of 22.22.0> <node of 26.13.0>           writes packages/tsir/src/builtins/node-lacks.ts
 *   node scripts/node-lacks.mjs --check <the same three>                                      fails when the file says something else
 *   node scripts/node-lacks.mjs --running                                                     which entries of the file the Node that runs this has, as JSON
 *
 * The arguments are programs, each of another version. Of the newer one an empty context is asked, which has the language alone. Of the older ones the realm is
 * asked in which programs run: Node 22 adds `Symbol.dispose` itself, and an empty context of it does not have that. Both older ones must lack the same.
 */
import "./lib/handed-over.mjs"
import { spawnSync } from "node:child_process"
import { readFileSync, writeFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

const FILE = fileURLToPath(new URL("../packages/tsir/src/builtins/node-lacks.ts", import.meta.url))

/** Every member of every global, by its path: `Math.f16round`, `Map.prototype.getOrInsert`, `Iterator.prototype.@@dispose`. An object is walked where it is first met. */
const INVENTORY = `
  const names = (o) => Reflect.ownKeys(o).filter((k) => typeof o !== "function" || (k !== "arguments" && k !== "caller"))
  const text = (k) => typeof k === "symbol" ? "@@" + k.description.replace(/^(?:Symbol|nodejs)\\./, "") : k
  const found = [], seen = new Set()
  const walk = (at, o) => {
    if (o === null || (typeof o !== "object" && typeof o !== "function") || seen.has(o)) return
    seen.add(o)
    const inner = []
    for (const k of names(o)) {
      const path = at === "" ? text(k) : at + "." + text(k)
      found.push(path)
      const d = Object.getOwnPropertyDescriptor(o, k)
      if ("value" in d) inner.push([path, d.value])
    }
    for (const [path, value] of inner) walk(path, value)
  }
`
const LANGUAGE = `import vm from "node:vm"\n${INVENTORY}\nwalk("", vm.runInNewContext("globalThis")); console.log(JSON.stringify(found))`
const REALM = `${INVENTORY}\nwalk("", globalThis); console.log(JSON.stringify(found))`

function ask(program, code) {
  const { status, stdout, stderr } = spawnSync(program, ["--input-type=module", "-e", code], { encoding: "utf8", maxBuffer: 2 ** 28 })
  if (status !== 0) throw new Error(`${program}: ${stderr}`)
  return JSON.parse(stdout)
}

const args = process.argv.slice(2)
if (args.join() === "--running") {
  const listed = [...readFileSync(FILE, "utf8").matchAll(/^ {2}"(.+)",$/gm)].map(([, path]) => path)
  const has = new Set(ask(process.execPath, REALM))
  console.log(JSON.stringify({ entries: listed.length, has: listed.filter((path) => has.has(path)) }))
  process.exit(0)
}
const isCheck = args[0] === "--check"
const programs = isCheck ? args.slice(1) : args
if (programs.length !== 3) {
  console.error("node-lacks: three programs are needed: a Node 22.12, a Node 22.22.0 and a Node 26.13.0")
  process.exit(2)
}
const versions = programs.map((program) => ask(program, "console.log(JSON.stringify(process.versions.node))"))
const expected = ["22.12.0", "22.22.0", "26.13.0"]
if (versions.join() !== expected.join()) {
  console.error(`node-lacks: these are ${versions.join(", ")} and not ${expected.join(", ")}`)
  process.exit(2)
}
const language = ask(programs[2], LANGUAGE)
const lacking = programs.slice(0, 2).map((program) => {
  const has = new Set(ask(program, REALM))
  return language.filter((path) => !has.has(path))
})
if (lacking[0].join() !== lacking[1].join()) {
  console.error("node-lacks: 22.12.0 and 22.22.0 do not lack the same")
  process.exit(1)
}
const all = new Set(lacking[0])
// What is inside one that is missing is missing with it.
const outermost = lacking[0].filter((path) => !path.split(".").some((_, i, parts) => i > 0 && all.has(parts.slice(0, i).join("."))))
const text = `/** The built-ins of the language that Node 26.13.0 has and Node 22 does not (T-P6-830). Written by \`scripts/node-lacks.mjs\` from Node 22.12.0 and 22.22.0, which
 * lack the same. What is inside one of them is missing with it: ${all.size} members in all. \`@@name\` is the member under \`Symbol.name\`. */
export const NODE_22_LACKS: readonly string[] = [
${outermost.toSorted().map((path) => `  ${JSON.stringify(path)},\n`).join("")}]
`
if (!isCheck) writeFileSync(FILE, text)
else if (readFileSync(FILE, "utf8") !== text) {
  console.error("node-lacks: packages/tsir/src/builtins/node-lacks.ts does not say what these versions lack")
  process.exit(1)
}
console.log(`node-lacks: ${outermost.length} entries, ${all.size} members`)
