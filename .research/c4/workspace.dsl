/*
 * ts-lean: C4 model (to-be), Structurizr DSL.
 * Mirrors .research/10-c4-model.md §2–§4. Render with Structurizr Lite / CLI:
 *   docker run -it --rm -p 8080:8080 -v $PWD/.research/c4:/usr/local/structurizr structurizr/lite
 */
workspace "ts-lean" "Aeneas-style TypeScript → Lean verifier (to-be architecture)" {

    model {
        dev = person "TS developer" "Owns any TypeScript project (Effect or not)."
        prover = person "Proof engineer" "Writes specs/theorems over generated Lean; maintains External models."
        auditor = person "Auditor / client" "Consumes verification reports, assumption register and evidence."

        proj = softwareSystem "Target TS project" "tsconfig + sources + node_modules." "External"
        tsgo = softwareSystem "TypeScript 7 (tsgo)" "Official compiler; Program + Checker via typescript/unstable/sync (pinned)." "External"
        leanTc = softwareSystem "Lean 4 toolchain" "lean, lake; core Std.WP (vcgen), grind, partial_fixpoint." "External"
        leanLibs = softwareSystem "Lean libraries" "Batteries / Mathlib (optional)." "External"
        test262 = softwareSystem "test262" "ECMAScript conformance suite." "External"
        ci = softwareSystem "CI system" "Runs ts-lean verify --gate." "External"

        tsl = softwareSystem "ts-lean" "Translates selected TS functions to Lean, validates the translation (DRT), tracks proofs and assumptions." {

            cli = container "ts-lean CLI" "verify | extract | drt | report | init" "Node/TypeScript"

            front = container "ts-lean-front" "Charon analogue: TS program → TSIR (typed, versioned JSON)." "TypeScript library" {
                loader = component "Project Loader" "Opens tsconfig snapshot; enforces strict flags; semantic-diagnostics gate (TSL-S1)." "TS"
                selector = component "Target Selector" "Chooses functions to verify; the rest becomes opaque." "TS"
                symRes = component "Symbol Resolver" "getSymbolAtLocation / getAliasedSymbol; declaration origin." "TS"
                typeMap = component "Type Mapper" "Checker Type → TSIR type; refuses unmappable types." "TS"
                lowering = component "Lowering" "Typed AST → TSIR; keeps control flow." "TS"
                ownership = component "Ownership & Alias Analysis" "Tier-1 borrow-check analogue; refuse on aliasing." "TS"
                effects = component "Effect Analysis" "pure / throws / mutates / async / library effect." "TS"
                libRegistry = component "Library Model Registry" "Builtins + adapters recognized by symbol origin." "TS"
                trust = component "Trust Annotator" "any / as / ! / external inputs → assumptions (TSL-S4)." "TS"
                diagnostics = component "Diagnostics" "Located E-code refusals + source maps." "TS"
                serializer = component "IR Serializer" "Schema-versioned, content-hashed TSIR; determinism check (TSL-S6)." "TS"
            }

            irStore = container "TSIR store" "Per-module IR files, content-hashed, cached." "JSON files" "Database"

            translator = container "Translator" "Aeneas analogue: TSIR → Lean (JsResult, partial_fixpoint loops)." "TypeScript library" {
                irLoader = component "IR Loader & Validator" "Validates TSIR schema version." "TS"
                mangler = component "Name Mangler" "Stable Lean identifiers." "TS"
                typeEmit = component "Type Emitter" "structures / inductives / abbrevs." "TS"
                funEmit = component "Function Emitter" "do-notation in JsResult; checked JsNum ops." "TS"
                loopLower = component "Loop Lowering" "Loops → local defs with partial_fixpoint." "TS"
                backward = component "Backward-function Emitter" "Owned-param mutation → return updated value." "TS"
                extGen = component "External Template Generator" "TypesExternal / FunsExternal templates." "TS"
                regenGuard = component "Regeneration Guard" "Never overwrites hand-written files." "TS"
                srcMap = component "Source Map Writer" "Lean decl ↔ TS span." "TS"
            }

            workspaceLean = container "Lean workspace" "Generated Types/Funs; hand-written External + Proofs." "Lake package" "Database"

            tsLeanLib = container "TsLean Lean library" "JsResult, JsNum, JsString (UTF-16), builtins, WP instances, spec lemmas, adapters." "Lean/Lake package" {
                jsResult = component "JsResult" "ExceptT JsFault Option: ok | throw | fail | div." "Lean"
                jsNum = component "JsNum" "number as checked Int; bigint as Int; Float64 opt-in." "Lean"
                jsString = component "JsString" "UTF-16 code-unit model." "Lean"
                builtins = component "Builtins models" "Array, Map, Set, JSON, Math, Object." "Lean"
                specLemmas = component "Spec lemmas" "Specs used by vcgen / simp / grind." "Lean"
                wpInst = component "WP instances" "Std.WP instances for JsResult (D-2)." "Lean"
                adapters = component "Adapters" "Lib/Effect, Lib/Promise, …" "Lean"
            }

            drt = container "DRT harness" "Type-derived inputs; TS vs Lean oracle comparison; test262 subset." "Node + fast-check" {
                arbDeriver = component "Arbitrary Deriver" "Types → fast-check arbitraries." "TS"
                tsRunner = component "TS Runner" "Calls the real module." "Node"
                oracleClient = component "Lean Oracle Client" "JSON-lines protocol to the oracle." "Node"
                comparator = component "Comparator" "Structural equality with JS edge-case policy." "TS"
                shrinker = component "Shrinker & Reporter" "Minimal counterexamples (TSL-S3)." "fast-check"
                t262Runner = component "test262 Runner" "Builtins conformance (TSL-S7)." "Node"
            }

            smt = container "SMT Analyzer" "Bounded symbolic checks, counterexamples, divergence search, DRT input generation (doc 11)." "Node + z3-solver (wasm) / native z3" {
                smtEnc = component "TSIR → SMT Encoder" "JsNum as Int + nonInt, ADTs, Seq arrays, bounded unrolling." "TS"
                smtPlan = component "Query Planner" "Negated specs, no-fail, divergence queries." "TS"
                smtSolve = component "Solver Driver" "Timeouts, pinned version, incremental." "z3"
                smtReify = component "Counterexample Reifier" "Z3 model → TS value; replay before reporting (TSL-S8)." "TS"
                smtGen = component "Input Generator" "Precondition-satisfying DRT inputs." "TS"
                smtCls = component "Result Classifier" "REFUTED / BOUNDED(N) / unknown; never PROVEN." "TS"
            }

            oracle = container "Lean oracle" "Runs generated functions over JSON lines." "Native executable (lake exe)"

            evidence = container "Evidence & report" "Proof status, axiom audit, assumptions, traceability, KPIs, HTML/JSON report." "Node" {
                proofStatus = component "Proof Status Collector" "Theorem status + #print axioms." "Node"
                assumptionReg = component "Assumption Register" "All trust points, none silent." "Node"
                traceability = component "Traceability" "Requirement ↔ TS ↔ Lean ↔ theorem ↔ DRT." "Node"
                kpiCollector = component "KPI Collector" "metrics/*.json for TSL-* KPIs." "Node"
                renderer = component "Report Renderer" "HTML + JSON report." "Node"
            }
        }

        # Context relationships
        dev -> proj "Writes code, optional //@ specs"
        dev -> cli "Runs"
        prover -> workspaceLean "Writes Proofs/ and External models"
        auditor -> evidence "Reads report and assumption register"
        ci -> cli "ts-lean verify --gate"

        # Container relationships
        cli -> front "extract"
        cli -> translator "translate"
        cli -> leanTc "lake build"
        cli -> drt "run DRT"
        cli -> evidence "collect"
        front -> tsgo "Program/Checker over IPC" "typescript/unstable/sync"
        front -> proj "Reads tsconfig + sources"
        front -> irStore "Writes TSIR"
        translator -> irStore "Reads TSIR"
        translator -> workspaceLean "Writes generated files + templates"
        workspaceLean -> tsLeanLib "imports"
        tsLeanLib -> leanLibs "imports (optional)"
        oracle -> workspaceLean "Built from"
        drt -> oracle "JSON lines over stdio"
        drt -> proj "Imports real modules"
        drt -> test262 "Runs selected tests"
        evidence -> workspaceLean "Reads proof status"
        evidence -> irStore "Reads assumptions / source maps"
        smt -> irStore "Encodes TSIR"
        smt -> drt "Inputs and counterexamples to replay"
        evidence -> smt "Reads BOUNDED / REFUTED results"
        cli -> smt "analyze"
        smtEnc -> smtPlan "encoded function"
        smtPlan -> smtSolve "queries"
        smtSolve -> smtReify "sat models"
        smtSolve -> smtCls "unsat / unknown"
        smtReify -> drt "replay"
        smtGen -> drt "inputs"
        smtCls -> evidence "claim levels"

        # Component relationships (front)
        loader -> tsgo "updateSnapshot / diagnostics"
        selector -> symRes "entry symbols"
        lowering -> symRes "resolve"
        lowering -> typeMap "node types"
        typeMap -> tsgo "getTypeAtLocation (batched)"
        lowering -> libRegistry "known library call?"
        lowering -> ownership "IR function"
        ownership -> effects "mutation facts"
        lowering -> trust "casts / any / externals"
        lowering -> diagnostics "unsupported"
        ownership -> diagnostics "alias violation"
        serializer -> irStore "writes"

        # Component relationships (translator)
        irLoader -> mangler "IR"
        mangler -> typeEmit "names"
        mangler -> funEmit "names"
        funEmit -> loopLower "loop nodes"
        funEmit -> backward "mutating calls"
        funEmit -> extGen "opaque callees"
        typeEmit -> regenGuard "files"
        funEmit -> regenGuard "files"
        funEmit -> srcMap "spans"
        regenGuard -> workspaceLean "writes"

        # Component relationships (Lean library)
        jsNum -> jsResult "failures"
        builtins -> jsResult "results"
        specLemmas -> builtins "specifies"
        wpInst -> jsResult "interprets"
        adapters -> jsResult "built on"

        # Component relationships (DRT)
        arbDeriver -> tsRunner "inputs"
        arbDeriver -> oracleClient "same inputs"
        oracleClient -> oracle "JSON lines"
        tsRunner -> comparator "result"
        oracleClient -> comparator "result"
        comparator -> shrinker "mismatch"

        # Component relationships (evidence)
        proofStatus -> renderer "status"
        assumptionReg -> renderer "assumptions"
        traceability -> renderer "links"
        kpiCollector -> renderer "metrics"

        deploymentEnvironment "Developer" {
            deploymentNode "Developer machine" "" "macOS / Linux" {
                deploymentNode "Node ≥ 22" "" "ts-lean npm packages" {
                    containerInstance cli
                    containerInstance front
                    containerInstance translator
                    containerInstance drt
                    containerInstance evidence
                    containerInstance smt
                }
                deploymentNode "elan-managed Lean" "" "lean-toolchain pinned" {
                    containerInstance tsLeanLib
                    containerInstance workspaceLean
                    containerInstance oracle
                }
            }
        }

        deploymentEnvironment "CI" {
            deploymentNode "CI runner" "" "ubuntu; cached ~/.elan, .lake, pnpm store" {
                deploymentNode "Node ≥ 22" "" "" {
                    containerInstance cli
                    containerInstance front
                    containerInstance translator
                    containerInstance drt
                    containerInstance evidence
                }
                deploymentNode "Lean" "" "" {
                    containerInstance tsLeanLib
                    containerInstance workspaceLean
                    containerInstance oracle
                }
                deploymentNode "Artifacts" "" "report.json/html, metrics/*.json, TSIR" {
                    containerInstance irStore
                }
            }
        }
    }

    views {
        systemContext tsl "L1-Context" {
            include *
            autoLayout
        }
        container tsl "L2-Containers" {
            include *
            autoLayout
        }
        component front "L3-Front" {
            include *
            autoLayout
        }
        component translator "L3-Translator" {
            include *
            autoLayout
        }
        component tsLeanLib "L3-TsLean" {
            include *
            autoLayout
        }
        component drt "L3-DRT" {
            include *
            autoLayout
        }
        component smt "L3-SMT" {
            include *
            autoLayout
        }
        component evidence "L3-Evidence" {
            include *
            autoLayout
        }
        dynamic tsl "Dyn-Verify" "ts-lean verify (happy path)" {
            dev -> cli "ts-lean verify --gate"
            cli -> front "extract"
            front -> tsgo "diagnostics + batched types/symbols"
            front -> irStore "writes TSIR"
            cli -> translator "translate"
            translator -> workspaceLean "writes generated Lean"
            cli -> leanTc "lake build"
            cli -> drt "run DRT"
            drt -> oracle "JSON lines"
            cli -> evidence "collect"
            autoLayout
        }
        deployment tsl "CI" "Deploy-CI" {
            include *
            autoLayout
        }
        styles {
            element "Person" {
                shape Person
            }
            element "External" {
                background #999999
                color #ffffff
            }
            element "Database" {
                shape Cylinder
            }
        }
    }
}
