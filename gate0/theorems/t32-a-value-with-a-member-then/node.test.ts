import { fromCaller, inside } from "./main.ts"
const wide = { n: 1, then: (give: (v: { n: number }) => void): void => { give({ n: 2 }) } }
console.log("inside():", await inside(), "| fromCaller({ n: 1, then }):", await fromCaller(wide))
