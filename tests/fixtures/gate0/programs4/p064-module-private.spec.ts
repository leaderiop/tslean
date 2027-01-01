import * as p from "./p064-module-private.ts"
for (const k of ["a", "c", "toString", "constructor", "__proto__", "hasOwnProperty"]) { p.get(k);  }
