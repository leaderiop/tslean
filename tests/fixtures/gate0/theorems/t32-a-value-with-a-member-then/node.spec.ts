import { fromCaller } from "./main.ts"
const wide = { n: 1, then: (give: (v: { n: number }) => void): void => { give({ n: 2 }) } }
console.log("fromCaller({ n: 1, then }):", await fromCaller(wide))
