---
id: T-P6-330
title: "Sixteen refusal messages name the wrong cause (TSL-E313, E100, E309, E213, E214, E235, E240, …)"
phase: P6
lane: front
status: done
owner: obj-O1-rev-430
claimed_at: 2026-12-31T18:09Z
size: M
priority: normal
depends_on: [T-P6-321, T-P6-322, T-P6-323, T-P6-252]
human_gate: null
touches:
  - "packages/front/src/diagnostics.ts"
  - "packages/front/src/types/codes.ts"
  - "packages/front/src/types/class-shape.ts"
  - "packages/front/src/lower/receiver-mutation.ts"
  - "packages/front/src/lower/expr/binary.ts"
  - "packages/front/src/lower/expr/lower.ts"
  - "packages/front/src/lower/expr/object.ts"
  - "packages/front/src/lower/expr/unary.ts"
  - "packages/front/src/lower/expr/constant-value.ts"
  - "packages/front/src/lower/expr/syntax.ts"
  - "packages/front/src/throws.ts"
  - "packages/front/src/lower/call-flows.ts"
  - "packages/front/src/lower/unknown-uses.ts"
  - "packages/front/src/external-reads.ts"
  - "docs/unsupported-features.md"
  - "packages/front/src/form-names.ts"
  - "packages/front/src/ownership/external.ts"
  - "packages/front/test/corpus-accounting.test.ts"
  - "packages/front/test/date-setters-local.test.ts"
  - "packages/front/test/effect-row-handoff.test.ts"
  - "packages/front/test/error-constructors.test.ts"
  - "packages/front/test/external-lossy-arguments.test.ts"
  - "packages/front/test/field-callee.test.ts"
  - "packages/front/test/literal-union-keyed-record-access.test.ts"
  - "packages/front/test/lower-expr.test.ts"
  - "packages/front/test/mutation-ownership-params-external.test.ts"
  - "packages/front/test/mutation-specs-effects-throws.test.ts"
  - "packages/front/test/operand-of-a-spread.test.ts"
  - "packages/front/test/port-operation-contract.test.ts"
  - "packages/front/test/receiver-mutation.test.ts"
  - "packages/front/test/string-relational-comparison.test.ts"
  - "packages/front/test/throws.test.ts"
  - "packages/front/test/tuple-builders.test.ts"
  - "packages/front/test/unary-plus.test.ts"
  - "packages/front/test/unknown-inspection.test.ts"
  - "scripts/lib/census-generality.mjs"
  - "spec/components/008-tsl-diagnostics.md"
  - "tests/census-generality.test.ts"
  - "packages/front/test/messages-name-the-cause.test.ts"
  - "spec/changes/CCR-EL-792.md"
  - "packages/front/src/lower/claimed-results.ts"
  - "packages/front/src/lower/expr/call.ts"
  - "packages/front/src/lower/expr/lib-call.ts"
  - "packages/front/src/lower/expr/var.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/src/mono.ts"
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/src/types/collect.ts"
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/types/naming.ts"
  - "packages/front/src/types/structural.ts"
  - "packages/front/test/mutation-mono.test.ts"
  - "packages/front/test/record-keys-and-index-signatures.test.ts"
  - "packages/front/test/record-unknown-widening-model.test.ts"
  - ".plan/mutation-scope.json"
  - ".reports/tsl/census/generality/census.json"
  - ".reports/tsl/census/generality/report.md"
  - "packages/translate/test/recorded/028156d717267092ca009de6b582c7aaf8fad658e9268304214080c4a85f1779.json.gz"
  - "packages/translate/test/recorded/033beffae7b3e10afa3255a83245efecc79a508a3df4794b63094fb16348ae4e.json.gz"
  - "packages/translate/test/recorded/0da41c1cb917857018bd55154e959b0a08db9c1b19c99f52f8f1932aff82f0dd.json.gz"
  - "packages/translate/test/recorded/0e0f63ddef03667c4905b7def3fc77b83ded5eefcb069d7214d281602c591c0d.json.gz"
  - "packages/translate/test/recorded/102da92e9ff70e94ada69a937b38b9c8b46357e8a4626aba2698c62e2bbab93e.json.gz"
  - "packages/translate/test/recorded/10ba19315a635b9a97e693ac6a71e57d80efa4c9d73b1f6780c148d8c9fd5a9e.json.gz"
  - "packages/translate/test/recorded/13166c85afe302493bee6dbbc6f7b688263d58e3870d7215c2ab5cf97b98983e.json.gz"
  - "packages/translate/test/recorded/14eb88ab8e5a29141379210e8ca20f4cb0fcc988d9e01c52c5f0aab77fbdd5a7.json.gz"
  - "packages/translate/test/recorded/16c6bca81ce378491186165617714e56f1d87fe9321b31d2f8066f35577c3789.json.gz"
  - "packages/translate/test/recorded/17f1638e54890f89b0582041d19de4c6ce0fdcd5d8833cca6ca592fa30842d84.json.gz"
  - "packages/translate/test/recorded/2089e53475815f2056e6d00318ed96096b5d033a3b0a99276a8a57404887a5c1.json.gz"
  - "packages/translate/test/recorded/26a21ecc727c04c5dd0838c4b03d0876918f7c5ee0d2bc64dabbfa07097bae18.json.gz"
  - "packages/translate/test/recorded/26c4f15af5b5a691e42825734030b8832e2a313a9e098a225738c855bcb5d847.json.gz"
  - "packages/translate/test/recorded/272c19839c10328f5b3af4c71f627d1196222dde7294fd8154e91cc389fa8d73.json.gz"
  - "packages/translate/test/recorded/2d109c923620db32f0ad8bd9c17a20f52548916e0f81bac2b25bf289aa5f88a9.json.gz"
  - "packages/translate/test/recorded/31b73736d0926988889e9818dde05e2f151c29ac252252290f993ce47798f143.json.gz"
  - "packages/translate/test/recorded/32a5cfbf8572607a74b64bf67296a923b7449cfc6e9836ac980601e075949d77.json.gz"
  - "packages/translate/test/recorded/38b543b666b781b346f1793dc422c5ddd245e69e00c1e15bacbc6f4637eedb54.json.gz"
  - "packages/translate/test/recorded/38fe387d24f332a0b7953747c3e2e6c22e498938f3c65f2f1e081f25a39f0a97.json.gz"
  - "packages/translate/test/recorded/3906acee6eff76a96816052a34612fbef1fd73ac84f869eeee647a67d8f83e11.json.gz"
  - "packages/translate/test/recorded/39271cd4956e63ecd3b72d91cc029cf8abadea24caba9aa2dff1f40437cf8c8a.json.gz"
  - "packages/translate/test/recorded/3a2d03f0b372907ba9c470630e1861b2089bc9f4557993fc0c0939a7222944a6.json.gz"
  - "packages/translate/test/recorded/42e2cec729f147ade39e5182388a84d2b1be34abe7b0fd54927bf9a8b459889d.json.gz"
  - "packages/translate/test/recorded/4db9ee964152925a0cf53c53d3d73b0bea3f8a472db30a0f9e6425e577771658.json.gz"
  - "packages/translate/test/recorded/4efa41b150db928b79e3a2c8b9005ad78abb8a43596104c46bbaa269a486a13d.json.gz"
  - "packages/translate/test/recorded/525d87967058e7e68d7ff03805d1026195b124f469f158b58f24f201f3e4bca0.json.gz"
  - "packages/translate/test/recorded/535f1e7063fc331e25badfe2a2c673c5be3d3abb809b731ef88ee71cfa5119ad.json.gz"
  - "packages/translate/test/recorded/56e0327e447e5ff53af091719a7af6fc224ca7fc8deafb659539e0adf98ef24d.json.gz"
  - "packages/translate/test/recorded/5ba9aa6886a8c4ce186b59dee51f6feb25ad77f3f8748c41eb45f57cf2a32303.json.gz"
  - "packages/translate/test/recorded/5def016c39a5da1f87a69cd6c25853f583ae538f1a981fc3e8a72dc6adc6bd27.json.gz"
  - "packages/translate/test/recorded/601aafdc94528b41c1d0d19d220e3cb9394cd1bfc2ef7b22515156bbedfdef90.json.gz"
  - "packages/translate/test/recorded/629fda322a8f7f78f18d43ce2385743ab01346fb4ea97035561a817f082fb21f.json.gz"
  - "packages/translate/test/recorded/693ad6305ddb0ce83fa7d4e92963429d3a3e8b4e6f2715f3d97c82b83c8fe20c.json.gz"
  - "packages/translate/test/recorded/6d58bccb3d6673eabd90e8f28894223e8487ae4ef725a3248d8133ac085467a0.json.gz"
  - "packages/translate/test/recorded/6d7c8223609de75e90d99446d6f3e956946a569ff30e018f0eb54e2fcb98d522.json.gz"
  - "packages/translate/test/recorded/79f5ee053561eddd1f53508bd7b98de36d0a437547ec3d865d33e6bb79d88a62.json.gz"
  - "packages/translate/test/recorded/7b3006cc475e1091042dec94ff7397a8924bfecd21bc9e8d57f0c2028bb26c46.json.gz"
  - "packages/translate/test/recorded/7b355867fc770e8931a2d3dd7510776fdac710de21ca5322c141f6718f429931.json.gz"
  - "packages/translate/test/recorded/7e4de0c63972f48b9352cf0fb5d4b3909282ac180ac15493f4f5a3239d4f0aa2.json.gz"
  - "packages/translate/test/recorded/7e631e12701bbcbf278724cfe11c7d8c567c2dab6f91113252e6a63f6350bb1b.json.gz"
  - "packages/translate/test/recorded/7fa47af7e4654566e5feab384685186f27f0753f37247661e1aedda59c6b693c.json.gz"
  - "packages/translate/test/recorded/833ec1a9505908b6d18a9867994008cf1dd379448baec4ab0329b14137ae6ea4.json.gz"
  - "packages/translate/test/recorded/8467c737088620c7eba16a00d19c3b6bb67bff10240b3bbe55b0941d23db17f7.json.gz"
  - "packages/translate/test/recorded/8558731559e1a902041f39f94c14159c1ed2bec8bdaab315dbbb655a345beac6.json.gz"
  - "packages/translate/test/recorded/86b25e22a178d57e8392b9013e8c4bcd6c6218b12cc58ef4a2efbc9818863b4a.json.gz"
  - "packages/translate/test/recorded/8fd784a04499ce5b4af6241b0ad5287e27867eccb3718c81d54a8c06b3003524.json.gz"
  - "packages/translate/test/recorded/8fefcaf1c0d2a39404f9bdbf853828cf7a493d6f0749dc1ed322fafbf44c290c.json.gz"
  - "packages/translate/test/recorded/9195a118be2b148fa1be0668a078c1b41f38307a4b305ca0b61b5ab345efb38c.json.gz"
  - "packages/translate/test/recorded/91c13ffd2d0c857bab29abea29171e85fb82b543fbd1d6241735ba0eb68b6a12.json.gz"
  - "packages/translate/test/recorded/928e6c12431e7bc738775f4a97992744f09d53bb227b4198d378214d731114f2.json.gz"
  - "packages/translate/test/recorded/93c2ffd709b31d072c878e5db7aee65a87929cd14c5229431011c5cae2c77ee2.json.gz"
  - "packages/translate/test/recorded/942b9cbd3ff8dbd67a25edd2b759d7f6232dc8ef2a9caf37a7a714fc2b2b8be3.json.gz"
  - "packages/translate/test/recorded/a29cc579e3dcde8d8b493b2e2a3ce383799185df710822cbe6faf5c2bdbe8d08.json.gz"
  - "packages/translate/test/recorded/a3f76b3e4ef823678be717b6020460d6e3f6529e5cb950a2399abd186e34f77a.json.gz"
  - "packages/translate/test/recorded/a54e0a2b848e32d605b8a17fa553a82143288049483d49c6a607fae5f1a82f40.json.gz"
  - "packages/translate/test/recorded/a65441c126ebd92ebdba9f4522cdf15c4182d3895b1285d4855705fb49749d50.json.gz"
  - "packages/translate/test/recorded/ad2b369fe5505d5cb4d02bd3aa4f724e69fef1f47b1bb10902721955c483f893.json.gz"
  - "packages/translate/test/recorded/aef5d08f733113c1a8a27957db255a018ddf904d93c02d6d93b1a9ea5b1577a0.json.gz"
  - "packages/translate/test/recorded/b3c5bf84dcae826417dfc2880f008f4aacdf78ac13914b04e5e6869011427990.json.gz"
  - "packages/translate/test/recorded/b4353d3608009d125cf78ac495442363cc4c18c17db5ae0f22ebed866d25a637.json.gz"
  - "packages/translate/test/recorded/b43e8f83c62d5a94da1d3f4b45f17c7be4eb2b89d4fe59e8f02fefb23f7577a4.json.gz"
  - "packages/translate/test/recorded/b4c195e95b09b9a3efd3e126aa4df80814e6ae9143d9604d0be7ebefe3640a39.json.gz"
  - "packages/translate/test/recorded/b7982309839e48a0f33e94a9a9cf8c1c9a2c2b7a28cadece741f42d2832490be.json.gz"
  - "packages/translate/test/recorded/b96b5a668b42c8bb64a5f6c73575d996104c79983fbe2aa869be47f64a16995d.json.gz"
  - "packages/translate/test/recorded/c5cf35b81d348cd8778736a1af265c5e1729486e49bd9c1ee6ed869dd9500126.json.gz"
  - "packages/translate/test/recorded/c6d7291a87dccd05b837f3b578290a791de8c619e244d11b3d0068529b0889bf.json.gz"
  - "packages/translate/test/recorded/c9207efc98cd15d7c19b91c719be096634b70323846de1cb12187949c5fb13c2.json.gz"
  - "packages/translate/test/recorded/c937da3b87620a36e7344019aef3fd71cff763f1a9530527dc4c314777186c61.json.gz"
  - "packages/translate/test/recorded/cc5265cfe0edbb4ae5b56ff2de3290656803c3403ee997c883369c896bceed6c.json.gz"
  - "packages/translate/test/recorded/cce59573057a2e6676a069061b2180ec9381261c576fca228bfbc20452d18753.json.gz"
  - "packages/translate/test/recorded/cd8ee509627e611ce78a167efcdcd350fb374cb18d4d234c3fc7ac11df10315f.json.gz"
  - "packages/translate/test/recorded/d07b6e07c5efbbdc1868ee628bbdcf86a3e5b9cbd62abbf3a0b91d40687d0e11.json.gz"
  - "packages/translate/test/recorded/d11f44668b7968cd276dea25e6be95050b8020ef40d1acc30526f3a393347136.json.gz"
  - "packages/translate/test/recorded/d55a8a1c4c0cef9bdf1400ebd1fd54ef1bbd7f1c3bbeca35117f9ba4b13ee7c4.json.gz"
  - "packages/translate/test/recorded/d57d0792a1543ff16a91623a5704aabf45c1af19939722e8f07dc24b544c1140.json.gz"
  - "packages/translate/test/recorded/dae0bdca6d37fd24789347b0dd1cc2debc46626b5553961860a53a13ff7f0492.json.gz"
  - "packages/translate/test/recorded/dae490da0587d3a73c9bda16037273829a7c302cb5c9d845aaf832560fea8bec.json.gz"
  - "packages/translate/test/recorded/e044436871c85c5a92e9c55639bc55704e8376288f660311e1e22b83df636004.json.gz"
  - "packages/translate/test/recorded/e06ab16e1700c584371e1857ead9a39d2f1416d4636054ef91e491b6667bb61e.json.gz"
  - "packages/translate/test/recorded/e18596f23aa93e6a0148b25015a77233968750f1b5e48615cf04dbf6f25c4fa8.json.gz"
  - "packages/translate/test/recorded/e2500352fe79125ec4b83e6c1f8fa3489fc585d40e9e334af4c0a30894d5e881.json.gz"
  - "packages/translate/test/recorded/ea7ef327b1d5e252e4c3f59c3b891a8adbd71fa8ec48154ccc8a5750098424f5.json.gz"
  - "packages/translate/test/recorded/ebc2fa8832defe02e118c5c94b66e14cd857e0b6474e35efca24a550412e0c80.json.gz"
  - "packages/translate/test/recorded/ef6eaf556805ff2a2034c2bd15247d33edd2a87964fae94788f80c09fe4cb806.json.gz"
  - "packages/translate/test/recorded/f08f4470163c5a55cfdd159775742d6fa6b078b51dc8213acd30bb217be0e3f2.json.gz"
  - "packages/translate/test/recorded/f8f1145612e5fe12c62165a90316cda859021dd87ec9d442796ab7fb52d71989.json.gz"
  - "packages/translate/test/recorded/fc4db04b7c4bd8d652fdcb3fb5c9836ff6a09f923bc67e8700b672830eca7c53.json.gz"
  - "packages/translate/test/recorded/fd194753b46dac685be77ebefe6731dda187a5377ef454f182278d5cfd066272.json.gz"
  - "packages/translate/test/recorded/fd887c047d89d0d8fcbfa07972b051b2162ce45c73527397232923ef5f68c368.json.gz"
  - "packages/translate/test/recorded/fea88f9d6c81a4c84bc2fb53be73a19f0792446c9e6cd467bb183242f66c352d.json.gz"
  - "tests/import-layers.test.ts"
  - "tests/mutation-scope.test.ts"
  - "packages/front/src/lower/expr/member-symbols.ts"
  - "packages/translate/test/recorded/18788dfc9e4dcc3063bed359001db29656e62af0b394c50d48b401503c65c5b7.json.gz"
  - "packages/translate/test/recorded/d7cbfd3f6c8b9a80290074dded65c5a8447fdcd8d4623c6f7ededc7c2f4a9993.json.gz"
  - "scripts/lib/gate-rules.mjs"
  - "packages/translate/test/recorded/b06794294fbdb00f3b126074354c658984fdcaf41c84c9aea1231cec65e83931.json.gz"
  - "packages/translate/test/recorded/f3ccc5088e9d91d39d84849f8699f499f37843ed7d504cbfbc3f07a304eace5d.json.gz"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/array-like-by-name.test.ts"
  - "packages/front/test/external-and-callback-mutation.test.ts"
  - "packages/front/test/record-class-argument-unobservable.test.ts"
  - "packages/front/test/date-objects.test.ts"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-792
