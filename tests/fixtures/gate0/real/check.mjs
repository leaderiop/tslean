/** Each theorem of tests/fixtures/gate0/real/<package>/proofs/P.lean, said again in JavaScript and tried in Node: 1,000 drawn calls each that reach its premise.
 *    node tests/fixtures/gate0/real/check.mjs [--n 1000] [--seed 1]
 *  The packages are those of fixtures/generality and of programsP, compiled into .tmp/real-js. Exit 1: Node shows that a theorem is false, or too few calls reached a premise. Run it in any TZ. */
import { spawnSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import { createRequire } from "node:module"
const repo = path.resolve(import.meta.dirname, "../../../..")
const arg = (n, d) => { const i = process.argv.indexOf(n); return i < 0 ? d : Number(process.argv[i + 1]) }
const N = arg("--n", 1000)
let state = arg("--seed", 1) >>> 0
const rnd = () => { state = (state + 0x6d2b79f5) >>> 0; let t = state; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32 }
const int = (lo, hi) => lo + Math.floor(rnd() * (hi - lo + 1))
const pick = (xs) => xs[int(0, xs.length - 1)]
const out = path.join(repo, ".tmp/real-js")
fs.rmSync(out, { recursive: true, force: true })
const load = (name, config) => {
  const r = spawnSync(path.join(repo, "node_modules/.bin/tsc"), ["-p", path.join(repo, config), "--noEmit", "false", "--outDir", path.join(out, name), "--module", "commonjs", "--moduleResolution", "bundler", "--ignoreDeprecations", "6.0", "--rewriteRelativeImportExtensions", "true", "--target", "es2022", "--pretty", "false"], { encoding: "utf8" })
  if (!fs.existsSync(path.join(out, name))) throw new Error(r.stdout)
  fs.writeFileSync(path.join(out, name, "package.json"), '{"type":"commonjs"}')
  const require = createRequire(import.meta.url)
  const find = (f) => { const hit = fs.readdirSync(path.join(out, name), { recursive: true }).find((p) => p === `${f}.js` || p.endsWith(`/${f}.js`)); if (hit === undefined) throw new Error(`no ${f}.js`); const file = path.join(out, name, hit); inner(file); return require(file) }
  return find
}
/** exports what a CommonJS file keeps to itself */
const inner = (file) => { let t = fs.readFileSync(file, "utf8"); if (t.includes("//gate0")) return; for (const m of t.matchAll(/^(?:const|function) ([A-Za-z_]\w*)/gm)) if (!["node", ...Object.keys({})].includes(m[1])) t += `\ntry { if (!("${m[1]}" in exports)) exports.${m[1]} = ${m[1]} } catch {}`; fs.writeFileSync(file, `${t}\n//gate0\n`) }
const cv = load("cv", "fixtures/generality/compare-versions@497a7e0/tsconfig.ts-lean.json"), sv = load("sv", "fixtures/generality/std-semver@f834d02/tsconfig.ts-lean.json"), tp = load("tp", "fixtures/generality/tempo@e80e7f2/tsconfig.ts-lean.json"), pk = load("pk", "tests/fixtures/gate0/programsP/tsconfig.json")
const cu = cv("utils"), va = cv("validate"), sh = sv("_shared"), di = sv("difference"), pr = sv("parse_range")
const t = (n) => tp(n)
const big = () => pick([0, 1, -1, 2, int(-20, 20), int(-1e6, 1e6), 9007199254740991, -9007199254740991, 9007199254740990, int(-9007199254740991, 9007199254740991)])
const PARTS = ["1", "0", "2", "10", "01", "x", "X", "*", "v", "a", "beta", "-", ".", ".", ".", "+", "", " ", "-rc.1", "^", "~", "é", "NaN", "9007199254740993", "0x10", "1e3", "\n"]
const text = () => rnd() < 0.3 ? `${int(0, 30)}.${int(0, 30)}.${int(0, 30)}${pick(["", "-a", "-a.1", "+b", "-0", "-01", "-.", "x", ".4"])}` : Array.from({ length: int(0, 6) }, () => pick(PARTS)).join("")
const time = () => pick([0, -1, 1, int(-864e13, 864e13), int(-3e12, 3e12), 8640000000000000, -8640000000000000, int(0, 2e12)])
const ids = () => Array.from({ length: pick([0, 0, 1, 2, 3]) }, () => pick(["a", "b", "", 0, 1, int(0, 99)]))
const threw = (f) => { try { f(); return undefined } catch (e) { return e } }
const date = (n) => new Date(n)
const same = Object.is
const SAFE = Number.MAX_SAFE_INTEGER
const safe = Number.isSafeInteger
const wrong = (...xs) => [true, ...xs, "premise"]
const mod = (a, m) => { const r = ((BigInt(a) % BigInt(m)) + BigInt(m)) % BigInt(m); return r === 0n && m < 0 ? -0 : Number(r) }
const floorOf = pk("std/math/modulo"), weeks = pk("daysToWeeks/index"), cut = pk("text/truncate"), rx = pk("path-to-regexp/index"), fl = pk("floating-ui/index"), un = pk("css-what/parse"), ih = pk("unstable_indexed_heap"), df = pk("datetime/difference")
const THEOREMS = {
  "compare-versions isWildcard_iff": () => { const s = pick(["*", "x", "X", text()]); return [(cu.isWildcard(s) === true) === ["*", "x", "X"].includes(s), s] },
  "compare-versions tryParse_text": () => { const s = text(); const r = cu.tryParse(s); return [typeof r !== "string" || r === s, s] },
  "compare-versions validateAndParse_tail": () => { const s = text(); let r; if (threw(() => { r = cu.validateAndParse(s) })) return [true, s, "premise"]; return [JSON.stringify([...r]) === JSON.stringify([...s.match(cu.semver)].slice(1)), s] },
  "compare-versions validate_semver": () => { const s = text(); return va.validate(s) ? [cu.semver.test(s), s] : [true, s, "premise"] },
  "compare-versions strict_six": () => [["1.2.3", "0.0.0-a.1+b", "01.2.3", "1.2", "", "1.2.3-01"].map((s) => va.validateStrict(s)).join() === "true,true,false,false,false,false", ""],
  "std-semver compareNumber_int": () => { const a = big(), b = rnd() < 0.2 ? a : big(); return [same(sh.compareNumber(a, b), a === b ? 0 : a < b ? -1 : 1), a, b] },
  "std-semver compareNumber_nan": () => { const a = pick([NaN, 0.5, Infinity, big()]); return [threw(() => sh.compareNumber(NaN, a)) instanceof Error, a] },
  "std-semver checkIdentifier_val": () => { const a = ids(), b = ids(); return [same(sh.checkIdentifier(a, b), a.length && !b.length ? -1 : !a.length && b.length ? 1 : 0), a, b] },
  "std-semver compareIdentifier_empty": () => [same(sh.compareIdentifier(undefined, undefined), 0), ""],
  "std-semver isValidNumber_int": () => { const i = big(); return [sh.isValidNumber(i) === (0 <= i && i <= 9007199254740991), i] },
  "std-semver isValidNumber_text": () => { const s = text(); return [sh.isValidNumber(s) === false, s] },
  "std-semver isValidString_num": () => { const n = pick([NaN, 0.5, Infinity, -0, big()]); return [sh.isValidString(n) === false, n] },
  "std-semver isValidString_empty": () => [sh.isValidString("") === false, ""],
  "std-semver parseNumber_valid": () => { const s = pick([text(), String(big()), " 7 ", "", "Infinity"]); let n; if (threw(() => { n = sh.parseNumber(s, "e") })) return [true, s, "premise"]; return [sh.isValidNumber(n) === true, s] },
  "std-semver difference_major": () => { const a = big(), b = big(); if (a === b) return [true, a, "premise"]; return [di.difference({ major: a, minor: big(), patch: big() }, { major: b, minor: big(), patch: big(), build: ["x"] }) === "major", a, b] },
  "std-semver wildcard_major": () => { const c = { major: big(), minor: pick([NaN, 1]), patch: pick([NaN, 1]), prerelease: pick([[], ["a"]]), build: pick([[], ["b"]]) }; return [sh.isWildcardComparator(c) === false, c] },
  "std-semver wildcard_none": () => [pr.isWildcard(undefined) === true, ""],
  "tempo diffRound_int": () => { const i = big(); return [same(t("diffRound").diffRound(i), i), i] },
  "tempo isEqual_dates": () => { const a = time(), b = rnd() < 0.3 ? a : time(); return [t("isEqual").isEqual(date(a), date(b)) === (a === b), a, b] },
  "tempo isBefore_dates": () => { const a = time(), b = rnd() < 0.3 ? a : time(); return [t("isBefore").isBefore(date(a), date(b)) === (a < b), a, b] },
  "tempo isAfter_dates": () => { const a = time(), b = rnd() < 0.3 ? a : time(); return [t("isAfter").isAfter(date(a), date(b)) === (b < a), a, b] },
  "tempo diffMilliseconds_dates": () => { const a = time(), b = time(); if (!Number.isSafeInteger(a - b)) return [true, a, "premise"]; return [same(t("diffMilliseconds").diffMilliseconds(date(a), date(b)), a - b), a, b] },
  "tempo sameYear_self": () => { const a = time(); return [t("sameYear").sameYear(date(a), date(a)) === true, a] },
  "tempo offsetLength": () => [["+05:30", "-0530", "+05:30:10", "+053010"].map((s) => t("common").fixedLengthByOffset(s)).join() === "6,5,9,8", ""],
  "packages clamp_int": () => { const a = big(), lo = big(), hi = big(); if (lo > hi) return wrong(a, lo, hi); return [same(pk("math/clamp").clamp(a, lo, hi), a < lo ? lo : a > hi ? hi : a), a, lo, hi] },
  "packages clamp_wrong": () => { const a = pick([big(), NaN, 0.5, -0, Infinity]), lo = big(), hi = big(); if (hi >= lo) return wrong(a, lo, hi); return [threw(() => pk("math/clamp").clamp(a, lo, hi)) instanceof Error, a, lo, hi] },
  "packages modulo_int": () => { const a = big(), m = pick([big(), int(-9, 9)]); if (m === 0) return wrong(a, m); return [same(floorOf.modulo(a, m), mod(a, m)), a, m] },
  "packages lerp_ends": () => { const a = big(), b = big(); if (!safe(b - a)) return wrong(a, b); const { lerp } = pk("math/lerp"); return [same(lerp(a, b, 1), b) && (b < a || same(lerp(a, b, 0), a)), a, b] },
  "packages inverseLerp_ends": () => { const a = big(), b = big(); if (a === b || !safe(b - a)) return wrong(a, b); return [same(pk("math/inverseLerp").inverseLerp(a, b, b), 1), a, b] },
  "packages inverseLerp_point": () => { const a = big(), v = pick([NaN, 0.5, -0, big()]); return [same(pk("math/inverseLerp").inverseLerp(a, a, v), 0), a, v] },
  "packages daysToWeeks_mul": () => { const k = pick([0, int(-50, 50), int(-1286742750677284, 1286742750677284)]); return [same(weeks.daysToWeeks(k * 7), k), k] },
  "packages weeksToDays_neg_zero": () => [same(pk("weeksToDays/index").weeksToDays(-0), -0), ""],
  "packages weeks_there_and_back": () => { const k = pick([0, int(-50, 50), int(-1286742750677284, 1286742750677284)]); return [same(weeks.daysToWeeks(pk("weeksToDays/index").weeksToDays(k)), k), k] },
  "packages leap": () => { const y = pick([int(-3000, 3000), 100 * int(-99, 99), big()]); return [pk("datetime/is_leap").isLeap(y) === ((y % 4 === 0 && y % 100 !== 0) || y % 400 === 0), y] },
  "packages months_self": () => { const t = time(); return [same(df.calculateMonthsDifference(date(t), date(t)), 0), t] },
  "packages truncate_keeps": () => { const s = pick([text(), "a\u{1F600}b", ""]), n = int(1, 12), position = pick(["start", "middle", "end"]); if (s.length > n) return wrong(s, n); return [cut.truncate(s, n, pick([undefined, { position }, { position, suffix: text() }])) === s, s, n] },
  "packages truncate_nothing": () => { const s = text(); return [cut.truncate(s, 0, pick([undefined, { suffix: text() }])) === "", s] },
  "packages truncate_negative": () => { const s = text(), n = pick([-1, int(-99, -1), -SAFE]); return [threw(() => cut.truncate(s, n)) instanceof RangeError, s, n] },
  "packages escapeChar_length": () => { const c = text(); return [pk("unstable_escape_css").escapeChar(c) === `\\${c}`, c] },
  "packages funescape_space": () => { const e = pick([text(), "31", "0", "d800", "110000"]); if (e === "") return wrong(e); return [un.funescape(text(), e, pick([" ", "", "\n"])) === e, e] },
  "packages funescape_empty": () => [un.funescape(text(), "", pick([undefined, " "])) === "\ufffd", ""],
  "packages negate_turns": () => { const a = text(), b = text(); if (b.length <= a.length) return wrong(a, b); return [rx.negate(a, b) === rx.negate(b, a), a, b] },
  "packages quoted": () => [["", "a", "a\"b", "\\", "\"\\\""].map((s) => rx.quoteName(s)).join("|") === ["\"\"", "\"a\"", "\"a\\\"b\"", "\"\\\\\"", "\"\\\"\\\\\\\"\""].join("|"), ""],
  "packages escaped": () => [["/a.b", "", "(x|y)*", "é$"].map((s) => rx.escape(s)).join("~") === ["\\/a\\.b", "", "\\(x\\|y\\)\\*", "é\\$"].join("~"), ""],
  "packages axis_twice": () => { const a = pick(["x", "y"]); return [fl.getOppositeAxis(fl.getOppositeAxis(a)) === a, a] },
  "packages rect_edges": () => { const r = { x: big(), y: big(), width: big(), height: big() }; if (!safe(r.x + r.width) || !safe(r.y + r.height)) return wrong(r); const g = fl.rectToClientRect(r); return [same(g.right, r.x + r.width) && same(g.bottom, r.y + r.height) && same(g.left, r.x) && same(g.top, r.y) && ["x", "y", "width", "height"].every((k) => same(g[k], r[k])), r] },
  "packages parent_of_children": () => { const i = pick([int(0, 99), int(0, 4503599627370489), 4503599627370489]), { getParentIndex } = pk("data_structures/binary_heap"); return [same(getParentIndex(2 * i + 1), i), i] },
  "packages priority_nan": () => [threw(() => ih.checkPriority(NaN)) instanceof Error, ""],
  "packages priority_int": () => { const i = big(); return [threw(() => ih.checkPriority(i)) === undefined, i] },
}
let bad = 0
let short = 0
for (const [name, f] of Object.entries(THEOREMS)) {
  let skipped = 0
  let wrong
  let reached = 0
  for (let i = 0; reached < N && i < 100 * N; i++) { const r = f(); if (r.at(-1) === "premise") skipped++; else { reached++; if (!r[0]) wrong ??= r } }
  if (reached < N) { short++; console.log(`SHORT ${name}: only ${reached} calls reached the premise`) }
  if (wrong) bad++
  console.log(`${wrong ? "FALSE" : "holds"} ${name}: ${reached} calls, and ${skipped} more that the premise leaves out${wrong ? ` ${JSON.stringify(wrong)}` : ""}`)
}
console.log(`node ${process.version}, TZ ${process.env.TZ ?? "of the machine"}: ${Object.keys(THEOREMS).length} theorems, ${bad} false`)
process.exit(bad || short ? 1 : 0)
