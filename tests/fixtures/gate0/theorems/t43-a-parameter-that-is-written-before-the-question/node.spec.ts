import { own } from "./main.ts"
console.log("own:", own(Object.defineProperty({ a: 1 }, "k", { value: 1 }), "k", false))
