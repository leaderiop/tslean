#!/usr/bin/env node
// T-P2-46: the identifier-like tokens of the pinned Lean toolchain, dumped
// from the real token table (`Lean.Parser.getTokenTable`) in the environment
// the emitted corpus is elaborated in (`TsLean`, `TsLean.Value`, the corpus
// externals and shapes, with `open TsLean` active) and in that of a proof that
// says `import Lean` besides, which has more tokens: a generated name must be
// readable in both. Written to
// `packages/translate/src/lean-tokens.ts`. `--check` fails when the committed
// table differs from the toolchain's. Deterministic: the tokens are sorted by
// UTF-16 code units and the file carries no timestamp. The table also has the
// words that are no token and that a parser reads as syntax at one of the
// places where a name is written (`let rec`; T-P6-276).
import "./lib/handed-over.mjs"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { processToolchain, resolveLake } from "../packages/cli/src/lean/index.ts"
import { leanRunText } from "./lib/lean-run.mjs"

const REPO = resolve(import.meta.dirname, "..")
const OUT = join(REPO, "packages/translate/src/lean-tokens.ts")
const check = process.argv.includes("--check")

/** Lean's identifier alphabet (Lean `isIdFirst`/`isIdRest`, `isLetterLike`,
 * `isSubScriptAlnum`): a token spelled only with these characters (and not
 * starting with a digit) is one a TypeScript name could collide with. */
