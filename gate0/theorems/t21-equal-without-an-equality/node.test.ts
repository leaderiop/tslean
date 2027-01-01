import { mk } from "./index.ts"
const o = mk()
console.log("mk() is in the list [mk()]:", [mk()].includes(o), "| mk() === mk():", mk() === mk())
