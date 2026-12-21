# QA — Effect Lean expliqué de zéro

> **Pour qui ?** Quelqu'un qui ne sait pas ce qu'est Lean, ni ce qu'est une preuve formelle.
> **Méthode :** on répond aux 7 questions dans l'ordre. Chaque réponse part d'un exemple concret (un service de paiements), jamais de jargon.

---

## 0. Avant tout : c'est quoi, Lean ?

**Lean est une calculatrice à démonstrations mathématiques.**

Vous connaissez une calculatrice : vous tapez `12 × 34`, elle répond `408`, et elle ne se trompe *jamais* sur une multiplication. Lean fait la même chose, mais avec des raisonnements :

1. Vous lui écrivez un énoncé : *« le total du registre ne change jamais après un transfert »*.
2. Vous lui écrivez la démonstration, pas à pas.
3. Lean vérifie **chaque pas**, avec une patience et une précision inhumaines.

- Si un pas est faux → Lean rejette. Pas de « ça marche à peu près ».
- Si Lean accepte → la propriété est vraie **pour toujours, dans tous les cas**, aussi sûre que `12 × 34 = 408`.

On appelle ça une **preuve formelle** : une démonstration vérifiée par une machine, pas par un humain fatigable.

```mermaid
flowchart LR
    A["Vous écrivez<br/>l'énoncé à garantir"] --> B["Vous (ou un outil)<br/>écrivez la démonstration"]
    B --> C{"Lean vérifie<br/>chaque pas"}
    C -- "un pas douteux" --> D["❌ Rejeté.<br/>Vous corrigez."]
    C -- "tout est exact" --> E["✅ Garantie mathématique,<br/>pour TOUS les cas."]
```

Un logiciel qui *utilise* Lean s'appelle un **assistant de preuve**. Il existe d'autres assistants (Coq, Isabelle), mais le principe est le même : le mathématicien propose, la machine dispose.

---

## La chaîne des 7 questions

Chaque question prépare la suivante. On ne parle d'Effect Lean qu'à la toute fin.

```mermaid
flowchart TD
    Q1["1. Quel problème réel<br/>coûte cher au client ?"] --> Q2["2. Pourquoi tests / types / DB<br/>ne suffisent-ils pas ?"]
    Q2 --> Q3["3. Quelle propriété peut<br/>vraiment être prouvée ?"]
    Q3 --> Q4["4. Quelle partie dépend<br/>du monde extérieur ?"]
    Q4 --> Q5["5. Combien coûte<br/>la formalisation ?"]
    Q5 --> Q6["6. Quelle valeur apporte<br/>la preuve ?"]
    Q6 --> Q7["7. Alors seulement :<br/>Effect Lean"]
```

---

## 1. Quel problème réel coûte cher au client ?

### L'exemple qui coûte

Imaginez un service de paiements en ligne. Un client clique « Payer 100 € ». À cause d'un réseau capricieux, sa demande est envoyée **deux fois**. Si le service est mal protégé :

- le client est débité **200 €**,
- le support reçoit un appel furieux,
- le remboursement, les frais de litige, la perte de confiance suivent.

Ce bug n'a **rien à voir** avec un plantage. Le programme « marche ». Tous les contrôles locaux passent. L'argent, lui, est parti deux fois. C'est ça, une **violation d'invariant métier** : une règle que le métier impose (*« un paiement ne peut jamais être encaissé deux fois »*) que la machine a enfreinte.

### Pourquoi c'est cher

| Type d'incident | Coût typique |
|---|---|
| Bug d'affichage | réputation, gênant |
| Crash temporaire | indisponibilité, pénible |
| **Violation d'invariant (argent, permission)** | **remboursements, litiges, audit du régulateur, confiance perdue** |

Ce sont les incidents les plus chers et les plus difficiles à voir venir, parce qu'ils se produisent précisément sur des chemins où *tout le reste fonctionnait*.

```mermaid
flowchart LR
    A["Réseau capricieux"] --> B["Requête envoyée 2 fois"]
    B --> C{"Le service protège-t-il<br/>l'invariant ?"}
    C -- "non" --> D["💸 Double débit<br/>+ litige + régulateur"]
    C -- "oui (prouvé)" --> E["Deuxième requête<br/>reconnue et neutralisée"]
```

