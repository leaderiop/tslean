# 016 — Oleg Kiselyov

**Cluster:** C2 — Algebraic effects & handlers
**Roster role:** extensible effects & finally tagless
**PRD anchors:** §26 services, §27 contracts

## Why this engineer
Kiselyov's freer-monad/extensible-effects line is the implementation theory behind modeling Effect as data — services resolved through a context, handlers as interpreters. It justifies the IR decision to model `yield* service` as GetService rather than arbitrary calls.

## References for Effect Lean
**Key works**
- **Extensible Effects: An Alternative to Monad Transformers** — Haskell Symposium 2013, 2013. Freer-monad extensible effects: open unions of effects interpreted by handlers — a computationally concrete model matching Effect-TS's tag-based service lookup, easy to embed in Lean 4.
- **Freer Monads, More Extensible Effects** — Haskell Symposium 2015, 2015. Simpler freer encoding (no typeable machinery) — the cleanest formulation to translate into an inductive Lean datatype for the IR's effect channel.
- **Finally Tagless, Partially Evaluated** — APE 2009; book 'With Two Wittgensteins'... actually APLAS 2009 / JFP book 'Finally Tagless, Partially Evaluated' (Tagless Final, Cambridge University Press 2023), 2009. Tagless-final style: embedding DSLs/interpreters in typed languages without injection — a Lean-friendly technique for representing Effect-TS programs without an AST interpreter pass.
- **Reflection on Extensible Effects vs. Handlers / Typed extensible effects papers series (e.g. 'Typed to Tagless' ICFP 2019 invited?)** — Various (Kiselyov & Ishii & Sivaramakrishnan lines, OCaml effects design notes), 2015. Design essays comparing freer monads vs algebraic handlers — helps an engineer choose the right runtime representation for the IR and its proofs.

## Study first
1. Extensible Effects (Haskell 2013)
2. Freer Monads, More Extensible Effects (Haskell 2015)
3. Finally Tagless, Partially Evaluated (book, 2023)
