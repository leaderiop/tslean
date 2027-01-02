#!/usr/bin/env node
/** Whether `firstAwait` (`packages/front/src/lower/loads-the-project.ts`, T-P6-862) finds a top-level `await` in the ES modules of installed packages exactly where the engine does.
 *
 *   node --no-warnings --experimental-vm-modules scripts/await-against-engine.mjs <folder> [<folder> …]
 *
 * Reads every `.js` and `.mjs` file below the folders that is an ES module with the word `await`, runs no line of them, and prints each on which the two differ. Exit 1 when one does. */
import "./lib/memory-limit.mjs"
import { readdirSync, readFileSync, realpathSync } from "node:fs"
import { join } from "node:path"
import { SourceTextModule, SyntheticModule } from "node:vm"
import { firstAwait } from "../packages/front/src/lower/loads-the-project.ts"

/** Whether the engine waits in this module; throws where it does not read it. Node 22 has no `hasTopLevelAwait`, so a `throw` stands before the first line:
 * a module that does not wait has failed when `evaluate` returns, and one that waits fails later. What it imports is one empty module with each name that it asks for. */
async function waitsIn(text, identifier) {
  const code = `throw 0;${text.replace(/^#!.*/, "")}`
  const names = new Set()
  for (;;) {
    const module = new SourceTextModule(code, { identifier })
    const empty = new SyntheticModule([...names], () => {})
    try {
      await module.link(() => empty)
    } catch (error) {
      const name = /does not provide an export named '(.*)'$/s.exec(error.message)?.[1]
      if (name === undefined || names.has(name)) throw error
      names.add(name)
      continue
    }
    const end = module.evaluate()
    const waits = module.status !== "errored"
    await end.catch(() => {})
    return waits
  }
}

/** The exit code. */
async function compare(folders) {
  const files = new Set(folders.flatMap((folder) => readdirSync(folder, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile() && /\.m?js$/.test(entry.name)).map((entry) => realpathSync(join(entry.parentPath, entry.name)))))
  let asked = 0
  let waits = 0
  let unread = 0
  let different = 0
  for (const file of files) {
    const text = readFileSync(file, "utf8")
    if (!/\bawait\b/.test(text) || !/^(?:import|export)\b/m.test(text)) continue
    let engine
    try {
      engine = await waitsIn(text, file)
    } catch {
      unread += 1
      continue
    }
    asked += 1
    if (engine) waits += 1
    const at = firstAwait(text)
    if (engine === (at !== undefined)) continue
    different += 1
    console.log(`${file}: the engine ${engine ? "waits" : "does not wait"}${at === undefined ? "" : `, the front end at line ${text.slice(0, at).split("\n").length}`}`)
  }
  console.log(`await-against-engine: ${files.size} files, ${asked} ES modules with the word, ${waits} wait, ${unread} that the engine does not read, ${different} different`)
  return different === 0 ? 0 : 1
}

const folders = process.argv.slice(2)
if (folders.length === 0 || SourceTextModule === undefined) console.error("await-against-engine: node --no-warnings --experimental-vm-modules scripts/await-against-engine.mjs <folder> [<folder> …]")
process.exitCode = folders.length === 0 || SourceTextModule === undefined ? 2 : await compare(folders)
