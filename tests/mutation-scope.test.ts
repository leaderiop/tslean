// The committed front scope of the mutation gate (D-16, T-P2-154): `.plan/mutation-scope.json`.
//
// Convention (D-16 Deliverable 1, one convention for the whole file): each list holds EXACT repository-relative paths of
// `packages/front/src/**/*.ts` files, sorted, no globs (`ownership/**` and `registry/**` are expanded), no `*.d.ts`
// (Stryker's mutate scope is `*.ts` minus `*.d.ts`, so `registry/node-registry.d.ts` and `write-fs.d.ts` are in neither
// list). An exact list is Stryker's `mutate` as it stands and the verifier's exact scope (parseScope refuses globs).
// Every tracked front source file is in exactly one list; a new file goes to front-core (D-16 decision 2a), and moving
// one out of core needs a panel decision, which is why the lists are pinned here member by member.
import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { ATTESTED_SCOPE, SCOPES, SCOPE_PATH, parseScopeFile, scopeCoverage } from "../scripts/mutation-ledger.mjs"
import { outputOf } from "./support/run-command.mjs"

const ROOT = path.resolve(import.meta.dirname, "..")
const TEXT = readFileSync(path.join(ROOT, SCOPE_PATH), "utf8")
const front = (files: string[]): string[] => files.map((file) => `packages/front/src/${file}`)

/** The D-16 front-core members (decision 2a), expanded, plus every later new front source file (core by default, decision 2a):
 * `types/brand.ts` (T-P6-71, new code, not part of the `types.ts` split), `types/substitution.ts` (T-P6-65, new code),
 * `adapters/effect-brand.ts` (T-P6-827, new code), `adapters/effect-match.ts` and `adapters/effect-match-place.ts` (T-P6-825, new code), `lower/case-label.ts` (T-P6-825, out of `lower/stmt.ts`),
 * `external-reads.ts` (T-P6-89, new code), `ownership/callers.ts` (T-P6-110, new code), `lower/claimed-results.ts`
 * (T-P6-301, new code), `foreign-writes.ts`, `foreign-reach.ts` and `object-names.ts` (T-P6-302, new code),
 * `no-prototype.ts` (T-P6-423, new code), `own-keys.ts` (T-P6-839, new code), `ownership/value-kind.ts` and `ownership/made-by-program.ts` (T-P6-843, new code), `ownership/library-object.ts` (T-P6-846, new code), `hidden-then.ts` (T-P6-844, new code), `builtin-at.ts` (T-P6-321, new code), `class-members.ts` (T-P6-320, new code), `types/other-modules.ts` (T-P6-413, new code), `types/plain-types.ts` (T-P6-647, new code), `types/declared-values.ts` (T-P6-678, new code), `annotation-places.ts` (T-P6-681, new code),
 * `lower/expr/callback-place.ts` (T-P6-334, new code), `lower/syntax-shape.ts` (T-P6-489, new code), `lower/shown-value.ts` (T-P6-560, new code), `type-predicates.ts` and `predicate-uses.ts` (T-P6-592, new code), `predicate-proof.ts` (T-P6-596, new code), `comments.ts` (T-P6-357, new code), `callback-arguments.ts` and
 * `lower/expr/own-parameters.ts` (T-P6-303, new code), `adapters/node-resolve.ts` (T-P6-467, new code), `compiler-options.ts`
 * (T-P6-542, new code), `lower/node-exports.ts` and `lower/node-modules.ts` (T-P6-522, new code),
 * `project-references.ts` (T-P6-545, new code), `node-file.ts` and `imported-files.ts` (T-P6-546, new code),
 * `script-files.ts` (T-P6-563, new code), `declared-twice.ts` (T-P6-679, new code), `silenced-errors.ts` (T-P6-762, new code), `caught-overflow.ts` (T-P6-312, new code), `lower/written-names.ts` (T-P6-682, new code), `types/member-order.ts` (T-P6-504, new code), `lower/function-through-a-key.ts` (T-P6-461, new code),
 * `lower/load-order.ts` (T-P6-543, new code), `keyed-reads.ts`, `lower/project-code.ts` and `lower/visible-calls.ts` (T-P6-498, new code),
 * `lower/built-in-source.ts`, `lower/built-in-unshown.ts`, `lower/built-in-writes.ts` and `lower/changed-built-in.ts` (T-P6-490, new code),
 * `lower/text-makers.ts` and `lower/text-harmless.ts` (T-P6-585, new code), `lower/node-globals.ts` (T-P6-533, new code),
 * `lower/typeof-test.ts` (T-P6-574, out of `function-through-a-key.ts`), `export-names.ts` (T-P6-643, new code), `form-names.ts` (T-P6-330, new code),
 * `lower/exports-object.ts` and `lower/file-kind.ts` (T-P6-609, new code), `lower/unread-code.ts` and `lower/node-global-members.ts` (T-P6-521, new code),
 * `lower/node-lacks.ts` (T-P6-830, new code), `adapters/effect-schema.ts` (T-P6-802, new code), `node-syntax.ts` (T-P6-505, new code),
 * `unlinked-names.ts` (T-P6-826, new code), `adapters/effect-copies.ts` (T-P6-859, out of `effect-release.ts`),
 * `node-reads.ts` and `node-reads-child.ts` (T-P6-860, new code), `lower/failing-load.ts` (T-P6-847, new code), `lower/required-modules.ts` (T-P6-862, new code),
 * `compiler-runs.ts` (T-P6-867, new code). */