---

# T-P6-330 — Sixteen refusal messages name the wrong cause (TSL-E313, E100, E309, E213, E214, E235, E240, …)

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
A message says what is not supported, at the place that has to change, and never sends the user to something impossible.

## Why
Rows 23 and 35 to 49 of appendix H. E313 blames the `push`, not the later use. E309 asks for a contract that nobody can write. Two messages name tasks that are done. Two print internal numbers ("SyntaxKind 50").

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 2.5 row 19 and appendix H
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- `packages/front/src/diagnostics.ts`
- `packages/front/src/types/classes.ts`
- `packages/front/src/types/collect.ts`
- `packages/front/src/mono.ts`
- `packages/front/src/lower/receiver-mutation.ts`

## Instructions
1. One row per message: program, old text, new text, position.
2. No message names a task id; a guard refuses it.
3. Where the study found that the reason itself no longer holds, name the phase that lifts it in the coverage table, not in the message.

## Acceptance criteria
- [x] the rows are red before
- [x] a guard finds no `T-P` and no `SyntaxKind` in user messages
- [x] `npx vitest run packages/front/test/messages-name-the-cause.test.ts` → exit 0, red before the change
- [x] Hand-applied mutants of each changed rule are killed
- [x] Nothing that was refused for a reason that still holds is accepted now; the unsound suite and the false-theorems suite pass
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- The numbers of the study were measured at 71744b2c2, and its gains are upper bounds. Measure again before relying on one.
- `touches` was derived from the study and the nearest finished tasks; narrow or extend it in the claim commit (PROTOCOL §5.1).

