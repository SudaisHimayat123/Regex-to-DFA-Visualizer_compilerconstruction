# SigmaX — Regex to DFA Visualizer (JFlex + Java CUP)

> Interactive Compiler Construction project implementing the full regular expression compilation pipeline — **JFlex Scanner (`scanner.jflex`) → Java CUP Parser (`parser.cup`) → AST → Thompson NFA → Subset DFA → Hopcroft Minimized DFA** — with independent phase execution, AST visualization, phase-wise simulators, and PNG export.

![JFlex](https://img.shields.io/badge/JFlex-1.9.1-orange?style=flat-square)
![Java CUP](https://img.shields.io/badge/Java%20CUP-v0.11b-red?style=flat-square)
![Java](https://img.shields.io/badge/Java-24-007396?logo=openjdk&logoColor=white&style=flat-square)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white&style=flat-square)
![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white&style=flat-square)
![Cytoscape.js](https://img.shields.io/badge/Cytoscape.js-3.33-F7931E?style=flat-square)

---

## Project Information

- **Course:** Compiler Construction — Computer Science, COMSATS University
- **Team Members:** Sudais Himayat (FA23-BCS-109), Shahab Ibrar (FA23-BCS-103)
- **Instructor:** Ma'am Muniba Firdous

---

## Complete Compilation Pipeline

```text
User Regex Input (React UI)
  → POST /api/compile-frontend (Vite HTTP Bridge -> compiler/jflexCupRunner.js)
  → scanner.jflex  ──(JFlex)──▶ RegexScanner.java    [Lexical Analysis -> Tokens + Line/Col]
  → parser.cup     ──(CUP)───▶  RegexParser.java     [LALR(1) Syntax Analysis -> ASTNode Tree]
  → UTF-8 JSON Response (Tokens, Alphabet Σ, AST, Lexical/Syntax Errors)
  → Thompson's Construction  (buildNFAFromAST)       [AST -> ε-NFA]
  → Subset Construction      (buildDFA)              [NFA -> DFA with ε-closure subsets]
  → Hopcroft's Minimization  (minimizeDFA)           [DFA -> Minimal DFA q0…qN + Partitions]
  → Interactive Graphs, Transition Tables, Phase-Wise Simulators & PNG Export
```

---

## Why JFlex and Java CUP?

### Why JFlex (`scanner.jflex`)?
- **Formal DFA-Based Lexical Analysis:** JFlex compiles declarative regular expression token rules into an optimized deterministic finite automaton (`RegexScanner.java`), directly applying finite-automata theory to lexical scanning.
- **Native Java CUP Integration (`%cup`):** JFlex emits `java_cup.runtime.Symbol` objects matched against Java CUP's `sym.java` terminal constants, with built-in `%unicode`, `%line`, `%column`, and `%char` position tracking.
- **Clean Separation of Lexical Errors:** Invalid characters (e.g. `@`, `$`, `#`, `[`, `.`) are caught deterministically during scanning with exact line, column, and character offset before syntax analysis begins.

### Why Java CUP (`parser.cup`)?
- **LALR(1) Bottom-Up Parsing:** Java CUP generates an LALR(1) shift-reduce parser (`RegexParser.java`) and terminal symbol table (`sym.java`) from a declarative Context-Free Grammar specification, verifying **0 shift/reduce and 0 reduce/reduce conflicts**.
- **Explicit Precedence & Associativity:** Declarative grammar hierarchy and precedence rules naturally express implicit concatenation without injecting synthetic tokens in the scanner.
- **Semantic Actions for AST Construction:** Each grammar production executes Java semantic actions to build typed `ASTNode` objects (`Union`, `Concat`, `Star`, `Plus`, `Optional`, `Literal`, `Epsilon`) passed downstream to Thompson's Construction.

---

## Scanner & Parser Architecture

### 1. JFlex Scanner (`scanner.jflex` → `compiler/generated/RegexScanner.java`)
- Recognizes:
  - `SYMBOL`: `[a-zA-Z0-9_]` (added to detected alphabet `Σ`)
  - `EPSILON`: `\u03B5` (`ε`, excluded from `Σ`)
  - `UNION`: `|`
  - `STAR`: `*`
  - `PLUS`: `+`
  - `OPTIONAL`: `?`
  - `LPAREN`: `(`
  - `RPAREN`: `)`
  - `WHITESPACE`: `[ \t\r\n]+` (ignored)
- Tracks 1-based line, 0-based column, and 0-based character offset for every emitted `TokenRecord`.
- Rejects explicit `.` and any invalid character via `[^]` with `CompilerException` (`stage: "LEXICAL"`).

### 2. Java CUP Parser (`parser.cup` → `compiler/generated/RegexParser.java`, `sym.java`)

Formal unambiguous **LALR(1) Regular Expression Grammar** (0 conflicts, 18 parse states):

```cup
regex       ::= union_expr ;

union_expr  ::= union_expr UNION concat_expr    // Precedence 1 (lowest), left-associative
              | concat_expr ;

concat_expr ::= concat_expr quant_expr          // Precedence 2, left-associative (implicit concat)
              | quant_expr ;

quant_expr  ::= atom STAR                       // Precedence 3 (highest), postfix unary
              | atom PLUS
              | atom OPTIONAL
              | atom ;

atom        ::= SYMBOL
              | EPSILON
              | LPAREN union_expr RPAREN ;      // Parenthesized grouping
```

- **Precedence Hierarchy:** Repetition (`*`, `+`, `?`) > Concatenation (implicit) > Union (`|`).
- **Invalid Sequences Rejected by Grammar:** Missing operands (`a|`, `*ab`, `a(b|)`), empty branches (`a||b`, `(|a)`), unmatched parentheses (`(a|b`, `a|b)`), empty parentheses (`()`), and unparenthesized consecutive quantifiers (`a**`, `a+*`).
- **AST Representation (`compiler/src/ASTNode.java`):** Constructs `Literal`, `Epsilon`, `Union`, `Concat`, `Star`, `Plus`, and `Optional` nodes with JSON serialization, post-order postfix traversal, explicit concatenation formatting, and tree statistics.

### 3. Java-to-Frontend Communication Architecture
1. The Vite server (`vite.config.js`) mounts **`POST /api/compile-frontend`** in both `npm run dev` and `npm run preview`.
2. `compiler/jflexCupRunner.js` spawns the compiled Java driver (`RegexCompilerMain --stdin`) over UTF-8 stdin/stdout.
3. `RegexCompilerMain` executes the JFlex-generated `RegexScanner` and feeds it directly into the Java CUP-generated `RegexParser`.
4. The Java process emits structured UTF-8 JSON containing JFlex tokens (with line/column), detected alphabet `Σ`, parser status, the full `ASTNode` JSON tree, postfix form, textual AST, and distinct `LEXICAL` or `SYNTAX` errors.
5. React (`App.jsx` + `CompilerFrontendPanel.jsx`) displays the tokens, interactive Cytoscape AST, and error diagnostics, and passes the **Java CUP AST directly into `buildNFAFromAST()`** in `src/core/RegexEngine.js` when the user clicks **Generate NFA**.

---

## Project Structure

```text
regex-dfa-visualizer-main/
├── scanner.jflex                       # JFlex lexical specification
├── parser.cup                          # Java CUP LALR(1) grammar + AST semantic actions
├── vite.config.js                      # Vite config + /api/compile-frontend Java bridge
├── package.json
├── compiler/
│   ├── build-compiler.mjs              # Reproducible JFlex + Java CUP + javac build script
│   ├── jflexCupRunner.js               # Node.js UTF-8 bridge invoking RegexCompilerMain
│   ├── src/
│   │   ├── ASTNode.java                # Typed AST nodes + JSON/postfix/tree helpers
│   │   ├── TokenRecord.java            # Structured JFlex token record
│   │   ├── CompilerException.java      # Separated LEXICAL vs SYNTAX exceptions
│   │   ├── JsonUtil.java               # Zero-dependency JSON string escaping
│   │   └── RegexCompilerMain.java      # CLI driver connecting RegexScanner -> RegexParser
│   ├── generated/
│   │   ├── RegexScanner.java           # Generated by JFlex from scanner.jflex
│   │   ├── RegexParser.java            # Generated by Java CUP from parser.cup
│   │   └── sym.java                    # Generated by Java CUP terminal symbol table
│   └── build/                          # Compiled Java .class files
├── tests/
│   └── engine.test.js                  # Automated JFlex, CUP, AST, automata & equivalence tests
└── src/
    ├── App.jsx                         # Main UI, /api/compile-frontend client, phase buttons
    ├── index.css                       # Dark navy/purple glassmorphism styles
    ├── core/
    │   ├── RegexEngine.js              # AST -> Thompson NFA -> Subset DFA -> Hopcroft Min-DFA
    │   └── SimulatorEngine.js          # Independent NFA, DFA & Min-DFA step simulators
    └── components/
        ├── CompilerFrontendPanel.jsx   # JFlex tokens table, CUP status, AST & Grammar viewer
        ├── ASTGraph.jsx                # Interactive Cytoscape + Dagre AST tree
        ├── CytoscapeGraph.jsx          # Interactive NFA / DFA / Min-DFA graph + highlighter
        ├── TransitionTable.jsx         # Separate NFA, DFA & Min-DFA δ-tables
        ├── SimulatorPanel.jsx          # Three independent phase-wise simulators
        ├── PipelineSummary.jsx         # NFA -> DFA -> Min-DFA stats + Hopcroft partitions
        ├── ExportModal.jsx             # PNG export dialog (1x/2.5x/4x, Dark/White/Transparent)
        └── LandingPage.jsx             # Overview page
```

---

## Commands: Generate, Compile, Run & Test

### Prerequisites
- **JDK 17+** (`java`, `javac` on PATH)
- **JFlex 1.9.1** (default path `C:\jflex-1.9.1\lib\jflex-full-1.9.1.jar`, or set `JFLEX_JAR`)
- **Java CUP v0.11b** (default path `C:\flctools\java_cup_v11_draw_tree`, or set `CUP_CLASSPATH`)
- **Node.js 18+** and **npm 9+**

### 1. Generate & Compile JFlex Scanner and Java CUP Parser

**One-command automated build:**
```bash
npm run build:compiler
```

**Equivalent manual commands (Windows PowerShell):**
```powershell
# 1. Generate RegexParser.java and sym.java from parser.cup
java -cp C:\flctools\java_cup_v11_draw_tree java_cup.Main -destdir compiler\generated -parser RegexParser -symbols sym parser.cup

# 2. Generate RegexScanner.java from scanner.jflex
java -jar C:\jflex-1.9.1\lib\jflex-full-1.9.1.jar --nobak -d compiler\generated scanner.jflex

# 3. Compile all Java classes
javac -encoding UTF-8 -cp C:\flctools\java_cup_v11_draw_tree -d compiler\build compiler\src\*.java compiler\generated\*.java
```

### 2. Run the Java Compiler Frontend Directly (CLI)

```powershell
java -Dfile.encoding=UTF-8 -cp "compiler\build;C:\flctools\java_cup_v11_draw_tree" RegexCompilerMain "(a|b)*abb"
```

### 3. Run the Full Web Application

```bash
# Install Node dependencies (first time only)
npm install

# Start Vite dev server with live JFlex/Java CUP bridge
npm run dev
# → http://localhost:5173
```

### 4. Run All Tests & Production Build

```bash
# Run full JFlex + Java CUP + AST + NFA/DFA/Min-DFA + Equivalence test suite
npm test

# Build production bundle
npm run build

# Preview production bundle (also includes the /api/compile-frontend bridge)
npm run preview
```

---

## License

MIT