const FRONT_CORE = front([
  "adapters/effect-brand.ts",
  "adapters/effect-copies.ts",
  "adapters/effect-match-place.ts",
  "adapters/effect-match.ts",
  "adapters/effect-release.ts",
  "adapters/effect-schema.ts",
  "adapters/effect-syntax.ts",
  "adapters/effect-types.ts",
  "adapters/effect.ts",
  "adapters/node-resolve.ts",
  "annotation-places.ts",
  "builtin-at.ts",
  "callback-arguments.ts",
  "caught-overflow.ts",
  "class-members.ts",
  "comments.ts",
  "compiler-options.ts",
  "compiler-runs.ts",
  "declaration-text.ts",
  "declared-twice.ts",
  "declared-types.ts",
  "documented-contracts.ts",
  "effects.ts",
  "export-names.ts",
  "external-reads.ts",
  "foreign-reach.ts",
  "foreign-writes.ts",
  "form-names.ts",
  "held-early.ts",
  "hidden-then.ts",
  "imported-files.ts",
  "keyed-reads.ts",
  "lower/built-in-source.ts",
  "lower/built-in-unshown.ts",
  "lower/built-in-writes.ts",
  "lower/call-flows.ts",
  "lower/case-label.ts",
  "lower/changed-built-in.ts",
  "lower/claimed-results.ts",
  "lower/closure.ts",
  "lower/exports-object.ts",
  "lower/expr/own-parameters.ts",
  "lower/failing-load.ts",
  "lower/file-kind.ts",
  "lower/function-through-a-key.ts",
  "lower/load-order.ts",
  "lower/loads-the-project.ts",
  "lower/module-init.ts",
  "lower/node-exports.ts",
  "lower/node-global-members.ts",
  "lower/node-globals.ts",
  "lower/node-lacks.ts",
  "lower/node-modules.ts",
  "lower/package-types.ts",
  "lower/packages-alone.ts",
  "lower/project-code.ts",
  "lower/receiver-mutation.ts",
  "lower/required-modules.ts",
  "lower/shown-value.ts",
  "lower/syntax-shape.ts",
  "lower/text-harmless.ts",
  "lower/text-makers.ts",
  "lower/typeof-test.ts",
  "lower/unknown-uses.ts",
  "lower/unread-code.ts",
  "lower/visible-calls.ts",
  "lower/visited-set.ts",
  "lower/written-names.ts",
  "no-prototype.ts",
  "node-file.ts",
  "node-reads-child.ts",
  "node-reads.ts",
  "node-syntax.ts",
  "object-names.ts",
  "own-keys.ts",
  "ownership/callers.ts",
  "ownership/captures.ts",
  "ownership/exact.ts",
  "ownership/external.ts",
  "ownership/identity.ts",
  "ownership/integrate.ts",
  "ownership/library-object.ts",
  "ownership/local.ts",
  "ownership/made-by-program.ts",
  "ownership/params.ts",
  "ownership/realm.ts",
  "ownership/value-kind.ts",
  "predicate-proof.ts",
  "predicate-uses.ts",
  "project-references.ts",
  "prototype-keys.ts",
  "registry/effect.ts",
  "registry/index.ts",
  "script-files.ts",
  "silenced-errors.ts",
  "specs.ts",
  "throws.ts",
  "trust.ts",
  "type-predicates.ts",
  "types/brand.ts",
  "types/declared-values.ts",
  "types/other-modules.ts",
  "types/plain-types.ts",
  "types/substitution.ts",
  "unknown-holders.ts",
  "unlinked-names.ts",
  "value-sources.ts",
])

