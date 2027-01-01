import path from "node:path"
import { compiled } from "../../js.mjs"
const { load, out } = compiled(import.meta.dirname), m = await load("main.js"), s = await load("state.js")
m.change(`import(${JSON.stringify(path.join(out, "state.js"))}).then((s) => s.L.push(3))`); await new Promise((r) => setTimeout(r, 100))
console.log("after change(): count() is", s.count())
