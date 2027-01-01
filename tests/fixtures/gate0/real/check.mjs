/** Each theorem of tests/fixtures/gate0/real/<package>/proofs/P.lean, said again in JavaScript and tried in Node: 1,000 drawn calls each that reach its premise.
 *    node tests/fixtures/gate0/real/check.mjs [--n 1000] [--seed 1]
 *  The packages are those of fixtures/generality, compiled into .tmp/real-js. Exit 1: Node shows that a theorem is false, or too few calls reached a premise. Run it in any TZ. */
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
const load = (name, dir) => {
  const r = spawnSync(path.join(repo, "node_modules/.bin/tsc"), ["-p", path.join(repo, "fixtures/generality", dir, "tsconfig.ts-lean.json"), "--noEmit", "false", "--outDir", path.join(out, name), "--module", "commonjs", "--moduleResolution", "bundler", "--ignoreDeprecations", "6.0", "--rewriteRelativeImportExtensions", "true", "--target", "es2022", "--pretty", "false"], { encoding: "utf8" })
  if (!fs.existsSync(path.join(out, name))) throw new Error(r.stdout)
  fs.writeFileSync(path.join(out, name, "package.json"), '{"type":"commonjs"}')
  const require = createRequire(import.meta.url)
  const find = (f) => { const hit = fs.readdirSync(path.join(out, name), { recursive: true }).find((p) => path.basename(p) === `${f}.js`); if (hit === undefined) throw new Error(`no ${f}.js`); const file = path.join(out, name, hit); inner(file); return require(file) }
  return find
}
/** exports what a CommonJS file keeps to itself */
const inner = (file) => { let t = fs.readFileSync(file, "utf8"); if (t.includes("//gate0")) return; for (const m of t.matchAll(/^(?:const|function) ([A-Za-z_]\w*)/gm)) if (!["node", ...Object.keys({})].includes(m[1])) t += `\ntry { if (!("${m[1]}" in exports)) exports.${m[1]} = ${m[1]} } catch {}`; fs.writeFileSync(file, `${t}\n//gate0\n`) }
const cv = load("cv", "compare-versions@497a7e0"), sv = load("sv", "std-semver@f834d02"), tp = load("tp", "tempo@e80e7f2")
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
