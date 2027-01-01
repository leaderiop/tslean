#!/usr/bin/env node
/** Whether `firstAwait` (`packages/front/src/lower/loads-the-project.ts`, T-P6-862) finds a top-level `await` in the ES modules of installed packages exactly where the engine does.
 *
 *   node --no-warnings --experimental-vm-modules scripts/await-against-engine.mjs <folder> [<folder> …]
 *
 * Reads every `.js` and `.mjs` file below the folders that is an ES module with the word `await`, runs none of them, and prints each on which the two differ. Exit 1 when one does. */
import "./lib/memory-limit.mjs"
import { readdirSync, readFileSync, realpathSync } from "node:fs"
import { join } from "node:path"
import { SourceTextModule } from "node:vm"
import { firstAwait } from "../packages/front/src/lower/loads-the-project.ts"

/** The exit code. */
function compare(folders) {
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
      engine = new SourceTextModule(text.replace(/^#!.*/, ""), { identifier: file }).hasTopLevelAwait()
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
process.exitCode = folders.length === 0 || SourceTextModule === undefined ? 2 : compare(folders)