## Out of scope
- Any other row of the study: it has its own task.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-31T18:09Z · obj-O1-rev-430 · todo → claimed
- By order of the coordinator, before T-P6-323 has landed: branch `tsl/T-P6-330` starts on cd0a0b482 (T-P6-323 over T-P6-265 and T-P6-787) and is rebased when it lands. Reviewer: obj-O5.
- `touches` narrowed to the files that no active task holds. `classes.ts` is now `class-shape.ts`. Messages in files that are held: `types/collect.ts`, `types/structural.ts`, `mono.ts`, `lower/expr/call.ts` (T-P6-327); `lower/expr/var.ts`, `lower/expr/lib-call.ts`, `spec/components/008-tsl-diagnostics.md` (T-P6-323); `types/naming.ts` (T-P6-265); `lower/module.ts` (T-P6-325); `lower/claimed-results.ts`, `ownership/exact.ts` (T-P6-786). They are added when the holder has landed or the coordinator allows it.

### 2026-12-31T18:32Z · obj-O1-rev-430 · touches + the tests that hold a replaced text
- Found by a search for each phrase that the branch takes out: 19 test files, one line or a few in each.
- `packages/front/src/ownership/external.ts`, row 42 of the study: TSL-E309 spoke of a contract that no user can write. `packages/front/src/form-names.ts` is new and gives the names of the forms.
- `scripts/lib/census-generality.mjs`: the census takes its groups from the messages; an operator stays in the key, and the line of a reason does not.
- `docs/unsupported-features.md` and `spec/components/008-tsl-diagnostics.md` follow the titles and hints (named as work by the coordinator). The tasks before this one hold both; this one lands after them.
- `compiler-options.ts` is out: its table is in no message.