> **Ce que disent les spécialistes.** Boehm (ingénierie logicielle, cost models) : le coût d'un incident = sa probabilité × son impact. On doit donc concentrer l'effort de vérification sur le petit nombre de propriétés dont l'échec est le plus cher — pas sur tout le code. Neumann, qui a documenté 40 ans de pannes informatiques (RISKS), montre que les systèmes échouent le plus souvent *malgré* de bonnes pratiques : le problème visé est réel et permanent.

---

## 2. Pourquoi les tests, les types et les contraintes DB ne suffisent-ils pas ?

Chaque outil existant est utile. Aucun ne peut dire **« pour TOUS les cas »**. Regardons-les un par un avec notre exemple.

### Les types : vérifient la *forme*, pas le *métier*

Un type dit : *« cette variable est bien un montant, ce nombre est bien un identifiant »*. C'est un contrôle de **forme**. Il ne peut pas dire : *« après cette opération, aucun compte n'est négatif »*. C'est une règle **métier**, hors de portée des types.

### Les tests : un échantillon, jamais la totalité

```text
Test 1 : payer 100 € une fois       → ✅ débité 100 €
Test 2 : payer 100 € deux fois      → ✅ débité 100 € seulement
Test 3 : payer pendant une coupure  → ✅ pas de double débit
... 1000 tests ...
```

