import vm from "node:vm"
import * as p from "./index.ts"
let n = 0
const proxy: p.P = new Proxy({ a: 1 }, { get: () => ++n })
const getter: p.P = { get a() { return ++n } }
const inherited: p.P = Object.create({ a: 1 })
const other: Date = vm.runInNewContext("new Date(0)")
console.log("realm.2 twice(proxy):", p.twice(proxy), "| realm.3 twice(getter):", p.twice(getter), "| realm.6 spread(inherited):", p.spread(inherited), "| realm.7 dated(other realm):", p.dated(other))
