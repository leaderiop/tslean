---
id: T-P6-593
title: "The screen of `verify` leaves out that the model may have stopped where Node goes on"
phase: P6
lane: process
status: review
owner: obj-O9
claimed_at: 2026-12-29T01:14Z
size: S
priority: critical-path
depends_on: []
human_gate: null
ccr: CCR-EL-593
touches:
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/src/claims.ts"
  - "packages/cli/src/theorem-words.ts"
  - "packages/cli/src/commands/report.ts"
  - "packages/cli/src/lean/introspect.ts"
  - "packages/cli/src/lean/answers.ts"
  - "packages/cli/src/lean/judge.ts"
  - "packages/cli/test/**"
  - "docs/getting-started.md"
  - "docs/cli.md"
  - "spec/components/013-tsl-report.md"
  - "spec/changes/CCR-EL-593.md"
  - "scripts/check-lean-seam.mjs"
  - "vitest.config.ts"
  - ".reports/tsl/verify/report.json"
  - ".plan/mutation-scope.json"
  - ".plan/phases/P6-generality/tasks/T-P6-543-a-constant-read-on-an-import-cycle.md"
  - ".plan/phases/P6-generality/tasks/T-P6-560-a-type-that-lies-hands-a-constant-on.md"
  - ".plan/phases/P6-generality/tasks/T-P6-585-the-state-of-qadi-under-a-condition.md"
  - ".plan/phases/P6-generality/tasks/T-P6-592-a-wrong-type-predicate-is-named.md"
  - ".plan/phases/P6-generality/tasks/T-P6-593-every-boundary-of-a-theorem-is-on-the-screen.md"
  - ".plan/phases/P6-generality/tasks/T-P6-598-a-deep-value-needs-no-stack.md"
  - ".plan/phases/P6-generality/tasks/T-P6-600-the-answer-waits-for-the-whole-tree.md"
  - ".plan/phases/P6-generality/tasks/T-P6-602-the-checker-ends-without-a-signal.md"
  - ".plan/phases/P6-generality/tasks/T-P6-608-a-test-that-compares-nothing-fails.md"
  - ".reports/tsl/census/qadi.json"
  - "fixtures/golden/tsir/apps__field-path-project.tsir.json"
  - "fixtures/golden/tsir/apps__iterative-json-depth-guard.tsir.json"
  - "fixtures/golden/tsir/apps__json-get-by-path.tsir.json"
  - "fixtures/golden/tsir/apps__json-predicates.tsir.json"
  - "fixtures/golden/tsir/apps__unknown-questions.tsir.json"
  - "packages/cli/src/caller-inputs.ts"
  - "packages/cli/src/lean-comparison.ts"
  - "packages/cli/test/cast-assumption-report.test.ts"
  - "packages/cli/test/drt.test.ts"
  - "packages/cli/test/fixtures/lean/audit-source-token.scenario.json"
  - "packages/cli/test/fixtures/lean/external-hypothesis.scenario.json"
  - "packages/cli/test/fixtures/lean/introspection-failure.scenario.json"
  - "packages/cli/test/fixtures/lean/project-broken-proof.scenario.json"
  - "packages/cli/test/fixtures/lean/project-external-hypothesis.scenario.json"
  - "packages/cli/test/fixtures/lean/project-introspection-failure.scenario.json"
  - "packages/cli/test/fixtures/lean/project-skip-kernel.scenario.json"
  - "packages/cli/test/fixtures/lean/project-sorry.scenario.json"
  - "packages/cli/test/fixtures/lean/skip-kernel.scenario.json"
  - "packages/cli/test/fixtures/lean/sorry-proof.scenario.json"
  - "packages/cli/test/function-input-register.test.ts"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "packages/cli/test/pipeline.test.ts"
  - "packages/cli/test/proven-limits.test.ts"
  - "packages/cli/test/support/forging-library.ts"
  - "packages/cli/test/theorem-notes-on-screen.test.ts"
  - "packages/cli/test/verify.test.ts"
  - "packages/drt/src/compare.ts"
  - "packages/drt/src/effect-gate.ts"
  - "packages/drt/src/effect.ts"
  - "packages/drt/src/run.ts"
  - "packages/drt/src/tsrunner.ts"
  - "packages/drt/test/compare.test.ts"
  - "packages/drt/test/deep-values.test.ts"
  - "packages/drt/test/run.test.ts"
  - "packages/drt/test/tsrunner.test.ts"
  - "packages/front/src/compiler-options.ts"
  - "packages/front/src/diagnostics.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/src/foreign-writes.ts"
  - "packages/front/src/keyed-reads.ts"
  - "packages/front/src/lower/load-order.ts"
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/lower/shown-value.ts"
  - "packages/front/src/lower/syntax-shape.ts"
  - "packages/front/src/lower/text-harmless.ts"
  - "packages/front/src/lower/text-makers.ts"
  - "packages/front/src/lower/visible-calls.ts"
  - "packages/front/src/predicate-uses.ts"
  - "packages/front/src/tsapi.ts"
  - "packages/front/src/type-predicates.ts"
  - "packages/front/test/callback-signatures.test.ts"
  - "packages/front/test/ended-checker.test.ts"
  - "packages/front/test/fixtures/panic-function-key/input.ts"
  - "packages/front/test/fixtures/panic-module-state/input.ts"
  - "packages/front/test/fixtures/panic-predicates/input.ts"
  - "packages/front/test/fixtures/panic-predicates/tsconfig.json"
  - "packages/front/test/fixtures/panic-trust-analysis/input.ts"
  - "packages/front/test/fixtures/panic-trust-analysis/tsconfig.json"
  - "packages/front/test/fixtures/panic-trust-loader/input.ts"
  - "packages/front/test/fixtures/panic-trust-loader/node-test.d.ts"
  - "packages/front/test/fixtures/panic-trust-loader/tsconfig.json"
  - "packages/front/test/front-hygiene.test.ts"
  - "packages/front/test/function-through-a-key.test.ts"
  - "packages/front/test/import-cycles.test.ts"
  - "packages/front/test/keys-that-a-caller-decides.test.ts"
  - "packages/front/test/panic-survivors.test.ts"
  - "packages/front/test/recurring-panic-reads.test.ts"
  - "packages/front/test/shown-value.test.ts"
  - "packages/front/test/support/ended-checker.ts"
  - "packages/front/test/support/function-keys.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/text-makers.test.ts"
  - "packages/front/test/type-predicates-named.test.ts"
  - "packages/front/test/types-that-lie.test.ts"
  - "packages/translate/src/funs.ts"
  - "packages/translate/test/eq-audit.test.ts"
  - "packages/translate/test/fixtures/literal-at-a-record/any-code.ts"
  - "packages/translate/test/fixtures/text-cast-to-a-tag/cycle-a.ts"
  - "packages/translate/test/fixtures/text-cast-to-a-tag/cycle-b.ts"
  - "packages/translate/test/literal-at-a-record.test.ts"
  - "packages/translate/test/oracle-native.test.ts"
  - "packages/translate/test/recorded/02a0e316e1177f46dd00c0c62460b08a21f1db21e848b415c8c8330bd3ed5cc8.json.gz"
  - "packages/translate/test/recorded/06064b7b673c09c973cd1718d7e80d619db232582b6cfa01644819fec35f44a4.json.gz"
  - "packages/translate/test/recorded/08f37514af99ec49c410b18120fbac9940990a76bd919e4205b00d513f1d78f3.json.gz"
  - "packages/translate/test/recorded/0c20d7252a848a62b315b946ae3cf70ba5c5e299cc88bb5ffbe53cdb01ad194c.json.gz"
  - "packages/translate/test/recorded/0da41c1cb917857018bd55154e959b0a08db9c1b19c99f52f8f1932aff82f0dd.json.gz"
  - "packages/translate/test/recorded/0fc1220fc9e9f24be8faf3f981322adfc92c99f306385f4494693cada62cf9d1.json.gz"
  - "packages/translate/test/recorded/13166c85afe302493bee6dbbc6f7b688263d58e3870d7215c2ab5cf97b98983e.json.gz"
  - "packages/translate/test/recorded/19e0a0bcb3a699b1f98999fc5bdbf2ddfcd1d38133a0139ce888571cfa954172.json.gz"
  - "packages/translate/test/recorded/1be2a7ba5cf89bf503a8ce94e1a4ca9d948548c5c57d8484e03c7d1143b457f2.json.gz"
  - "packages/translate/test/recorded/1e3eb67a60c904d131a9d089f59039061637325028cb9c5321e57f03b518cb13.json.gz"
  - "packages/translate/test/recorded/1f609f2befa108a56011890eace8c7e2367c0da3f22241bb510316903d89187e.json.gz"
  - "packages/translate/test/recorded/2036dc3f8e5f05b26672a384b6544dc20a286f433985450b93098d8dd4c1c9d0.json.gz"
  - "packages/translate/test/recorded/2089e53475815f2056e6d00318ed96096b5d033a3b0a99276a8a57404887a5c1.json.gz"
  - "packages/translate/test/recorded/267b8f620c9414452a95aa02fd756153d11cd240546fb3785cc18c274b69fd6a.json.gz"
  - "packages/translate/test/recorded/29d984a52397fdb81af150ecdd3e1e3e26c902166dae049caf452b4e1bc3fecd.json.gz"
  - "packages/translate/test/recorded/2c6b30beee06a5505a91826134deead353d28f483575e5560131ae3e8bc11640.json.gz"
  - "packages/translate/test/recorded/2f994e32e6ae4a2fd811dc6828df2dbc6e773164fe92f8c340624cd29d0683a1.json.gz"
  - "packages/translate/test/recorded/31db3b908dab4e16b7addf725fcab43ca7eb2656f1b187bdceb90af8186400f5.json.gz"
  - "packages/translate/test/recorded/32e185fc7661d911372a94d13042b40710d466fa701f81f0324c220b1f605e79.json.gz"
  - "packages/translate/test/recorded/37aec6148787e15f812f4b884048f4898384d5e81061d934cb4e2da68af3d61b.json.gz"
  - "packages/translate/test/recorded/38e430bee188d8dda1674349ac55e93d06fa7edf0f1bcb96bb8594fe50faa9ae.json.gz"
  - "packages/translate/test/recorded/3aadc42a0d8038274d402c4fc3a5e6f4387d5b1694d6cafd8f1903002b7f01b3.json.gz"
  - "packages/translate/test/recorded/3ce4b3951b32eab040488c2d2b47461604fc6e355f57019979037144e1ac00d4.json.gz"
  - "packages/translate/test/recorded/3fa2048f5b80f77a51d728529136d958446bf6b5ebc71496d522df14b1be0d94.json.gz"
  - "packages/translate/test/recorded/41fb23b3411a9049dffe2d3f56bd02cbf876da44ec125f3ddd44094a3d6f6ca8.json.gz"
  - "packages/translate/test/recorded/4641a6ed28de243b05bf46612d1a5d5b11970ac90792d48b20ee80d661383ae0.json.gz"
  - "packages/translate/test/recorded/4ad6e9d767b16968eb7f0903e34d60c52b1b6bf2514807b55b1ac8c4dbd74247.json.gz"
  - "packages/translate/test/recorded/4b1469e1f19eed34cf5956b3aa22bbde6e5b067c200c87d19d3749f228cb240c.json.gz"
  - "packages/translate/test/recorded/55b192639ad65f533edddc9759bbb4d3a788f630907663af5c8c21ad5e923db0.json.gz"
  - "packages/translate/test/recorded/589513fbb71a1d97c1ce07384670a1c3d76d10cf593093a06623607d5338b1d5.json.gz"
  - "packages/translate/test/recorded/5a1afd6541ff9474e6e35a36eacad04697cd5d9a957cb65aa0fc8ef329381819.json.gz"
  - "packages/translate/test/recorded/5f1e4fe1e9bb31cfeab1b181fddf814689a74a851b4161438e135a8f4f6eb6db.json.gz"
  - "packages/translate/test/recorded/616f8314907d380873b2933f657f54dbf1d146d21e1a6ed914069f1d36da7856.json.gz"
  - "packages/translate/test/recorded/678f01be64b7b987d9bc50b67fe71312c50e5710f59660935c3d868bc6bf5fab.json.gz"
  - "packages/translate/test/recorded/6c74a43b1887603d5d9dff6c157dd0f24b3f43ad54ca169b2942d37f06c67069.json.gz"
  - "packages/translate/test/recorded/6d7c8223609de75e90d99446d6f3e956946a569ff30e018f0eb54e2fcb98d522.json.gz"
  - "packages/translate/test/recorded/6f64cd8e1b6015c3926df606a768c66a778c40133a4f3c32b6e586275de521f0.json.gz"
  - "packages/translate/test/recorded/7008d11cc2bbbc93d11333abdb6781bd0245df626a6d12e547b17112cfd7c188.json.gz"
  - "packages/translate/test/recorded/7159af9adf8e32190f611586744db7ffb8cd7a3be5a7d84b242c401c1ea6a32b.json.gz"
  - "packages/translate/test/recorded/7517b7744624ed93ae64d5f6f385610b43309ea31e3c91ffaf3f0b4fe316421a.json.gz"
  - "packages/translate/test/recorded/75515f41bf6ebfc095450b6984f6482c9b3a8f7b888cc9b5c2a555eb33cbc127.json.gz"
  - "packages/translate/test/recorded/7b3006cc475e1091042dec94ff7397a8924bfecd21bc9e8d57f0c2028bb26c46.json.gz"
  - "packages/translate/test/recorded/7e631e12701bbcbf278724cfe11c7d8c567c2dab6f91113252e6a63f6350bb1b.json.gz"
  - "packages/translate/test/recorded/7f38688011db86a12ac45c7aa41e9a2b09a565bd34f442d3210a00fceb077c26.json.gz"
  - "packages/translate/test/recorded/8c9adb53ca5eaf60f366ad96bb9867b75265981dec3b35b3d419d95f14641e63.json.gz"
  - "packages/translate/test/recorded/8fefcaf1c0d2a39404f9bdbf853828cf7a493d6f0749dc1ed322fafbf44c290c.json.gz"
  - "packages/translate/test/recorded/90b4047e347fea7ec2f2af318e77673048e20ad48c8c61b35a14c8c3545e0c39.json.gz"
  - "packages/translate/test/recorded/9251dacc3ebc84ea0d99b203ad78a7085ffcacb0d3f473ddd9acb973f7721072.json.gz"
  - "packages/translate/test/recorded/928e6c12431e7bc738775f4a97992744f09d53bb227b4198d378214d731114f2.json.gz"
  - "packages/translate/test/recorded/93c2ffd709b31d072c878e5db7aee65a87929cd14c5229431011c5cae2c77ee2.json.gz"
  - "packages/translate/test/recorded/9830153f6ab122d1add3b506ba6b3a8ce976bf18d0f4060296a1a669e84e1843.json.gz"
  - "packages/translate/test/recorded/9a2af57075b2ac79dcd62807f0005f3e1077258a6791cd00bbbe1771ea1eb2cf.json.gz"
  - "packages/translate/test/recorded/9cee805646a7575428b6a8ff2aba11de8bd83bafbb05e31489dffe152d8dbb69.json.gz"
  - "packages/translate/test/recorded/a3f76b3e4ef823678be717b6020460d6e3f6529e5cb950a2399abd186e34f77a.json.gz"
  - "packages/translate/test/recorded/a58d04f46db06148663a6e1d6651320c7176051dfc9c38185f439242e7eddef0.json.gz"
  - "packages/translate/test/recorded/a70b2579d93c69878b2eed9965725524a3e5c59fb0dc670ee0ff2d1a7c37eebe.json.gz"
  - "packages/translate/test/recorded/a87bbf1629b34fea144d88ef9a48c30097f77f0df12790bb57d161785234854d.json.gz"
  - "packages/translate/test/recorded/a88f301ee469dbb45b1872d81e47ed7a199b6a37e1ec2d9da2f67c86e17d3699.json.gz"
  - "packages/translate/test/recorded/ad5a0d5883e64248b3c71943c837180077b2e0a3c746840f1edaa379008d9ff5.json.gz"
  - "packages/translate/test/recorded/afac27e8eb0a105521c9d4dcbfdd92006e79050d185bfba28268bceb1400a2a9.json.gz"
  - "packages/translate/test/recorded/bcc75f5b3e563ecec79546f6eab41ccdcc13774a8e6f7b2c759313c532113a8f.json.gz"
  - "packages/translate/test/recorded/c4836445d4b08514dab0afabb79b49b78f26787b53e2af8bfe2227c314db26ff.json.gz"
  - "packages/translate/test/recorded/c8cac7159ef750076192c0e64e7b77b44c9f6015e4288ddb7041eea05895767c.json.gz"
  - "packages/translate/test/recorded/cc5265cfe0edbb4ae5b56ff2de3290656803c3403ee997c883369c896bceed6c.json.gz"
  - "packages/translate/test/recorded/ccebb8a8a25cbe7df7c6962347fe80f9c575cc6901576166c2e2adb53c7861f5.json.gz"
  - "packages/translate/test/recorded/ce6683f3e8da6e49206d3c1410317e55b419a9e4634eae9f91e586c4c45756a2.json.gz"
  - "packages/translate/test/recorded/d18a8581a4fd1b92714eb8b943e08bc91396ff68db4f099f7b8e99bd59b52a5a.json.gz"
  - "packages/translate/test/recorded/d8989558c92fa87f64f0403b8680d8efba08e77b855ab602a65bc1c60a0b16cb.json.gz"
  - "packages/translate/test/recorded/d99a534d3451169213fbe89a86214fc3263b725b3add348b3d59b9bc81b36190.json.gz"
  - "packages/translate/test/recorded/e13133e98c2831708c1d8edaf29cfe8ffc846cddd9dd7c4e69beb5213816e72e.json.gz"
  - "packages/translate/test/recorded/e45c00b90eb549cc6a05c43657e5fcc4604f69610c9fc9623f6683ff4f4463b2.json.gz"
  - "packages/translate/test/recorded/ea7ef327b1d5e252e4c3f59c3b891a8adbd71fa8ec48154ccc8a5750098424f5.json.gz"
  - "packages/translate/test/recorded/eaf828e45cc2500fca6bd77153100b2a1af4c0f400a8131202ad765a787c0718.json.gz"
  - "packages/translate/test/recorded/eb5fa190dffc2731caa6ea61f72f6986262366a82a04f3bb87013fe43c6eb4ca.json.gz"
  - "packages/translate/test/recorded/ebc2fa8832defe02e118c5c94b66e14cd857e0b6474e35efca24a550412e0c80.json.gz"
  - "packages/translate/test/recorded/ee261100ff2f0a1f971a1190279206e95f7434648470a1eb0ca499610b323904.json.gz"
  - "packages/translate/test/recorded/ef7c9298c6d3b4604000f1d3516ed7995cea5114be3431b1166e0735d76d7a43.json.gz"
  - "packages/translate/test/recorded/f097544313568e252eaedea0ac2bbdf0489b8797b1011356d212d9168459190d.json.gz"
  - "packages/translate/test/recorded/f20bf4be267425ccba78a165297884a276fc2595d1d93c75d627a136dff6f990.json.gz"
  - "packages/translate/test/recorded/f340fd839a52181736414adaafa59ae5addae4253bca5391d68590401581076a.json.gz"
  - "packages/translate/test/recorded/fb225369e0bc5f2b1a47d0be279241da87950c02f56883bc35ed26c7d5d82e8e.json.gz"
  - "packages/translate/test/recorded/fcfd5ed1e15d82d3191026847697d49f9805afd61f1558f54a0f621d2e1af382.json.gz"
  - "packages/translate/test/recorded/fea88f9d6c81a4c84bc2fb53be73a19f0792446c9e6cd467bb183242f66c352d.json.gz"
  - "packages/translate/test/recorded/ffd54497e91fd1a098d5039fa9dec986e5e39d568bbd4e0ecb3e99fe7a485ae6.json.gz"
  - "packages/translate/test/recorded/requests/cli/function-input-register.json"
  - "packages/translate/test/text-cast-to-a-tag.test.ts"
  - "packages/tsir/src/builtins/held.ts"
  - "packages/tsir/src/builtins/index.ts"
  - "packages/tsir/src/graph.ts"
  - "packages/tsir/src/reported-value.ts"
  - "packages/tsir/src/value.ts"
  - "packages/tsir/test/builtins-catalogue.test.ts"
  - "packages/tsir/test/deep-values.test.ts"
  - "packages/tsir/test/reported-value.test.ts"
  - "packages/tsir/test/value.codec.test.ts"
  - "packages/tsir/test/value.test.ts"
  - "scripts/lib/memory-scope.mjs"
  - "scripts/lib/test-record.mjs"
  - "spec/behaviors/006-p4-drt.md"
  - "spec/changes/CCR-EL-543.md"
  - "spec/changes/CCR-EL-547.md"
  - "spec/changes/CCR-EL-588.md"
  - "spec/changes/CCR-EL-592.md"
  - "spec/changes/CCR-EL-598.md"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/009-drt-encoding.md"
  - "tests/builtin-facts-guard.test.ts"
  - "tests/differential/label-lattice.differential.test.ts"
  - "tests/differential/predicate-agreement.differential.test.ts"
  - "tests/differential/service-port.differential.test.ts"
  - "tests/differential/simplify-policy.differential.test.ts"
  - "tests/heavy-guards.test.ts"
  - "tests/mutation-scope.test.ts"
  - "tests/test-record.test.ts"
  - "tests/test-reuse.test.ts"
  - "tests/vitest-projects.test.ts"
