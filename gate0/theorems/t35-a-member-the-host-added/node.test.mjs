import { compiled } from "../../js.mjs"
const { load } = compiled(import.meta.dirname), m = await load("main.js"), s = await load("state.js")
Math.ext = () => { s.L.push(3) }
m.call()
console.log("the host added Math.ext, after call(): count() is", s.count())
