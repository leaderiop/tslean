import { parseCookie, stringifyCookie } from "./cookie/index.ts"
import { parse as css, stringify } from "./css-what/index.ts"
import { addLeadingZeros } from "./date-fns/_lib/addLeadingZeros/index.ts"
import { daysToWeeks } from "./date-fns/daysToWeeks/index.ts"
import { monthsToYears } from "./date-fns/monthsToYears/index.ts"
import { millisecondsToHours } from "./date-fns/millisecondsToHours/index.ts"
import { inverseLerp } from "./es-toolkit/math/inverseLerp.ts"
import { lerp } from "./es-toolkit/math/lerp.ts"
import { getAlignment, rectToClientRect } from "./floating-ui/index.ts"
import { match, pathToRegexp } from "./path-to-regexp/index.ts"
import { BinaryHeap } from "./std/data_structures/binary_heap.ts"
import { dayOfYear, dayOfYearUtc } from "./std/datetime/day_of_year.ts"
import { difference } from "./std/datetime/difference.ts"
import { isLeap, isUtcLeap } from "./std/datetime/is_leap.ts"
import { weekOfYear } from "./std/datetime/week_of_year.ts"
import { escapeCss } from "./std/html/unstable_escape_css.ts"
import { parse as ini } from "./std/ini/parse.ts"
import { clamp } from "./std/math/clamp.ts"
import { modulo } from "./std/math/modulo.ts"
import { roundTo } from "./std/math/round_to.ts"
import { truncate } from "./std/text/truncate.ts"
const tried = (f: () => unknown) => { try { f() } catch { /* the throw is compared too */ } }
for (const a of [0, -0, 1, -1, 7, -7, 12, 24, 3600000, 0.5, NaN, Infinity, 9007199254740991]) {
  for (const b of [0, -0, 1, 3, -3, 12, Infinity, NaN]) { modulo(a, b); lerp(a, b, 0); lerp(a, b, 1); lerp(a, b, 0.5); inverseLerp(a, b, 3); tried(() => clamp(a, b, 5)); tried(() => roundTo(a, b)); addLeadingZeros(a, 3) }
  daysToWeeks(a); monthsToYears(a); millisecondsToHours(a); isLeap(a)
}
for (const s of ["a=1; b=2", "a=1;b", "=x; c=%41", "", "a = 1 ; d=\"q\""]) tried(() => parseCookie(s))
tried(() => stringifyCookie({ a: "1", b: "x y" }))
for (const s of ["#a\\31 b", ".x\\41", "a[b='c\\\"d']", "\\0 ", "\\d800 x", "\\110000 y", "#-", "#\\-1a", "p::before"]) tried(() => stringify(css(s)))
for (const p of ["top", "top-start", "left-end"] as const) getAlignment(p)
rectToClientRect({ x: 1, y: -0, width: 3, height: 4 })
for (const p of ["/a/:id", "/a{/:b}", "/*rest", "/:\"x y\"-:z", "/a.b"]) { tried(() => pathToRegexp(p)); tried(() => match(p)("/a/1")) }
const heap = new BinaryHeap<number>(); for (const n of [3, 1, 2, 5, 4]) heap.push(n); heap.pop()
for (const t of [0, 951782400000, 951868799999, 978220800000, 1104537600000, -2208988800000, 8640000000000000, NaN]) { const d = new Date(t); tried(() => dayOfYear(d)); tried(() => dayOfYearUtc(d)); tried(() => weekOfYear(d)); isLeap(d); isUtcLeap(d); tried(() => difference(d, new Date(0))) }
for (const s of ["a b", "1a", "-", "\0", "é", "\u{1F600}"]) escapeCss(s)
tried(() => ini("a=1\n[b]\nc=2\n;x\n[d"))
for (const s of ["abcdef", "a\u{1F600}b\u{1F600}c", ""]) for (const n of [0, 1, 2, 3, 4, 9, -1, 1.5]) for (const position of ["start", "middle", "end"] as const) { tried(() => truncate(s, n, { position })); tried(() => truncate(s, n, { position, suffix: "\u{1F600}" })) }