const idFirst = (c) => /[A-Za-z_]/.test(c) || isLetterLike(c.codePointAt(0))
const idRest = (c) => idFirst(c) || /[0-9'!?]/.test(c) || isSubScriptAlnum(c.codePointAt(0))
function isLetterLike(u) {
  return (0x3b1 <= u && u <= 0x3c9 && u !== 0x3bb) || (0x391 <= u && u <= 0x3a9 && u !== 0x3a0 && u !== 0x3a3) ||
    (0x3ca <= u && u <= 0x3fb) || (0x1f00 <= u && u <= 0x1ffe) || (0x2100 <= u && u <= 0x214f) || (0x1d49c <= u && u <= 0x1d59f)
}
function isSubScriptAlnum(u) {
  return (0x2080 <= u && u <= 0x2089) || (0x2090 <= u && u <= 0x209c) || (0x1d62 <= u && u <= 0x1d6a)
}

/** The places where the translator writes a name (`@`), one command each. A word that is no token can still be syntax at one of them:
 * `rec` after `let` (`let rec`; T-P6-276). */
const PLACES = [
  "def @ (a : Nat) : Nat := a",
  "def f (@ : Nat) (a : Nat) (@ : Nat) : Nat := g @ a @",
  "def f := fun (@ : Nat) => @",
  "def f := fun @ => g @ (@) [@, @] (@, @)",
  "def f := @.a.@ (x).@ x.1.@",
  "def f := do\n  let @ := @\n  let @ : Nat := @\n  let mut @ := @\n  let mut @ : Nat := @\n  @ := @\n  @.a := @",
  "def f := do\n  let @ ← @\n  let @ : Nat ← @ a\n  let mut @ ← @\n  @ ← @\n  @ a\n  @",
  "def f := do\n  let (@, a, @) := @\n  let (@, @) ← @\n  let (some @) := @ | return @\n  let @ :: @ := @ | return @",
  "def f := do\n  for @ in @ do\n    @ a\n  if @ then\n    return @\n  else\n    return @",
  "def f := do\n  match @ with\n  | .@ @ => return @\n  | U.@ @ => pure @\n  | @ => @",
  "def f := let @ := @; have @ := @; let @ : Nat := @; if @ then @ else @",
  "def f := ({ @ := @, a := @, @ := a } : @)",
  "def f := { x with @ := @, @ := @ }",
  "structure @ where\n  @ : @\n  @ : List @\n  deriving Repr",
  "inductive @ where\n  | @\n  | @ (@ : @)\n  | @ : @ → @\n  deriving Repr",
  "abbrev @ := @",
  "mutual\n  def @ (@ : Nat) : Nat := @\n  partial_fixpoint\nend",
  "namespace A.@.b",
  "tsl_monotone @ {ε} (f _ f)",
]

/** The words of the environment's parsers that are no token (`nonReservedSymbol`), and the ones of `PLACES` that Lean reads
 * otherwise than the same name in guillemets, or not at all. */
const PLACE_WORDS = [
  "def wordsOf (e : Lean.Expr) (acc : Std.HashSet String) : Std.HashSet String := match e with",
  "  | .app f a =>",
  "    let own := [``Lean.ParserDescr.nonReservedSymbol, ``Lean.Parser.nonReservedSymbol, ``Lean.Parser.nonReservedSymbolNoAntiquot].any e.getAppFn.isConstOf",
  "    wordsOf a <| wordsOf f <| match own, e.getAppArgs[0]? with | true, some (Lean.Expr.lit (.strVal s)) => acc.insert s.trimAscii.toString | _, _ => acc",
  "  | .lam _ t b _ | .forallE _ t b _ => wordsOf b (wordsOf t acc)",
  "  | .letE _ t v b _ => wordsOf b (wordsOf v (wordsOf t acc))",
  "  | .mdata _ b | .proj _ _ b => wordsOf b acc",
  "  | _ => acc",
  "partial def sameSyntax : Lean.Syntax → Lean.Syntax → Bool",
  "  | .missing, .missing => true",
  "  | .atom _ a, .atom _ b => a == b",
  "  | .ident _ _ a _, .ident _ _ b _ => a == b",
  "  | .node _ k as, .node _ l bs => k == l && as.size == bs.size && (as.zip bs).all fun (a, b) => sameSyntax a b",
  "  | _, _ => false",
  "open Lean Elab Command in",
  "def placeWords (places : List String) : CommandElabM (List String) := do",
  "  let env ← getEnv",
  "  let parsers := [``Lean.Parser.Parser, ``Lean.Parser.TrailingParser, ``Lean.ParserDescr, ``Lean.TrailingParserDescr]",
  "  let words := env.constants.fold (init := ({} : Std.HashSet String)) fun acc _ c =>",
  "    match c.value? (allowOpaque := true) with",
  "    | some v => if parsers.any c.type.getUsedConstants.contains then wordsOf v acc else acc",
  "    | none => acc",
  "  let parsed (text : String) := Lean.Parser.runParserCategory env `command text",
  "  for place in places do",
  "    if let .error e := parsed (place.replace \"@\" \"«rec»\") then throwError \"a place that is no Lean: {place}: {e}\"",
  "  return words.toList.filter fun word => places.any fun place =>",
  "    match parsed (place.replace \"@\" word), parsed (place.replace \"@\" s!\"«{word}»\") with",
  "    | .ok read, .ok quoted => !sameSyntax read quoted",
  "    | _, _ => true",
]

/** The token table of the corpus environment, and the words that are syntax at a place only: the libraries built, then a program elaborated through the
 * `LeanToolchain` port that writes the table to a file of a private temp directory (D-12 L1). */
function dump() {
  const lean = processToolchain(resolveLake())
  const dir = mkdtempSync(join(tmpdir(), "lean-tokens-"))
  const [out, words] = [join(dir, "tokens.txt"), join(dir, "words.txt")]
  const text = [
    "import Lean",
    "import TsLean",
    "import TsLean.Value",
    "import TsLeanCorpus.External",
    "import TsLeanCorpus.Shapes",
    "open TsLean",
    ...PLACE_WORDS,
    "open Lean Elab Command in",
    "#eval show CommandElabM Unit from do",
    "  let toks := (Lean.Parser.getTokenTable (← getEnv)).findPrefix \"\"",
    `  IO.FS.writeFile ${JSON.stringify(out)} (String.intercalate "\\n" toks.toList)`,
    `  IO.FS.writeFile ${JSON.stringify(words)} (String.intercalate "\\n" (← placeWords [${PLACES.map((place) => JSON.stringify(place)).join(", ")}]))`,
    "",
  ].join("\n")
  try {
    const build = lean.build(REPO, ["TsLean", "TsLean.Value", "TsLeanCorpus.External", "TsLeanCorpus.Shapes"])
    if (build.exit !== 0) throw new Error(`lake build failed:\n${leanRunText(build)}`)
    const run = lean.elaborate(REPO, { name: "tokens", file: "Tokens.lean", text })
    if (run.exit !== 0) throw new Error(`the token dump failed:\n${leanRunText(run)}`)
    const read = (file) => readFileSync(file, "utf8").split("\n").filter((t) => t !== "")
    return { tokens: read(out), words: read(words) }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

const dumped = dump()
const named = (words) => [...new Set(words)]
  .filter((t) => [...t].length > 0 && idFirst([...t][0]) && [...t].every(idRest))
  .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
const tokens = named([...dumped.tokens, ...dumped.words])
const words = tokens.filter((word) => !dumped.tokens.includes(word))
const text = `// GENERATED by scripts/gen-lean-tokens.mjs from the pinned Lean toolchain's
// token table and parsers (with \`open TsLean\`); do not edit. Regenerate with
// \`node scripts/gen-lean-tokens.mjs\`, verify with \`--check\` (T-P2-46).

/** Every token of the corpus environment spelled only with Lean identifier
 * characters, and every word that is no token and that Lean still reads as
 * syntax at one of the places where a name is written (\`let rec\`; T-P6-276):
 * a name with one of these spellings is not an identifier there. */
export const LEAN_IDENT_TOKENS: ReadonlySet<string> = new Set([
${tokens.map((t) => `  ${JSON.stringify(t)},`).join("\n")}
])
`
if (check) {
  let committed = ""
  try { committed = readFileSync(OUT, "utf8") } catch { /* missing */ }
  if (committed !== text) {
    console.error(`${OUT}: differs from the toolchain's token table (${tokens.length} names, ${words.length} of them no token); run node scripts/gen-lean-tokens.mjs`)
    process.exit(1)
  }
  console.log(`lean-tokens: ${tokens.length} names that are no identifier, ${words.length} of them no token (${words.join(", ")}), committed table matches the toolchain`)
} else {
  writeFileSync(OUT, text)
  console.log(`lean-tokens: wrote ${tokens.length} names that are no identifier, ${words.length} of them no token (${words.join(", ")})`)
}
