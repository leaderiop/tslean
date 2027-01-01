import { compiled } from "../../js.mjs"
const { load } = compiled(import.meta.dirname), m = await load("main.js")
m.run(); await new Promise((r) => setTimeout(r, 100))
console.log("after run(): count() is", m.count(), "and field() is", m.field())