/** The D-16 front-rest members (decision 2c, "at the time of this record"), plus the `types.ts` split files (D-16 amendment of
 * 2026-12-16, T-P0-80: `types.ts` split up, not new code, so they keep its front-rest classification)
 * and those of `lower/expr.ts` (D-33, T-P6-361: a module that comes out of a split inherits the class of its file). */
const FRONT_REST = front([
  "adapters/async.ts",
  "adapters/await.ts",
  "adapters/json.ts",
  "diagnostics.ts",
  "extract.ts",
  "function-sources.ts",
  "index.ts",
  "literal-range.ts",
  "literal-text.ts",
  "lower/context.ts",
  "lower/default-params.ts",
  "lower/expr.ts",
  "lower/expr/absentable.ts",
  "lower/expr/arguments.ts",
  "lower/expr/array.ts",
  "lower/expr/assume-cast.ts",
  "lower/expr/binary.ts",
  "lower/expr/call-claims.ts",
  "lower/expr/call.ts",
  "lower/expr/callback-place.ts",
  "lower/expr/checker-types.ts",
  "lower/expr/class-members.ts",
  "lower/expr/compound-assignment.ts",
  "lower/expr/cond.ts",
  "lower/expr/constant-value.ts",
  "lower/expr/date-operand.ts",
  "lower/expr/demanded-type.ts",
  "lower/expr/eq.ts",
  "lower/expr/ext-call.ts",
  "lower/expr/field.ts",
  "lower/expr/from-entries.ts",
  "lower/expr/index-read.ts",
  "lower/expr/lambda.ts",
  "lower/expr/landing.ts",
  "lower/expr/lib-call.ts",
  "lower/expr/lib-const.ts",
  "lower/expr/lit.ts",
  "lower/expr/lower.ts",
  "lower/expr/lowered.ts",
  "lower/expr/math-call.ts",
  "lower/expr/member-sources.ts",
  "lower/expr/member-symbols.ts",
  "lower/expr/narrowing.ts",
  "lower/expr/object-type.ts",
  "lower/expr/object.ts",
  "lower/expr/open-record.ts",
  "lower/expr/origins.ts",
  "lower/expr/present.ts",
  "lower/expr/regex.ts",
  "lower/expr/spread-merge.ts",
  "lower/expr/str-concat.ts",
  "lower/expr/syntax.ts",
  "lower/expr/this.ts",
  "lower/expr/to-string.ts",
  "lower/expr/total-pure.ts",
  "lower/expr/type-facts.ts",
  "lower/expr/type-test.ts",
  "lower/expr/unary.ts",
  "lower/expr/union-key.ts",
  "lower/expr/unknown-elements.ts",
  "lower/expr/var.ts",
  "lower/expr/wider-record.ts",
  "lower/expr/yield-star.ts",
  "lower/gen.ts",
  "lower/lowered-statements.ts",
  "lower/lowerers.ts",
  "lower/module.ts",
  "lower/patterns.ts",
  "lower/stmt.ts",
  "mono.ts",
  "nesting.ts",
  "origin.ts",
  "project.ts",
  "span.ts",
  "tsapi.ts",
  "tsapi/compiler-program.ts",
  "tsir-completion.ts",
  "tsir-scope.ts",
  "types.ts",
  "types/alias-target.ts",
  "types/class-shape.ts",
  "types/classes.ts",
  "types/codes.ts",
  "types/collect.ts",
  "types/context.ts",
  "types/detached.ts",
  "types/exact-text.ts",
  "types/map-type.ts",
  "types/mapped-once.ts",
  "types/mapper.ts",
  "types/member-order.ts",
  "types/names.ts",
  "types/naming.ts",
  "types/record-shape.ts",
  "types/structural.ts",
  "types/union-aliases.ts",
  "write.ts",
])