### 2026-12-31T23:42Z · obj-O1-rev-430 · touches + the files that were held
- Their holders have landed, but for `lower/module.ts`: T-P6-325 has it, and this branch stands on that one and lands after it.
- Six places read a value for their text (a commit of their own); every other change in these files is of a text only.

### 2027-01-01T01:11Z · obj-O1-rev-430 · touches + the lists that a new source file stands in
- `form-names.ts` is new: the mutation scope with its test, and the layers of the front end.

### 2027-01-01T02:52Z · obj-O1-rev-430 · touches + what the review's repairs need
- `member-symbols.ts`: `memberSymbols` is exported, and a method called by a key is named with it. Two recordings that came with T-P6-325 and its base hold replaced messages.

### 2027-01-01T02:53Z · obj-O1-rev-430 · touches + the list of the first checks
- `gate-rules.mjs`: one line names the row of the new test that searches the sources. T-P6-346 holds the file too; the line stands alone.

### 2027-01-01T03:00Z · obj-O1-rev-430 · claimed → review
- **Did**: a refusal names the form and the cause, and no message names a task. Rows 23 and 35 to 49 of appendix H are covered; the messages of E123 and E240 had been right before. `form-names.ts` is new and gives the names of the forms. TSL-E309 no longer asks for a contract that nobody can write, and the title and hint of TSL-E231 name a variable of the module that changes. Spec 008, CCR-EL-792, and `docs/unsupported-features.md`.
- **Base**: the branch stands on T-P6-325 (f2550acd4) and lands after it.
- **Texts only, and the places that read a value**: in the files that other tasks had held, pure texts are one commit, and the places that now read a value for their text are another: the types of a key, the call that never ends, the library or the host, a JSON file, a method, the value of an expression. That second commit also holds two pure texts and the clean-up of a cast in `module.ts`.
- **What the coordinator asked to be shown**: the old and the new source ran on 810 configurations. Outcomes, codes, places and modules are identical; only texts differ. This ran on the source over a22599afd, before the last rebase and before the three repairs of the review. For those, the reviewer's 39 programs have the same codes and places before and after.
- **The guard**: no `T-P` and no `SyntaxKind` in a message, asked of all sources of the front end. It stands in the first checks of the gate. My own test has 75 rows.
- **Mutants**: 41 of 41 killed: 32 of the changed rules, 9 of the review's repairs. All ran before the rebase on T-P6-325 and were not run again; the changed source lines are the same since.
- **Found by the review (ae7abec53ee039d37) and repaired**: a method called by a key was called the value of an expression; the reason of an inner function stood behind another; a name of the host's library was called one of the language. The remark that stays: an interface method of a package called by a key gets the advice to declare a field that holds a function.
- **A fault of the join**: T-P6-356 brought two presence tests into `receiver-mutation.ts`, and the joined source gave them no place, which ended in a TypeError. The type check found it; two rows hold it.
- **The census of `generality`**: its groups come from the messages, so they went from 100 to 104. No declaration is counted another way. `isConsequence` in `scripts/lib/census-generality.mjs` follows the new texts.
- **Older tests**: each that held a replaced text follows it.
- **Found by the quick checks and repaired**: `form-names.ts` was missing in the mutation scope and in the layers of the front end, and the row of the guard in `SOURCE_ROWS`.
- **`check-lost-lines`**: each of the 28 places that it asks about was read, and no line of the base is lost.
- **Generated files**: 18 recordings were made again on T-P6-325; field by field only messages, hints and the hash over them move. The generators, short and long, still wait in the queue while this is written: their result comes as an entry of its own, and what they move as a commit of its own.
- **Ran on this base**: the type check of packages and tests; the touched tests, 25 files, 1,349 of 1,349 (both before the last two commits: recordings, and one line of `gate-rules.mjs` whose three tests are green, 152 of 152). On 40c336e4e guards, static-steps, source-readers, test-lists, source-rows and documents are green. `plan-state` is red only for 15 files of the tasks below this one that have not landed; none of them is a file of this task.
- **Whole suites**: none has run. By order of the coordinator I took `front` and `translate` out of the queue, and the gate of landing place 1 runs them on the joined head. An older test that still expects an old message would show there.
- **Criterion 5 is not ticked**: that nothing more is accepted rests on the equal outcomes of the 810 configurations. The unsound suite and the false-theorems suite have not run on this head; they belong to the gate.
- **Not run**: `pnpm check`, whole `cli`, whole `drt`.
- **For others**: TSL-E500 belongs to T-P6-792; its text is not changed here. T-P6-346 holds `gate-rules.mjs` too; the line added here stands alone.
- **Baseline-only**: no.

