# Effect Lean — Dream-Team Roster Index

100 engineers (living practitioners and foundational figures) selected to build **Effect Lean** per `PRD.md`:
a toolchain that extracts a supported TypeScript/Effect subset into an Effect IR, lowers it to Lean 4,
and carries machine-checked proofs of business invariants, architecturally modeled on Aeneas/Charon.

References in each file were verified by parallel research passes (canonical papers, official repos, primary sources).
URLs appear only where confidence in the link is high; otherwise works are cited as title + venue + year.

## File format

Each `NNN-slug.md` contains: cluster + roster role + PRD section anchors, *why this engineer* for this build,
verified references (papers/books/repos with why each helps), and a *study first* list.

## Clusters

| Cluster | Name | Focus |
| --- | --- | --- |
| C1 | Foundations of computation & effects | Mathematical bedrock: λ-calculus, proofs-as-programs, dependent types, monadic semantics. Explains why the generated Lean code IS the proof and how Effect<A,E,R> maps to a computational metalanguage. |
| C2 | Algebraic effects & handlers | The direct theory for formalizing Effect services, handlers, layers and the requirements channel as a typed calculus with effect rows. |
| C3 | Proof-assistant builders | How to emit, maintain and kernel-check machine-verified models at scale; IDE-proof integration; proving only the critical corner. |
| C4 | Lean 4 core, present day | The people who built the target toolchain: elaborator, kernel, simp/tactics, LSP, deterministic builds, automation frameworks. |
| C5 | Verified compilers & source↔model correspondence | The hardest PRD problem: proving the extracted model corresponds to the source. Verified pipelines, refinement, semantics for real languages, differential oracles. |
| C6 | Rust-verification precedents (Aeneas lineage) | Direct ancestors of this product: Charon/LLBC → Aeneas Lean backend, Verus, Prusti, Creusot. IR design and VCGen patterns to copy. |
| C7 | Program logic & specification engineering | Pre/post conditions, invariants, refinement, state machines, and spec languages practitioners actually use — the spec({...}) layer. |
| C8 | Concurrency semantics (V1+) | What a sequential model may NOT claim about fibers; how to later add a sound concurrency semantics. |
| C9 | Automated reasoning & semantics-derived tooling | SMT-style decision procedures under generated tactics, invariant inference, executable semantics as differential oracle. |
| C10 | TypeScript & Effect ecosystem | The surface being extracted: TS Compiler API (Program/TypeChecker) and Effect runtime/Schema/Layers semantics. |
| C11 | Testing, differential validation & review | Property-based testing of the compiler, golden tests, differential testing vs the Effect runtime, mandatory human review gates. |
| C12 | GxP-grade assurance & certification | Regulated-industry discipline: traceable evidence, assumption registers, verification reports, tool qualification, KPI/cost models. |
| C13 | Delivery, DX & process | Module decomposition that survives, diagnostics UX, proof-file layout, measurement-driven engineering. |

## Roster