Mille tests verts ne prouvent pas que le cas n°1001 est bon. Un test **goûte une cuillère de soupe** ; il ne garantit pas toute la marmite. Dijkstra (pionnier de l'informatique fondamentale) l'a formulé une fois pour toutes :

> « Tester montre la *présence* de bugs, jamais leur *absence*. »

### Les contraintes en base de données : un périmètre trop petit

Une contrainte DB vérifie **une ligne, une transaction**. Mais notre invariant vit dans une danse à trois :

```mermaid
flowchart LR
    S["Service<br/>(votre code)"] <--> G["Passerelle de paiement<br/>(sur Internet)"]
    S <--> D["Base de données"]
    D -.->|"résultat vu après coup"| S
    G -.->|"réponse perdue, retry"| S
```

Le double débit naît **entre** ces boîtes : réponse perdue, nouvelle tentative, chrono qui déborde. Aucune contrainte DB ne couvre cette chorégraphie complète.

### Le tableau de la lacune

| Outil | Ce qu'il garantit | Ce qui lui échappe |
|---|---|---|
| Types / `Effect<A, E, R>` | la forme des valeurs, les canaux d'erreurs | conservation de l'argent, idempotence |
| Tests (y compris aléatoires) | des **échantillons** conformes | **tous** les cas possibles |
| Contraintes DB | invariant local à une transaction | la danse service + passerelle + retries |

Il manque un outil qui dise : *« pour **toute** exécution possible, y compris celles à quoi personne n'a pensé, la règle tient. »* C'est exactement ce qu'une preuve formelle apporte.

---

## 3. Quelle propriété peut réellement être prouvée ?

Pas n'importe quoi. Les propriétés prouvables ont une forme précise : **« dans tous les états atteignables, une règle tient »**. Voici les familles qui marchent (exemples tirés du PRD, §33) :

```text
Précondition      le montant est > 0 avant toute opération
Postcondition     si succès → le reçu porte bien l'identifiant du paiement
Invariant d'état  dans tout état atteignable : balance ≥ 0
Idempotence       même demande + même clé → même résultat observable
Conservation      un transfert réussi → le total du registre est inchangé
Autorisation      toute opération sensible réussie → la permission existait
```

Ces formes ont été inventées et éprouvées depuis les années 1960 : Hoare (les triplets « si la condition P est vraie avant, la condition Q est vraie après »), Floyd (les invariants de boucle), puis industrialisées par des projets comme **IronFleet** (Microsoft) qui a prouvé des invariants de systèmes distribués réels, et **Dafny** (Microsoft Research) qui a rendu l'écriture de ces propriétés praticable par des ingénieurs ordinaires.

### Ce qu'on NE peut PAS prouver de cette façon (honnêteté obligatoire)

- ❌ « le réseau ne tombera jamais en panne » — c'est le monde physique ;
- ❌ « le service répond en moins de 50 ms » — la performance, pas la logique ;
- ❌ « la passerelle de paiement se comporte bien » — c'est une boîte noire externe (voir question 4).

---

## 4. Quelle partie dépend du monde extérieur ?

**Tout ce qui franchit une frontière.** Votre preuve porte sur *votre* code. Mais le code parle à la passerelle de paiement, à la base de données, à l'horloge. On ne peut pas prouver le comportement d'un serveur situé chez Visa.

### La solution : les contrats

On fait ce qu'on fait dans la vie : on **écrit le contrat**. Pour la passerelle :

```text
CONTRAT passerelle :
  « une demande de débit acceptée est comptée exactement une fois »
  « deux demandes avec la même clé d'idempotence → même résultat »
```

La preuve de votre code **s'appuie** sur ce contrat. Et il y a une règle d'or, écrite noir sur blanc dans le PRD (§27) :

> **« La preuve n'est jamais plus forte que le contrat externe. »**

Si la passerelle viole son contrat, votre preuve ne sauve plus rien — c'est pourquoi chaque rapport de vérification doit **lister les contrats dont il dépend**.

### La chaîne de confiance, en clair

```mermaid
flowchart TD
    subgraph VERIFIE["✅ Vérifié par le kernel Lean (machine)"]
        P["La preuve : la propriété tient<br/>SUR LE MODÈLE du programme"]
    end
    subgraph CONTRAT["🤝 Contrats (monde extérieur)"]
        G["Passerelle de paiement"]
        DB["Base de données"]
    end
    P -- "dépend de" --> CONTRAT
    subgraph PONT["🔗 Le pont entre modèle et réalité"]
        T["Tests différentiels :<br/>on compare le modèle au vrai runtime,<br/>sur des milliers de cas"]
    end
    VERIFIE --- PONT --- CONTRAT
```

Le point clé, toujours : la preuve dit *« la propriété tient sur le **modèle** du programme »*. Le lien entre le modèle et le programme réel est assuré par (1) des contrats explicites et (2) une batterie de tests différentiels qui vérifient que le modèle se comporte comme le vrai runtime. Ce pont est une **exigence produit à part entière** (PRD §28-29), pas un détail caché.

> **Ce que disent les spécialistes.** Appel (Princeton, *foundational proof-carrying code*) : on ne fait confiance qu'à deux choses — le noyau vérificateur de Lean, et la sémantique qu'on a *énoncée* ; l'outil de traduction, lui, n'a pas besoin d'être cru sur parole. Parnas : chaque hypothèse doit être écrite, pour que la preuve survive aux changements d'implémentation.

---

## 5. Combien coûte la formalisation ?

Soyons francs avec des chiffres publiés :

| Projet | Ce qui a été prouvé | Coût annoncé |
|---|---|---|
| **seL4** (noyau de système d'exploitation) | le noyau ENTIER, de bout en bout | ≈ **20 personnes × 20 ans** — le plafond extrême |
| **IronFleet** (Microsoft) | les invariants de systèmes distribués réels | ≈ **3 personnes-années** — le range praticable |
| **Coin critique** (ex. division flottante chez Intel, Harrison) | **une seule** propriété vitale | quelques mois-personnes |

La leçon de ces trois points : **le coût dépend du périmètre, et le périmètre est un choix.** Prouver *tout* est hors de prix. Prouver *le coin critique* est abordable. C'est exactement la stratégie d'Intel : prouver l'algorithme de division (là où un bug coûte des millions), et laisser le reste aux tests classiques.

### Les trois coûts d'Effect Lean (PRD §60)

1. **Coût par invariant vérifié** : combien d'heures d'ingénieur pour prouver une règle ? La métrique économique centrale du produit.
2. **Coût de maintenance des preuves** : à chaque modification du code, la preuve doit être re-vérifiée. C'est le coût récurrent, souvent le plus lourd.
3. **Friction de livraison** : la vérification ne doit pas ralentir l'équipe (délais, CI). Mesurée avant/après.

```mermaid
flowchart LR
    A["Coût total de la preuve"] --> B["Coût initial<br/>(écrire spec + preuve)"]
    A --> C["Coût récurrent<br/>(maintenance à chaque refacto)"]
    A --> D["Friction équipe<br/>(CI, délais)"]
    B -.->|"minimisé par"| E["Périmètre limité :<br/>les invariants chers (Q1)"]
    C -.->|"minimisé par"| F["Automatisation + CI"]
    D -.->|"mesuré par"| G["KPIs §60.6"]
```

---

## 6. Quelle valeur apporte la preuve ?

Reformulons : *pourquoi payer ce prix ?* Quatre apports concrets.

### 1. L'élimination d'une classe entière d'incidents

Le test dit « ce cas marche ». La preuve dit « **aucun** cas ne peut casser la règle ». Vous ne cherchez plus des aiguilles dans une botte de foin : vous avez prouvé qu'il n'y a **pas d'aiguille**.

### 2. Une garantie vérifiée par une machine, pas par un fournisseur

Distinction capitale (PRD §57) :

```text
« Effect Lean vous dit : vérifié »   = la parole d'un outil (un humain a pu se tromper)
« Le kernel Lean a vérifié le théorème » = la machine a vérifié chaque pas
```

La seconde ne dépend pas de la bonne foi de qui que ce soit. C'est la différence entre « faites-moi confiance » et « voici le calcul, refaites-le ».

### 3. Un bouclier contre les régressions

La preuve vit dans votre CI. À chaque commit, Lean re-vérifie. Si un développeur modifie le code et casse l'invariant *sans le savoir*, la CI devient rouge **avant** la production. L'invariant devient **indestructible** par accident.

```mermaid
flowchart LR
    A["Commit du dev"] --> B["CI relance<br/>Lean"]
    B --> C{"Preuve<br/>toujours valide ?"}
    C -- "oui" --> D["✅ Merge"]
    C -- "non" --> E["🛑 Bloqué AVANT prod.<br/>L'invariant a protégé le client."]
```

### 4. Un dossier d'audit

Le rapport de vérification (PRD §58) ressemble à :

```text
Invariant :   Idempotence du paiement
Statut :      PROUVÉ
Source :      src/payment.ts:31-67
Preuve :      Proof/PaymentIdempotency.lean
Hypothèses :  Contrat passerelle v2, Contrat DB v1
```

Pour un client régulé (finance, santé, avionique — cf. DO-333 en aéronautique), ce dossier vaut de l'or : c'est de l'évidence traçable, pas une déclaration sur l'honneur.

### La formule honnête

```text
Valeur ≈ P(violation) × coût(violation)   ← les incidents évités (Q1)
       + valeur d'audit                    ← les régulateurs rassurés
       + vélocité                          ← refactos sans peur
```

Positive **uniquement** sur les quelques invariants à fort enjeu. Sur le reste du code, les tests restent le bon outil.

---

## 7. Alors seulement : Effect Lean

Maintenant, tout s'assemble. **Effect Lean n'est pas « prouver que les programmes TypeScript sont corrects ».** C'est une machine ciblée qui délivre exactement la valeur de la question 6, au coût de la question 5, sur les propriétés de la question 3.

### Ce qu'est Effect Lean, en une phrase

> Un outil qui **lit votre code TypeScript/Effect**, en extrait un **modèle mathématique**, le traduit en **Lean**, et permet de **prouver** que vos règles métier critiques tiennent dans **tous les cas** — sans réécrire votre application.

### Le pipeline, étape par étape

```mermaid
flowchart TD
    A["📝 Votre application<br/>TypeScript + Effect<br/>(elle reste exactement où elle est)"] --> B["🤖 Extracteur<br/>(robot traducteur)"]
    B --> C["📋 Effect IR<br/>(une représentation intermédiaire : le programme<br/>réécrit dans une forme simple et régulière)"]
    C --> D["🧮 Traduction vers Lean<br/>(le modèle devient du Lean)"]
    D --> E["📐 Vos règles métier<br/>écrites comme des théorèmes"]
    E --> F{"✅ Le kernel Lean<br/>vérifie chaque preuve"}
    F --> G["📄 Rapport de vérification<br/>(statut, hypothèses, contrats, source)"]
```

Pourquoi c'est réaliste :

- **Effect** (la bibliothèque que vous utilisez déjà) structure le code en services, erreurs typées, dépendances explicites — cette structure rend le modèle extractible. On ne part pas du JavaScript arbitraire, on part d'un code déjà discipliné.
- **Le chemin a déjà été frayé** : le projet Aeneas (Inria) fait exactement cette traduction pour Rust (code Rust → IR → Lean). Effect Lean transpose ce blueprint à TypeScript/Effect.
- **Le noyau de confiance est minuscule** : la garantie finale ne repose que sur le kernel de Lean (quelques milliers de lignes auditables), pas sur l'extracteur, pas sur un humain.

### Ce qu'Effect Lean n'est PAS

| ❌ Non-goal | Pourquoi |
|---|---|
| Prouver que *tout* votre code est correct | hors de prix (Q5), sans valeur ajoutée (Q1) |
| Remplacer les tests | les tests valident le pont modèle↔réalité (Q4) ; les deux sont complémentaires |
| Remplacer les types | les types éliminent des classes d'erreurs *avant* même la preuve |
| Garantir le comportement des services externes | impossible ; on les encadre par des contrats (Q4) |

### La promesse finale, en une image

```text
  AVANT                            APRÈS (avec Effect Lean)
  ─────                            ────────────────────────
  « On a testé 1000 cas            « Pour TOUTE exécution possible,
  de double-paiement :             un identifiant de paiement ne
  aucun double débit détecté. »    peut JAMAIS produire deux
                                   débits réussis. Preuve vérifiée
  (un échantillon)                 par le kernel Lean. »

                                   (une garantie, re-vérifiée à chaque commit)
```

---

## Petit glossaire

| Terme | Traduction en français courant |
|---|---|
| **Preuve formelle** | démonstration mathématique vérifiée pas à pas par une machine |
| **Lean** | la « calculatrice à démonstrations » qui vérifie ces preuves |
| **Kernel (de Lean)** | le petit cœur de Lean qui fait la vérification finale ; c'est lui qu'on croit |
| **Assistant de preuve** | logiciel (Lean, Coq, Isabelle…) dans lequel on écrit et vérifie des preuves |
| **Invariant** | une règle qui doit être vraie dans tous les états (ex. : balance ≥ 0) |
| **Idempotence** | refaire la même opération deux fois = même effet qu'une fois |
| **Extraction** | la traduction automatique du code source vers le modèle mathématique |
| **IR (Intermediate Representation)** | forme intermédiaire simplifiée du programme, entre la source et Lean |
| **Contrat externe** | comportement promis par un service extérieur (passerelle, DB) sur lequel la preuve s'appuie |
| **TCB (Trusted Computing Base)** | la (petite) liste de ce en quoi on doit croire pour que la garantie tienne |
| **CI** | l'intégration continue : les vérifications automatiques lancées à chaque commit |
| **PBT (Property-Based Testing)** | tests qui génèrent des milliers de cas aléatoires pour vérifier une propriété |

---

## Sources

- **PRD Effect Lean** (ce dépôt) : §4.1 (le problème), §27-29 (contrats et frontière de confiance), §33 (catégories de propriétés), §57-58 (TCB et rapport), §60-61 (KPIs et valeur).
- **Roster `.agents/`** : Boehm (097, économie des coûts), Neumann (094, taxonomie des pannes), Hoare (054) / Floyd (055) / Dijkstra (056, fondements des preuves de programmes), Lamport (058, invariants d'états), Leino (059, Dafny), Hawblitzel (049, IronFleet), Charguéraud (044, sémantique de JavaScript), Parnas (098, hypothèses documentées), Klein (040, seL4), Leroy (036, CompCert), Harrison (026, vérification chez Intel), Son Ho (046, blueprint Aeneas), Arnaldi (080, le modèle Effect), Appel (037, chaîne de confiance), Cofer (093, DO-333), Hughes (085, taxonomie des propriétés testables).