### 2027-01-01T03:31Z · obj-O1-rev-430 · touches + two recordings
- The branch stands on T-P6-801 and T-P6-339 now; two recordings of its base hold replaced messages.

### 2027-01-01T05:10Z · obj-O1-rev-430 · review, on the base of the landing
- **Base:** fa7a63369: main 3fefc6385, then T-P6-796, T-P6-793 and T-P6-339. T-P6-325, which this task waited for, is on main. This entry replaces what the one of 03:00Z says on the base, the generated files and the runs.
- **The code to review** is the one that was accepted: by `git range-diff` the commits of source, tests, spec and documents have the same patch as at e8e197934. The one place joined by hand is the end of `lowerProgramCall` in `lower/expr/call.ts`: the refusal of T-P6-801 comes first, then the name of the form. ae7abec53ee039d37 read it on this base, without a finding.
- **Recordings:** six more were made again on the way to this base (c5eb58726 and b62f9d196 before the rebase); only messages, hints and the hash over them move. On this base `record-tsir --all` writes none and drops none.
- **Ran on this base, green:** the type check of packages and tests; the 34 touched test files, 1,704 of 1,704, with `caught-overflow`, `order-of-assumed-keys` and the tests of T-P6-339.
- **Ran on the base before (499de3509), green:** documents, static-steps, guards, source-readers, source-rows and test-lists; the short generators, which moved nothing.
- **Still to come:** the censuses of qadi and of `generality` run on this head, beside the gate; what they move comes as one commit of reports before the merge. The gate of landing place 1 runs the whole suites.
- **Not run:** `pnpm check`, and the mutants again.