| # | Agent | File | Cluster | Roster role | PRD anchors |
| ---: | --- | --- | --- | --- | --- |
| 001 | Alonzo Church | [`001-alonzo-church.md`](001-alonzo-church.md) | C1 | λ-calculus & term model | §22 core IR, §25 effect representation, §57 TCB |
| 002 | William Howard | [`002-william-howard.md`](002-william-howard.md) | C1 | proofs-as-programs | §25 model, §29 correspondence, §32 specs |
| 003 | Nicolaas Govert de Bruijn | [`003-nicolaas-govert-de-bruijn.md`](003-nicolaas-govert-de-bruijn.md) | C1 | AUTOMATH & de Bruijn indices | §22 IR variable representation, §57 TCB |
| 004 | Robin Milner | [`004-robin-milner.md`](004-robin-milner.md) | C1 | LCF discipline & ML | §37 tactics, §57 TCB, §18.1 type inference |
| 005 | Per Martin-Löf | [`005-per-martin-lof.md`](005-per-martin-lof.md) | C1 | dependent type theory | §24 types, §25 model, §57 TCB |
| 006 | Eugenio Moggi | [`006-eugenio-moggi.md`](006-eugenio-moggi.md) | C1 | computational λ-calculus / monads | §25 effect representation, §26 services |
| 007 | Gordon Plotkin | [`007-gordon-plotkin.md`](007-gordon-plotkin.md) | C1 | operational semantics (PCF, CBPV) | §29 correspondence, §31 concurrency |
| 008 | John C. Reynolds | [`008-john-c-reynolds.md`](008-john-c-reynolds.md) | C1 | interference & separation logic origins | §18.1 exclusions, §31 concurrency, §10.6 state |
| 009 | Philip Wadler | [`009-philip-wadler.md`](009-philip-wadler.md) | C1 | monads as sequencing & free theorems | §22 core IR, §23 example IR |
| 010 | Matija Pretnar | [`010-matija-pretnar.md`](010-matija-pretnar.md) | C2 | co-inventor of algebraic effects & handlers | §25 effect representation, §27 contracts |
| 011 | Sam Lindley | [`011-sam-lindley.md`](011-sam-lindley.md) | C2 | handlers in practice (Frank, Links) | §26 services, §25 model |
| 012 | Ohad Kammar | [`012-ohad-kammar.md`](012-ohad-kammar.md) | C2 | semantics of scoped effects | §15 resource lifecycle, §26 services |
| 013 | Danel Ahman | [`013-danel-ahman.md`](013-danel-ahman.md) | C2 | coeffects & graded modalities | §24 types, §26 services |
| 014 | Daniel Hillerström | [`014-daniel-hillerstrom.md`](014-daniel-hillerstrom.md) | C2 | row-polymorphic effect handlers | §24 types, §26 services |
| 015 | Daan Leijen | [`015-daan-leijen.md`](015-daan-leijen.md) | C2 | production algebraic-effects language (Koka) | §25 model, §31 concurrency |
| 016 | Oleg Kiselyov | [`016-oleg-kiselyov.md`](016-oleg-kiselyov.md) | C2 | extensible effects & finally tagless | §26 services, §27 contracts |
| 017 | Gérard Huet | [`017-gerard-huet.md`](017-gerard-huet.md) | C3 | Coq co-founder; kernel architecture | §57 TCB, §24 types |
| 018 | Thierry Coquand | [`018-thierry-coquand.md`](018-thierry-coquand.md) | C3 | Calculus of Constructions | §24 types, §57 TCB |
| 019 | Christine Paulin-Mohring | [`019-christine-paulin-mohring.md`](019-christine-paulin-mohring.md) | C3 | Coq kernel & inductive definitions | §25 inductives, §57 TCB |
| 020 | Hugo Herbelin | [`020-hugo-herbelin.md`](020-hugo-herbelin.md) | C3 | interactive proof engineering | §37 tactics, §38 source mapping |
| 021 | Benjamin Werner | [`021-benjamin-werner.md`](021-benjamin-werner.md) | C3 | kernel soundness at scale | §36 LB-001, §57 TCB |
| 022 | Michael J. C. Gordon | [`022-michael-j-c-gordon.md`](022-michael-j-c-gordon.md) | C3 | HOL lineage & industrial verification | §57 TCB, §29 correspondence |
| 023 | Larry Paulson | [`023-larry-paulson.md`](023-larry-paulson.md) | C3 | inductive relations & Isabelle | §14 state transitions (Use Case D), §33.3 invariants |
| 024 | Tobias Nipkow | [`024-tobias-nipkow.md`](024-tobias-nipkow.md) | C3 | Isabelle/HOL program verification | §29 correspondence, §33.3 invariants |
| 025 | Makarius Wenzel | [`025-makarius-wenzel.md`](025-makarius-wenzel.md) | C3 | Isabelle/PIDE (IDE-kernel integration) | §39 diagnostics, §37 tactics |
| 026 | John Harrison | [`026-john-harrison.md`](026-john-harrison.md) | C3 | HOL Light; verified floating point at Intel | §59 formal coverage, §55 boundaries |
| 027 | Leonardo de Moura | [`027-leonardo-de-moura.md`](027-leonardo-de-moura.md) | C4 | Lean 4 creator; Z3 co-creator | §37 tactics, §36 LB-001 |
| 028 | Sebastian Ullrich | [`028-sebastian-ullrich.md`](028-sebastian-ullrich.md) | C4 | Lean 4 compiler, module system, LSP | §36 LB-002/007, §52 reproducibility |
| 029 | Gabriel Ebner | [`029-gabriel-ebner.md`](029-gabriel-ebner.md) | C4 | simp engine performance | §37 tactics |
| 030 | Wojciech Nawrocki | [`030-wojciech-nawrocki.md`](030-wojciech-nawrocki.md) | C4 | tactic framework & widgets | §37 tactics, §39 diagnostics |
| 031 | Mario Carneiro | [`031-mario-carneiro.md`](031-mario-carneiro.md) | C4 | metaprogramming & kernel-level soundness | §57 TCB, §37 tactics |
| 032 | Kyle Miller | [`032-kyle-miller.md`](032-kyle-miller.md) | C4 | Lean core/mathlib infrastructure | §36 LB-003, §52 reproducibility |
| 033 | Anne Baanen | [`033-anne-baanen.md`](033-anne-baanen.md) | C4 | Lean FRO; mathlib maintenance engineering | §36 LB-006, §52 reproducibility |
| 034 | Jannis Limperg | [`034-jannis-limperg.md`](034-jannis-limperg.md) | C4 | Aesop: automatic proof search | §37 tactics, §34 proof obligations |
| 035 | Rob Lewis | [`035-rob-lewis.md`](035-rob-lewis.md) | C4 | SMT interop & polyrith | §27 contracts, §37 tactics |
| 036 | Xavier Leroy | [`036-xavier-leroy.md`](036-xavier-leroy.md) | C5 | CompCert creator | §29 correspondence, §46 differential validation |
| 037 | Andrew W. Appel | [`037-andrew-w-appel.md`](037-andrew-w-appel.md) | C5 | foundational proof-carrying code; VST | §57 TCB, §29 Level 3 |
| 038 | Karl Crary | [`038-karl-crary.md`](038-karl-crary.md) | C5 | foundational certified code; TCB analysis | §57 TCB, §29 correspondence |
| 039 | Frank Pfenning | [`039-frank-pfenning.md`](039-frank-pfenning.md) | C5 | logical frameworks; Twelf | §29 Level 2, §22 IR design |
| 040 | Gerwin Klein | [`040-gerwin-klein.md`](040-gerwin-klein.md) | C5 | seL4 refinement (spec↔model↔impl) | §29 correspondence strategy |
| 041 | Derek Dreyer | [`041-derek-dreyer.md`](041-derek-dreyer.md) | C5 | RustBelt & Iris | §29 correspondence, §27 contracts |
| 042 | Ralf Jung | [`042-ralf-jung.md`](042-ralf-jung.md) | C5 | RustBelt, Miri interpreter | §46 differential validation, §29 Level 1 |
| 043 | Robbert Krebbers | [`043-robbert-krebbers.md`](043-robbert-krebbers.md) | C5 | Iris program logic | §32 specs, §34 obligations |
| 044 | Arthur Charguéraud | [`044-arthur-chargueraud.md`](044-arthur-chargueraud.md) | C5 | JSCert: Coq semantics of JavaScript | §28 trust boundary, §29 Level 2 |
| 045 | Alan Schmitt | [`045-alan-schmitt.md`](045-alan-schmitt.md) | C5 | JSCert; industrial JS semantics | §29 Level 2, §47 golden tests |
| 046 | Son Ho | [`046-son-ho.md`](046-son-ho.md) | C6 | Aeneas/Charon creator — direct blueprint | §6.3 precedent, §21-22 Effect IR, §25 model |
| 047 | Jonathan Laurent | [`047-jonathan-laurent.md`](047-jonathan-laurent.md) | C6 | Aeneas/Charon co-developer | §22 IR, §37 tactics |
| 048 | Andrea Lattuada | [`048-andrea-lattuada.md`](048-andrea-lattuada.md) | C6 | Verus co-creator | §32 specs, §34 proof obligations |
| 049 | Chris Hawblitzel | [`049-chris-hawblitzel.md`](049-chris-hawblitzel.md) | C6 | Verus; IronFleet invariant-driven proofs | §11.1 idempotency, §33.5 conservation |
| 050 | James R. Wilcox | [`050-james-r-wilcox.md`](050-james-r-wilcox.md) | C6 | Verus; Rust type formalization | §24 types, §25 model |
| 051 | Vytautas Astrauskas | [`051-vytautas-astrauskas.md`](051-vytautas-astrauskas.md) | C6 | Prusti lead developer | §32 specs, §40 CLI |
| 052 | Peter Müller | [`052-peter-muller.md`](052-peter-muller.md) | C6 | ownership types & modular verification | §27 contracts, §55 boundaries |
| 053 | Xavier Denis | [`053-xavier-denis.md`](053-xavier-denis.md) | C6 | Creusot creator | §32 specs, §33 categories |
| 054 | C. A. R. Hoare | [`054-c-a-r-hoare.md`](054-c-a-r-hoare.md) | C7 | axiomatic semantics; CSP; monitors | §32 specs, §33.6 authorization, §31 concurrency |
| 055 | Robert W. Floyd | [`055-robert-w-floyd.md`](055-robert-w-floyd.md) | C7 | inductive assertions | §33.3 invariants, §34 proof obligations |
| 056 | Edsger W. Dijkstra | [`056-edsger-w-dijkstra.md`](056-edsger-w-dijkstra.md) | C7 | weakest preconditions; guarded commands | §22 IR, §34 obligations |
| 057 | David Gries | [`057-david-gries.md`](057-david-gries.md) | C7 | spec engineering pedagogy | §32 specs, §14 pre/post conditions |
| 058 | Leslie Lamport | [`058-leslie-lamport.md`](058-leslie-lamport.md) | C7 | TLA+; invariants & temporal specs | §32 specs, §33.3 state invariants |
| 059 | K. Rustan M. Leino | [`059-k-rustan-m-leino.md`](059-k-rustan-m-leino.md) | C7 | Dafny creator | §32 spec API, §34 obligations, §40 CLI |
| 060 | Jean-Raymond Abrial | [`060-jean-raymond-abrial.md`](060-jean-raymond-abrial.md) | C7 | B-Method / Event-B: refinement + state machines | §14 state transitions, §33.3 invariants |
| 061 | Cliff B. Jones | [`061-cliff-b-jones.md`](061-cliff-b-jones.md) | C7 | VDM: pre/post + operation decomposition | §32 specs, §33.1/33.2 pre/post |
| 062 | Aleksandar Nanevski | [`062-aleksandar-nanevski.md`](062-aleksandar-nanevski.md) | C7 | Hoare Type Theory | §25 model, §27 contracts |
| 063 | Stephen Brookes | [`063-stephen-brookes.md`](063-stephen-brookes.md) | C8 | concurrent separation logic (model) | §31 concurrency |
| 064 | Ilya Sergey | [`064-ilya-sergey.md`](064-ilya-sergey.md) | C8 | mechanized concurrent program logics | §31 concurrency, §29 Level 2 |
| 065 | Jeehoon Kang | [`065-jeehoon-kang.md`](065-jeehoon-kang.md) | C8 | concurrent verification & memory models | §31 concurrency |
| 066 | Aaron Turon | [`066-aaron-turon.md`](066-aaron-turon.md) | C8 | async/await semantics; structured concurrency | §31 concurrency, §25 model |
| 067 | Mark Batty | [`067-mark-batty.md`](067-mark-batty.md) | C8 | C11 memory models | §31 concurrency, §29 correspondence |
| 068 | Greg Nelson | [`068-greg-nelson.md`](068-greg-nelson.md) | C9 | Nelson–Oppen combination; congruence closure | §37 tactics |
| 069 | Clark Barrett | [`069-clark-barrett.md`](069-clark-barrett.md) | C9 | SMT-LIB; CVC lineage | §37 tactics, §46 differential validation |
| 070 | Sumit Gulwani | [`070-sumit-gulwani.md`](070-sumit-gulwani.md) | C9 | invariant inference & synthesis | §8 secondary goals, §34 obligations |
| 071 | Grigore Roșu | [`071-grigore-rosu.md`](071-grigore-rosu.md) | C9 | K framework: semantics → tools | §29 Level 2, §46 differential validation |
| 072 | Daejun Park | [`072-daejun-park.md`](072-daejun-park.md) | C9 | K-JavaScript executable semantics | §46 differential testing, §47 golden tests |
| 073 | Byron Cook | [`073-byron-cook.md`](073-byron-cook.md) | C9 | temporal properties & verification at scale | §34 obligations, §41 CI |
| 074 | Anders Hejlsberg | [`074-anders-hejlsberg.md`](074-anders-hejlsberg.md) | C10 | TypeScript creator; TS native port | §6.2 TS compiler evidence, §18.1 MVP subset |
| 075 | Ryan Cavanaugh | [`075-ryan-cavanaugh.md`](075-ryan-cavanaugh.md) | C10 | TS Compiler API architecture | §20.1 extractor, §6.2 |
| 076 | Daniel Rosenwasser | [`076-daniel-rosenwasser.md`](076-daniel-rosenwasser.md) | C10 | TS type-system documentation | §18.1 subset, §39 diagnostics |
| 077 | Andrew Branch | [`077-andrew-branch.md`](077-andrew-branch.md) | C10 | TS compiler internals; module resolution | §20.1 extractor, §18.1 |
| 078 | Ron Buckton | [`078-ron-buckton.md`](078-ron-buckton.md) | C10 | TS language features; ECMAScript proposals | §18.1 subset evolution |
| 079 | Nathan Shively-Sanders | [`079-nathan-shively-sanders.md`](079-nathan-shively-sanders.md) | C10 | TS checker engineering | §20.1 extractor, §6.2 |
| 080 | Michael Arnaldi | [`080-michael-arnaldi.md`](080-michael-arnaldi.md) | C10 | Effect creator | §5 why Effect is viable, §25 model, §26 services |
| 081 | Tim Smart | [`081-tim-smart.md`](081-tim-smart.md) | C10 | Effect core; runtime & fibers | §25 model, §31 concurrency |
| 082 | Max Brown | [`082-max-brown.md`](082-max-brown.md) | C10 | Effect core; Schema | §16 Use Case F, §24 types |
| 083 | Giulio Canti | [`083-giulio-canti.md`](083-giulio-canti.md) | C10 | fp-ts / io-ts creator (Effect lineage) | §24 types, §16 Use Case F |
| 084 | Koen Claessen | [`084-koen-claessen.md`](084-koen-claessen.md) | C11 | QuickCheck co-creator | §49 PBT, §46 differential testing |
| 085 | John Hughes | [`085-john-hughes.md`](085-john-hughes.md) | C11 | QuickCheck methodology; property taxonomies | §46 differential validation, §49 PBT |
| 086 | Julien Verlaguet | [`086-julien-verlaguet.md`](086-julien-verlaguet.md) | C11 | Infer engineering lead | §34 obligations, §47 golden tests |
| 087 | Peter W. O'Hearn | [`087-peter-w-o-hearn.md`](087-peter-w-o-hearn.md) | C11 | separation logic; Infer at scale | §34 obligations, §49 PBT |
| 088 | Hongseok Yang | [`088-hongseok-yang.md`](088-hongseok-yang.md) | C11 | separation logic theory | §34 soundness, §29 correspondence |
| 089 | Michael E. Fagan | [`089-michael-e-fagan.md`](089-michael-e-fagan.md) | C11 | structured inspections (Fagan) | §17 P6 testing remains mandatory, §46 |
| 090 | John Rushby | [`090-john-rushby.md`](090-john-rushby.md) | C12 | formal methods in certification | §58 report, §57 TCB |
| 091 | Constance Heitmeyer | [`091-constance-heitmeyer.md`](091-constance-heitmeyer.md) | C12 | SCR requirements modeling | §32 specs, §42 policies |
| 092 | Ricky W. Butler | [`092-ricky-w-butler.md`](092-ricky-w-butler.md) | C12 | NASA formal methods; verified libraries | §58 report, §59 coverage |
| 093 | Darren Cofer | [`093-darren-cofer.md`](093-darren-cofer.md) | C12 | DO-178C formal-methods practice | §42 policies, §56 SEC-005 |
| 094 | Peter G. Neumann | [`094-peter-g-neumann.md`](094-peter-g-neumann.md) | C12 | RISKS; dependability engineering | §55 boundaries, §57 TCB |
| 095 | W. Edwards Deming | [`095-w-edwards-deming.md`](095-w-edwards-deming.md) | C12 | statistical quality control | §60 KPIs, §42 policies |
| 096 | Victor R. Basili | [`096-victor-r-basili.md`](096-victor-r-basili.md) | C12 | GQM: Goal–Question–Metric | §60 KPI framework |
| 097 | Barry W. Boehm | [`097-barry-w-boehm.md`](097-barry-w-boehm.md) | C12 | software economics (COCOMO) | §60.5 cost per verified invariant, §7 G5 |
| 098 | David L. Parnas | [`098-david-l-parnas.md`](098-david-l-parnas.md) | C13 | information hiding; documented assumptions | §35 proof organization, §32 specs, §57 TCB |
| 099 | Matthew Flatt | [`099-matthew-flatt.md`](099-matthew-flatt.md) | C13 | Racket; language-tower & diagnostics engineering | §39 diagnostics, §40 CLI |
| 100 | Watts S. Humphrey | [`100-watts-s-humphrey.md`](100-watts-s-humphrey.md) | C13 | measurement-driven engineering (PSP/TSP) | §60.4 proof-maintenance cost, §7 G5 |

## Hiring order for the feasibility phase (PRD §7 G6, §18 scope)

If only 8 of the 100: a Son Ho-type (IR + Lean backend), a Lean-core engineer (Ullrich/Carneiro type),
a Limperg-type tactics/automation lead, a Charguéraud/Jung-type semantics + differential-oracle engineer,
a Leino-school spec-language designer, a TS Compiler API specialist, a Lindley/Pretnar-type effects semanticist,
and a Basili/Parnas-style process lead owning the GxP evidence chain.