kpis: [TSL-S2]
adrs: []
evidence: []
---

# T-P6-593 — Every boundary of a theorem is on the screen

> **Filed 2026-12-29 under PROTOCOL §16** by obj-O7 on the coordinator's order (objective O9), for a506a7f575ffdb1ad.

## Goal
Whoever reads only the screen does not take a theorem about the model for one about Node.

## Why
The program and the theorem `caught_never_one` of T-P6-592, or the same with `xs[0]!` in place of the predicate: Node answers 1, and the theorem `… ≠ some (.ok 1)` is PROVEN, because the model stops where Node throws, and Node goes on in the `catch`. The report file has `boundaries: ["model-fault", "not-compared"]` for it. The line on the screen has neither:

```
MyProofs.caught_never_one: PROVEN · rests on a:nonNull.1 a:realm.1 … c:callers · every caller of bang, caught passes values of the declared types
```

## Instructions
1. Each entry of `boundaries` is said on the line of its theorem, in plain words and not by its name alone. One table holds the words, so a new boundary without words is an error.
2. Words for `model-fault`: "in this theorem the model may have stopped where Node throws and goes on".
3. In gate mode as well, where the table is left out: the theorems with `model-fault` are counted in one line, and those of instruction 4 are named.
4. Which theorems can say something false of Node for that reason can be told from the form of the statement, if only the harmless forms are recognised and every other one gets the note. "The call answered", `run (f …) = some (.ok …)` or `= some (.error (.thrown …))`, is harmless where the theorem claims it, because the model did not stop there. Where the theorem assumes it, it gets the note: `run (caught []) = some (.ok 1) → 1 = 2` is proven because the model stopped. For `≠` it is the other way round. The sides change behind `→`, `¬` and `≠`; `∧`, `∨` and `∃` need all their parts harmless, `↔` both parts in both directions. A definition is looked through. An equation of two calls, and one that says itself that the model stopped, get the note. (Corrected by obj-O9 with the author's agreement: the first text called such an assumption harmless.)
5. Only a theorem that reaches a function with a place where the model may stop gets the note, whatever its form: the others stay clean, or people learn to skip the line. `model-fault` stands in the report file exactly for those today.
6. The form is read from the elaborated statement in the environment, not from its text. Where a statement cannot be read to its end, it is noted.

## Acceptance criteria
- [ ] Both programs are rows of a test that reads the screen: the note is on the line of the theorem.
- [ ] Every boundary in the report file is on the screen; a boundary taken out of the line makes a test red.
- [ ] For each form of instruction 4 a theorem that is PROVEN, with and without the note, among them one behind a definition.
- [ ] A theorem `≠` about a function that cannot stop has no note.
- [ ] How many theorems of the corpus get the note, by name, in the handoff. Counted: of 956 theorems 427 reach no place that can stop; of the other 529, 302 are harmless and 227 get the note. (The first rough count, over the printed text, was 357 and 172.)
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
(append-only)

### 2026-12-29T05:04Z · obj-O9 · in-progress → review
- Did: `packages/cli/src/theorem-words.ts` holds the words of every boundary and kind of assumption, typed by the kinds of the report; the row of a theorem says them, and in gate mode each boundary has a line. The new boundary `stop-unseen` ("MAY BE FALSE IN NODE") is decided by `packages/cli/src/lean/answers.ts` on the elaborated statement; the gate mode names its theorems.
- Departs from the first text of instruction 4, which called an assumption "the call answered" harmless: `run (caught []) = some (.ok 1) → 1 = 2` is proven only because the model stopped. The author agreed; the instruction is corrected above.
- Found by a16a6959638695214 before the review: `run (g y) *> some …` of `Option` leaves the stop aside and had no note. A stop in a state, or as a value inside another result, is the same; all have rows.
- Count: of 956 theorems 427 reach no place that can stop; of the other 529, 302 are clean and 227 have the note: 101 say that two calls are equal (or another equation), 84 assume that a call answered, 27 say themselves that the model stops, 12 are a ≠ or ¬, 2 an ↔, 1 an ∨. The 84 are counted by a run with that rule off, the rest by the text of the statement. By name, below `TsLeanProofs`:
  - ChainSafety (14): chain_eq_defers chain_eq_grants chain_gte_defers_of_le_false chain_gte_grants chain_gte_unsatisfied_defers chain_lt_grants chain_lt_unsatisfied_defers chain_neq_defers chain_neq_grants chain_two_agrees_nested_or chain_two_denies chain_two_short_circuit chain_unknown_op_defers eq_nan_defers
  - ClassServicePort (1): lookupName_matches_directory
  - DecisionFold (24): FaultFree.ok allOf_commutes_fails_without_ok_premise allOf_decides_conjunction allOf_denies_on_child_deny allOf_short_circuit anyOf_decides_disjunction anyOf_grants_on_child_grant anyOf_short_circuit evalNode_allOf evalNode_allOf_absent_right_denies evalNode_allOf_absent_right_never_grants evalNode_allOf_commutes evalNode_allOf_idempotent evalNode_anyOf evalNode_anyOf_absent_left_defers evalNode_anyOf_commutes evalNode_levelGte_some evalNode_level_monotone evalNode_outcome evalNode_permission_monotone evalNode_role_monotone evalNode_run_ne_none level_leaf_frac_bound_faults permission_monotone_fails_without_fault_freedom
  - FieldPathProject (3): groupByHead_drops_empty groupByHead_eq_app projectRec_of_grantsWhole
  - FieldPathShape (10): compareFieldPaths_of_shapes compareFieldPaths_symm compareShapes_frac_reach_refl compareShapes_nan_symm_fails compareShapes_symm compareShapes_unfold isStrictPrefix_not_both samePath_symm shapeOf_of_split shapeOf_reach
  - GroupByHead (1): groupByHead_drops_empty
  - IterativeJsonDepthGuard (8): exceedsJsonDepth_arr_empty exceedsJsonDepth_mono exceedsJsonDepth_null exceedsJsonDepth_obj_empty exceedsJsonDepth_other_fails exceedsJsonDepth_terminates exceeds_root unfold_eq
  - IterativeRoleNames (8): flatOf_mem flattenAll_fold_mem flattenAll_mem_of_role flattenPermissions_eq flatten_inherits_parent flatten_rec_inherits_parent names_inherits_parent names_rec_inherits_parent
  - JsonDepthGuard (17): exceedsJsonDepthRec_leaf_bool exceedsJsonDepthRec_leaf_null exceedsJsonDepthRec_leaf_num exceedsJsonDepthRec_leaf_str exceedsJsonDepthRec_leaf_undef exceedsJsonDepthRec_mono exceedsJsonDepth_arr_empty exceedsJsonDepth_eq exceedsJsonDepth_mono exceedsJsonDepth_obj_empty exceedsJsonDepth_other_fails rec_arr rec_leaf rec_mono_core rec_obj rec_other_object rec_posInf_never_true
  - JsonGetByPath (12): getByPathAt_arr getByPathAt_base getByPathAt_nan_index_fails getByPathAt_not_plain getByPathAt_null getByPathAt_obj_hit getByPathAt_obj_miss getByPathAt_obj_step getByPathAt_of_ge getByPath_other_object_fails getByPath_split getByPath_undefined_value_is_miss
  - JsonPredicates (4): containsValue_arr containsValue_obj_identity_fails containsValue_str_iff containsValue_str_str
  - LabelLattice (7): covers_of_labelDominates dom_false_iff dom_iff frac_level_faults label_dominates_transitive mutual_dominance_forces_equal_level mutual_dominance_forces_mutual_covers
  - LedgerAccounting (8): applyCredit_absent applyCredit_present count_map_credit credit_count_absent credit_count_present credit_total transfer_conserves_general transfer_duplicate_names_break_conservation
  - MatcherEval (10): eval_every eval_every_unfolds eval_gte eval_gte_frac_faults eval_gte_singleton eval_some eval_some_unfolds evaluateMExpr_outcome every_gte_same_as_gte some_gte_flattens
  - MatcherRefs (3): references_triple_wrap_defers references_wrap references_wrap_defers
  - MatcherUnion (6): matcherDepth_everyMatch matcherDepth_everyMatch_rec matcherDepth_fieldMatch matcherDepth_fieldMatch_rec matcherDepth_someMatch matcherDepth_someMatch_rec
  - NumberGuardErasure (4): isBoundedValue_frac_faults isBoundedValue_of_finite isInvalidPermits_is_negation isValidPermits_frac
  - PaymentIdempotency (3): no_additional_charge_on_stored no_additional_charge_on_stored_key processPayment_stored
  - PaymentPort (3): checkout_charge_bounds checkout_decline_propagates checkout_receipt_backed
  - PolicyFieldOptions (1): hasRole_empty_restriction_ne_omitted
  - PolicyHistoryOptions (1): hasActed_scope_iff
  - PredicateAgreement (19): all2_agrees all2_agrees_bind all2_explains_every_node any2_agrees any2_agrees_bind any2_explains_every_node compile_leaf_agrees compile_leaf_agrees_bind explainAll2_fragments_nonempty explainAny2_fragments_nonempty explainCompare_eq explainCompare_frac_faults explainCompare_frag_nonempty explainCompare_unsafe_faults explainNegate_fragments_nonempty explanations_nonempty negate_agrees negate_agrees_bind negate_explains_every_node
  - PredicateTree (31): evalDirect_and_general evalDirect_negate_general evalDirect_negate_true_iff evalDirect_or_fault_witness evalDirect_or_general evalDirect_or_true_iff evalTreeDirect_and evalTreeDirect_compare_eq evalTreeDirect_compare_gte evalTreeDirect_compare_neq evalTreeDirect_compare_other evalTreeDirect_negate evalTreeDirect_or evalTreeDirect_outcome evalTree_and evalTree_compare_eq evalTree_compare_gte evalTree_compare_neq evalTree_compare_other evalTree_imp_direct evalTree_negate evalTree_or evalTree_outcome eval_and_general eval_negate_general eval_negate_true_iff eval_or_eager_fault_witness eval_or_general eval_or_true_iff faultyDirect_faults faulty_faults
  - SchemaStructWidening (2): describeSignature_eq describeSignature_frac_faults
  - SecurityLabel (2): join_frac_level_fails subset_of_covers
  - ServicePort (1): activate_returns_requested_user
  - SignatureHistory (1): signatureCount_matches_signaturesFor
  - SimplifyPolicy (13): mapM_simplify_fixed simplify_allOf_eq simplify_allOf_of simplify_anyOf_eq simplify_anyOf_of simplify_labeled_eq simplify_labeled_of simplify_not_eq simplify_not_of simplify_obliged_eq simplify_obliged_of simplify_rules_eq simplify_rules_preserves
  - TransferSafety (7): reject_insufficient_funds_on_empty_ledger reject_invalid_amount_leaves_accounts runTransfers_conserves_total transfer_conserves_two_account transfer_two_exact transfer_two_rejected transfer_two_success
  - VisibleFields (2): unionFields_comm unionFields_comm_witness
  - VoidAndReturnRecord (1): fieldsKey_empty_ne_none
- Acceptance: `npx vitest run packages/cli/test/theorem-notes-on-screen.test.ts` → exit 0. The 30 test files that read a report or Lean's answer → 1594 of 1595; the red one expected no note on `pwrap n = pwrap n`, two equal calls, and now names it. After that commit: it, verify, report, theorem-notes, spread-calls → exit 0, 273. Types 0; source-readers, source-rows, static-steps, guards, gate-readers, vitest-projects, touches-diff, affected-tests --run → exit 0. `pnpm check` not run (§9.2).
- Tree: 5aeea6525bec700d30ba7a8bf13d97c83c5bd694; base 9e4e4a4217292c0cddce71a719677b7a647abc9d
- Baseline-only: no
- Probes: 45 mutants by hand of the Lean rule, all killed; those that lived on the way gave rows, or showed code that was not needed and is gone.
- Regenerated artifacts: changed: the corpus report and its digest (the boundary `stop-unseen` and the words; no status changed), 12 recorded Lean scenarios.
- Flakes: none
- Evidence: branch `tsl/T-P6-593`, 005a3c464
- Deviations: 1. a theorem that only looks at a field of a record with functions gets the note though it is harmless; the corpus has none that lacks another reason that I know of, and the note is on the safe side.
- Open: a branch that adds a kind of boundary or assumption (T-P6-553, T-P6-592, `proof-build` in O1) has to give it words, or the types are red.
- Next: the reviewer a16a6959638695214.