### 2027-01-01T05:34Z · obj-O1-rev-430 · touches + the list of the panic sweep
- The read that lists the types of key in TSL-E104 only writes a message; the sweep names it in `BARE` and `SWEEP`. Found by the gate of landing place 1.

### 2027-01-01T05:38Z · obj-O1-rev-430 · touches + three older tests
- Three older tests still asked for words that the messages no longer have: an external that nothing speaks for, a `get` in an object literal, and a task id in a negative row. Two were found by the gate of landing place 1, one by a search.

### 2027-01-01T05:39Z · obj-O1-rev-430 · touches + one more older test
- `date-objects.test.ts` asked for the old words on `toISOString`. Found by the gate of landing place 1.

### 2027-01-01T05:52Z · obj-O1-rev-430 · review, after the gate of landing place 1
- **Head of the code:** 4f3f9476c. Over a8226f3f7, which the gate ran, it changes only tests (38c002454 and 4f3f9476c). ae7abec53ee039d37 read both, without a finding.
- **Gate on a8226f3f7, green:** whole `translate` (5,860 of 5,860, with the unsound and the false-theorems suites, so criterion 5 is ticked now), whole `cli` (3,100 of 3,100), whole `drt` (1,114, 1 skipped), the census of `generality` and qadi-e2e. The census of qadi is green in my own run on that head. No census moved, so there is no commit for them.
- **Gate, red and repaired:** five files of `front`, all through the new messages; the other files of `front` showed no red.
  - `lower-panic` and `lower-panic-fixtures`: the read that lists the types of key in TSL-E104 (`notADictionary`) is new. It only writes a message, so the sweep names it in `BARE`, and its pair in `SWEEP`.
  - `external-and-callback-mutation`, `array-like-by-name`, `date-objects`: they asked for old words.
