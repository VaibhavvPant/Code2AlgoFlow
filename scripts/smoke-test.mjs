import { compileSource } from "../src/compiler/compile.js";

const samples = {
  flowlang: `let score: int = 0;
let priority: bool = true;

for (let over: int = 1; over <= 3; over = over + 1) {
  score = score + 10;
  if (score > 18 && priority) {
    print("Priority review");
  } else {
    print("Standard review");
  }
}

print(score);
`,
  pseudocode: `ALGORITHM Demo
DECLARE score AS INTEGER = 0
DECLARE priority AS BOOLEAN = TRUE

FOR over = 1 TO 3 STEP 1
  SET score = score + 10
  IF score > 18 AND priority THEN
    OUTPUT "Priority review"
  ELSE
    OUTPUT "Standard review"
  ENDIF
ENDFOR

OUTPUT score
END
`,
  cpp: `#include <iostream>
using namespace std;

int main() {
  int score = 0;
  bool priority = true;

  for (int over = 1; over <= 3; over++) {
    score = score + 10;
    if (score > 18 && priority) {
      cout << "Priority review";
    } else {
      cout << "Standard review";
    }
  }

  cout << score;
  return 0;
}
`,
  python: `score = 0
priority = True

for over in range(1, 4):
    score = score + 10
    if score > 18 and priority:
        print("Priority review")
    else:
        print("Standard review")

print(score)
`,
  java: `public class Demo {
  public static void main(String[] args) {
    int score = 0;
    boolean priority = true;

    for (int over = 1; over <= 3; over++) {
      score = score + 10;
      if (score > 18 && priority) {
        System.out.println("Priority review");
      } else {
        System.out.println("Standard review");
      }
    }

    System.out.println(score);
  }
}
`
};

for (const [language, source] of Object.entries(samples)) {
  const result = compileSource(source, { language });

  if (!result.ast) {
    throw new Error(`AST was not produced for ${language}.`);
  }

  if (!result.flowchart?.mermaid.includes("flowchart TD")) {
    throw new Error(`Flowchart Mermaid output missing for ${language}.`);
  }

  if (!result.algorithm.includes("ALGORITHM GeneratedAlgorithm")) {
    throw new Error(`Algorithm output missing for ${language}.`);
  }

  if (!result.success) {
    throw new Error(
      `Expected successful compilation for ${language}, received diagnostics: ${JSON.stringify(result.diagnostics, null, 2)}`
    );
  }

  if (!result.normalizedSource.trim()) {
    throw new Error(`Normalized source missing for ${language}.`);
  }
}

console.log("Smoke test passed for FlowLang, pseudocode, C/C++, Python, and Java.");
