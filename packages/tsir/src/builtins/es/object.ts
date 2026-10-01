import { registerArea } from "../catalogue.ts"
import type { RowSeed } from "../catalogue.ts"

// `Object`, `Reflect`, `JSON`, `Function`: no member of these owners has a
// translator facade row today, so no `FormId` applies to any of them. Every
// fact that matters — the mutating `Object`/`Reflect` statics, the reflective
// reads (`Object.keys`/`hasOwn`/…, `Reflect.get`/`has`/…, `JSON.stringify`),
// the realm-refused operations (`Object.defineProperty`, `Reflect.get`, …),
// the indirect `Function`/`CallableFunction`/`NewableFunction` invocations —
// is already ported into `catalogue.ts`'s cross-cutting tables (the single
// source each fact belongs to, since several of them name BOTH an `Object`
// static and a `Reflect` function side by side).
registerArea([] satisfies readonly RowSeed[])