- **A row that had become empty:** `record-class-argument-unobservable` asked that a message does not contain a task id, which no message does any more. It asks for the words of that reason now.
- **Forced panics** in the programs of the message test and four new ones, 116 runs, at each read that stands below a line changed here and that these programs reach. At `notADictionary` (19 runs) code, place and outcome stay. The other reads are inside `certain`: that declaration is refused with TSL-E241. No run threw, and the second file never changed.
- **Ran by hand on the repairs, green:** the four files of the sweep whole, 642 of 642; the four changed tests and `empty-list-as-an-argument`, 271 of 271.
- **Not run:** whole `front` again on 4f3f9476c, `pnpm check`, and the mutants again.

### 2027-01-01T05:53Z · obj-O5 · review → done (head d5c76617f)
- **Verdict:** approved. I read the source, the tests and the spec, and after the gate the two commits that repair its reds (38c002454, 4f3f9476c). They change tests only.
- **From the gate of landing place 1 on a8226f3f7, as the entry above states it; I did not read the logs:** whole `translate`, `cli` and `drt` green, with the unsound and the false-theorems suites; no census moved.
- **`front`:** five files were red there, each through a text or a read that this task changed. They are repaired and green by hand: 642 of 642 and 271 of 271, by the author's word.
- **Not covered:** whole `front` has not run again on the repairs. A red there comes back to me before the merge. `pnpm check` is left to the sentinel.
