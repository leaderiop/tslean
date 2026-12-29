import * as again from "./again.ts"
import * as other from "./other.ts"
import whole = require("./values.ts")
declare const require: (id: string) => any
// T-P6-609: each way in which code gets the object that holds the exports of a CommonJS file.
const set = (o: { written: number }): void => { o.written = 7 }
set(whole)
const { values }: { values: any } = again
values.written = 8
const holder = { whole }
;(holder.whole as { written: number }).written = 9
const given: unknown[] = [other]
void given
const loaded = require("./values.js")
loaded.written = 10
whole.take(again)
