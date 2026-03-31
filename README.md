# Compiler Flow Studio

Compiler Flow Studio is a small educational project that converts code or algorithm-style pseudocode into an algorithm flowchart using compiler design stages.

## What it demonstrates

- Lexical analysis that converts source code into tokens
- Recursive-descent parsing that produces an AST
- Semantic analysis with symbol-table construction and type checking
- Generated algorithm-style pseudocode from the compiled AST
- Flowchart IR generation from control-flow structures
- Monaco IntelliSense with snippets, hover help, and inline compiler errors
- A language-normalization front end for FlowLang, algorithm pseudocode, C/C++, Python, and Java

## Supported inputs

The compiler core still works on one internal language, but the UI now accepts these source modes:

- `FlowLang`
- `Algorithm / Pseudocode`
- `C / C++`
- `Python`
- `Java`

Each mode supports the same practical subset:

- Variable declarations or first-assignment inference
- Assignment statements
- `if` / `else`
- `while`
- counted `for` loops
- output statements (`print`, `OUTPUT`, `cout`, `System.out.println`, and similar supported forms)

The UI now shows both:

- Generated algorithm pseudocode
- Generated flowchart output

## FlowLang syntax

```txt
let total: int = 0;
let priority: bool = true;

if (total > 10 && priority) {
  print("Fast track");
} else {
  print("Standard queue");
}

while (total < 50) {
  total = total + 5;
}
```

Supported concepts:

- Types: `int`, `float`, `bool`, `string`
- Statements: `let`, assignment, `if`, `else`, `while`, `for`, `print`
- Expressions: arithmetic, comparison, equality, logical operators, grouping

## Running the project

1. Start a local static server:

   ```bash
   npm run serve
   ```

2. Open [http://localhost:4173](http://localhost:4173)

The UI is a static app, so there are no package dependencies to install.

## Algorithm pseudocode example

```txt
ALGORITHM ProcessTracker
DECLARE processed AS INTEGER = 0
DECLARE pending AS INTEGER = 2

FOR batch = 1 TO 4 STEP 1
  SET processed = processed + 12

  IF processed > 24 THEN
    OUTPUT "Priority review"
  ELSE
    OUTPUT "Standard review"
  ENDIF
ENDFOR
```

## IntelliSense

- In the browser: Monaco provides syntax highlighting, snippets, hover help, diagnostics, and language switching for FlowLang, pseudocode, C/C++, Python, and Java
- In the workspace: `jsconfig.json` enables JavaScript IntelliSense for the project files themselves

## Verifying the compiler

Run the smoke test:

```bash
npm test
```

The smoke test covers all five supported input modes.
