import { createRequire } from "node:module"
import { compiled } from "../../js.mjs"
const { out } = compiled(import.meta.dirname), require = createRequire(import.meta.url)
for (const [file, call] of [["main", (m) => m.next(1)], ["paths", (m) => m.inside("a")]]) { let r; try { r = call(require(`${out}/${file}.js`)) } catch (e) { r = `${e.name}: ${e.message}` } console.log(`${file}.js:`, r) }