const tracked = (): string[] => outputOf("git", ["ls-files", "--", "packages/front/src/"], { cwd: ROOT }).split("\n").filter((line) => line !== "")

describe("the committed front scope (D-16, .plan/mutation-scope.json)", () => {
  it("pins front-core and front-rest to exactly the D-16 members", () => {
    const scopes = parseScopeFile(TEXT)
    expect(Object.keys(scopes).sort()).toEqual(["front-core", "front-rest"])
    expect(scopes["front-core"]).toEqual(FRONT_CORE)
    expect(scopes["front-rest"]).toEqual(FRONT_REST)
    expect(SCOPES).toEqual({ "front-core": "front", "front-rest": "front" })
    expect(ATTESTED_SCOPE).toEqual({ front: "front-core" })
  })

  it("covers every tracked front source file exactly once, declaration files in neither list", () => {
    const sources = tracked()
    expect(scopeCoverage(parseScopeFile(TEXT), sources)).toEqual([])
    const declarations = sources.filter((file) => file.endsWith(".d.ts"))
    expect(declarations.length).toBeGreaterThan(0)
    for (const file of declarations) expect([...FRONT_CORE, ...FRONT_REST]).not.toContain(file)
  })

  it("fails the coverage check for a front source file in neither list, and the parse for one in both", () => {
    const scopes = parseScopeFile(TEXT)
    expect(scopeCoverage(scopes, [...tracked(), "packages/front/src/brand-new.ts"])).toEqual([
      "packages/front/src/brand-new.ts is in no list of .plan/mutation-scope.json: add it to front-core (a new front source file is core by default, D-16)",
    ])
    // A listed file that is not tracked any more.
    expect(scopeCoverage(scopes, tracked().filter((file) => file !== FRONT_REST[0]))).toEqual([`.plan/mutation-scope.json#front-rest lists ${FRONT_REST[0]}, which is not a tracked source file`])
    const both = { "front-core": [...FRONT_CORE, FRONT_REST[0]].sort(), "front-rest": FRONT_REST }
    expect(() => parseScopeFile(JSON.stringify(both))).toThrow(`.plan/mutation-scope.json: ${FRONT_REST[0]} is listed in both front-core and front-rest`)
    const twice = { "front-core": [FRONT_CORE[0], FRONT_CORE[0]], "front-rest": [] }
    expect(() => parseScopeFile(JSON.stringify(twice))).toThrow(`${FRONT_CORE[0]} is listed twice in front-core`)
  })

  it("refuses a glob, a declaration file, a path outside front's src, an unsorted list, a missing or an extra scope", () => {
    const with_ = (core: unknown, rest: unknown = [], extra: Record<string, unknown> = {}) => JSON.stringify({ "front-core": core, "front-rest": rest, ...extra })
    expect(() => parseScopeFile(with_(["packages/front/src/ownership/**"]))).toThrow("is not an exact packages/front/src/**/*.ts path")
    expect(() => parseScopeFile(with_(["packages/front/src/write-fs.d.ts"]))).toThrow("no .d.ts")
    expect(() => parseScopeFile(with_(["packages/translate/src/a.ts"]))).toThrow("is not an exact packages/front/src/**/*.ts path")
    expect(() => parseScopeFile(with_(["packages/front/src/b.ts", "packages/front/src/a.ts"]))).toThrow("#front-core is not sorted")
    expect(() => parseScopeFile(JSON.stringify({ "front-core": [] }))).toThrow('names the scopes ["front-core"]')
    expect(() => parseScopeFile(with_([], [], { front: [] }))).toThrow("not exactly")
    expect(() => parseScopeFile(with_("packages/front/src/a.ts"))).toThrow("#front-core is not an array")
    expect(() => parseScopeFile("{")).toThrow("does not parse")
  })
})
