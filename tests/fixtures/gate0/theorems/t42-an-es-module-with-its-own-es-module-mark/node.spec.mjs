import { createRequire } from "node:module"
import { compiled } from "../../js.mjs"
const { out } = compiled(import.meta.dirname), require = createRequire(import.meta.url)
let r; try { r = require(`${out}/main.js`).total(1) } catch (e) { r = `${e.code}: ${e.message.split("\n")[0].slice(0, 80)}` }
console.log("total(1):", r)
