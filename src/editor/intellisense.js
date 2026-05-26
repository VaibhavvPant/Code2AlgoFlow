import { getLanguageDefinition } from "../compiler/normalize.js";

const MONACO_BASE_URL =
  "https://cdn.jsdelivr.net/npm/monaco-editor@0.52.2/min";
const MONACO_LOAD_TIMEOUT_MS = 4500;

let languagesRegistered = false;

const LANGUAGE_BEHAVIORS = {
  flowlang: {
    editorLanguage: "flowlang",
    hoverDocs: {
      let: "Declare a typed variable: let score: int = 0;",
      if: "Conditional branch. Conditions must evaluate to bool.",
      else: "Alternative branch for an if statement.",
      while: "Pre-test loop that keeps executing while the condition is true.",
      for: "Loop with initializer, condition, and increment assignment.",
      print: "Output a value in the generated algorithm flowchart.",
      int: "Whole-number type.",
      float: "Decimal numeric type.",
      bool: "Boolean type using true or false.",
      string: "Text literal type wrapped in double quotes."
    },
    snippets: [
      {
        label: "let",
        kind: "Keyword",
        insertText: "let ${1:name}: ${2|int,float,bool,string|} = ${3:value};",
        detail: "Typed variable declaration",
        documentation: "Creates a symbol-table entry and optional initializer."
      },
      {
        label: "if",
        kind: "Snippet",
        insertText: "if (${1:condition}) {\n\t${2:// branch logic}\n}",
        detail: "Conditional branch",
        documentation: "Adds a decision node to the flowchart."
      },
      {
        label: "if-else",
        kind: "Snippet",
        insertText:
          "if (${1:condition}) {\n\t${2:// yes path}\n} else {\n\t${3:// no path}\n}",
        detail: "Conditional with alternate path",
        documentation: "Generates Yes and No edges from a decision node."
      },
      {
        label: "while",
        kind: "Snippet",
        insertText: "while (${1:condition}) {\n\t${2:// loop body}\n}",
        detail: "While loop",
        documentation: "Models a cyclic control-flow edge in the IR."
      },
      {
        label: "for",
        kind: "Snippet",
        insertText:
          "for (let ${1:i}: int = 0; ${1:i} < ${2:10}; ${1:i} = ${1:i} + 1) {\n\t${3:// loop body}\n}",
        detail: "For loop",
        documentation: "Supports initializer, condition, and increment assignment."
      },
      {
        label: "print",
        kind: "Function",
        insertText: "print(${1:value});",
        detail: "Output statement",
        documentation: "Creates an output step in the algorithm flowchart."
      }
    ]
  },
  pseudocode: {
    editorLanguage: "algorithm",
    hoverDocs: {
      declare: "Declare algorithm variables with explicit types.",
      set: "Assign a value to a variable.",
      if: "Conditional branch, often written as IF condition THEN.",
      then: "Marks the start of an IF branch.",
      while: "Loop while a condition is true.",
      for: "Counter loop using TO and optional STEP.",
      output: "Display a value in the flowchart.",
      integer: "Whole-number pseudocode type.",
      real: "Decimal pseudocode type.",
      boolean: "True/false pseudocode type.",
      string: "Text pseudocode type."
    },
    snippets: [
      {
        label: "DECLARE",
        kind: "Keyword",
        insertText: "DECLARE ${1:name} AS ${2|INTEGER,REAL,BOOLEAN,STRING|}",
        detail: "Typed declaration",
        documentation: "Creates a typed algorithm variable."
      },
      {
        label: "IF",
        kind: "Snippet",
        insertText:
          "IF ${1:condition} THEN\n\t${2:OUTPUT \"yes\"}\nELSE\n\t${3:OUTPUT \"no\"}\nENDIF",
        detail: "Conditional branch",
        documentation: "Maps to decision nodes in the flowchart."
      },
      {
        label: "WHILE",
        kind: "Snippet",
        insertText:
          "WHILE ${1:condition} DO\n\t${2:OUTPUT value}\nENDWHILE",
        detail: "Loop",
        documentation: "Maps to a loop back-edge in the flowchart."
      },
      {
        label: "FOR",
        kind: "Snippet",
        insertText:
          "FOR ${1:i} = ${2:1} TO ${3:5} STEP ${4:1}\n\t${5:OUTPUT ${1:i}}\nENDFOR",
        detail: "Counter loop",
        documentation: "Converts to a canonical for-loop."
      },
      {
        label: "OUTPUT",
        kind: "Function",
        insertText: "OUTPUT ${1:value}",
        detail: "Output statement",
        documentation: "Creates an output node."
      }
    ]
  },
  cpp: {
    editorLanguage: "cpp",
    snippets: [
      {
        label: "if",
        kind: "Snippet",
        insertText: "if (${1:condition}) {\n\t${2:// branch}\n}",
        detail: "C/C++ if statement",
        documentation: "Subset supported by the flowchart compiler."
      },
      {
        label: "for",
        kind: "Snippet",
        insertText:
          "for (int ${1:i} = 0; ${1:i} < ${2:10}; ${1:i}++) {\n\t${3:cout << ${1:i};}\n}",
        detail: "C/C++ for loop",
        documentation: "Supports int-style counted loops."
      },
      {
        label: "cout",
        kind: "Snippet",
        insertText: "cout << ${1:value};",
        detail: "C++ output",
        documentation: "Translates to print steps."
      }
    ]
  },
  python: {
    editorLanguage: "python",
    snippets: [
      {
        label: "if",
        kind: "Snippet",
        insertText: "if ${1:condition}:\n    ${2:print(\"branch\")}",
        detail: "Python if statement",
        documentation: "Indentation-based branch supported by the compiler."
      },
      {
        label: "for",
        kind: "Snippet",
        insertText:
          "for ${1:i} in range(${2:0}, ${3:5}):\n    ${4:print(${1:i})}",
        detail: "Python range loop",
        documentation: "Supported subset translates to a canonical for-loop."
      },
      {
        label: "while",
        kind: "Snippet",
        insertText: "while ${1:condition}:\n    ${2:print(\"loop\")}",
        detail: "Python while loop",
        documentation: "Supported subset translates to a while-loop."
      }
    ]
  },
  java: {
    editorLanguage: "java",
    snippets: [
      {
        label: "if",
        kind: "Snippet",
        insertText: "if (${1:condition}) {\n\t${2:// branch}\n}",
        detail: "Java if statement",
        documentation: "Supported by the flowchart compiler subset."
      },
      {
        label: "for",
        kind: "Snippet",
        insertText:
          "for (int ${1:i} = 0; ${1:i} < ${2:10}; ${1:i}++) {\n\tSystem.out.println(${1:i});\n}",
        detail: "Java for loop",
        documentation: "Counted loops translate to canonical FlowLang."
      },
      {
        label: "println",
        kind: "Snippet",
        insertText: "System.out.println(${1:value});",
        detail: "Java output",
        documentation: "Translates to print steps."
      }
    ]
  }
};

function configureMonacoWorker() {
  window.MonacoEnvironment = {
    getWorkerUrl() {
      const workerCode = `
        self.MonacoEnvironment = { baseUrl: "${MONACO_BASE_URL}/" };
        importScripts("${MONACO_BASE_URL}/vs/base/worker/workerMain.js");
      `;

      return `data:text/javascript;charset=utf-8,${encodeURIComponent(workerCode)}`;
    }
  };
}

function loadMonacoLoaderScript() {
  if (window.require) {
    return Promise.resolve();
  }

  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    const timeoutId = window.setTimeout(() => {
      script.remove();
      reject(new Error("Monaco loader script timed out."));
    }, MONACO_LOAD_TIMEOUT_MS);

    script.src = `${MONACO_BASE_URL}/vs/loader.js`;
    script.async = true;
    script.addEventListener("load", () => {
      window.clearTimeout(timeoutId);
      resolve();
    });
    script.addEventListener("error", () => {
      window.clearTimeout(timeoutId);
      reject(new Error("Monaco loader script failed."));
    });
    document.head.appendChild(script);
  });
}

function loadMonaco() {
  if (window.location.protocol === "file:") {
    return Promise.reject(
      new Error("Monaco editor requires a local server; using fallback editor.")
    );
  }

  if (window.monaco) {
    return Promise.resolve(window.monaco);
  }

  const loaderPromise = loadMonacoLoaderScript().then(() => new Promise((resolve, reject) => {
    configureMonacoWorker();
    window.require.config({ paths: { vs: `${MONACO_BASE_URL}/vs` } });
    window.require(["vs/editor/editor.main"], () => resolve(window.monaco), reject);
  }));

  const timeoutPromise = new Promise((_, reject) => {
    window.setTimeout(
      () => reject(new Error("Monaco editor timed out; using fallback editor.")),
      MONACO_LOAD_TIMEOUT_MS
    );
  });

  return Promise.race([loaderPromise, timeoutPromise]);
}

function buildCompletionSuggestions(monaco, snippets) {
  return snippets.map((item) => ({
    label: item.label,
    kind: monaco.languages.CompletionItemKind[item.kind],
    insertText: item.insertText,
    insertTextRules:
      monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
    detail: item.detail,
    documentation: item.documentation
  }));
}

function registerCustomLanguages(monaco) {
  monaco.languages.register({ id: "flowlang" });
  monaco.languages.setLanguageConfiguration("flowlang", {
    comments: { lineComment: "//" },
    brackets: [
      ["{", "}"],
      ["(", ")"]
    ],
    autoClosingPairs: [
      { open: "{", close: "}" },
      { open: "(", close: ")" },
      { open: "\"", close: "\"" }
    ],
    surroundingPairs: [
      { open: "{", close: "}" },
      { open: "(", close: ")" },
      { open: "\"", close: "\"" }
    ]
  });

  monaco.languages.setMonarchTokensProvider("flowlang", {
    tokenizer: {
      root: [
        [/\/\/.*$/, "comment"],
        [/[{}()]/, "@brackets"],
        [/[;:,]/, "delimiter"],
        [/\d+\.\d+/, "number.float"],
        [/\d+/, "number"],
        [/"/, { token: "string.quote", bracket: "@open", next: "@string" }],
        [/\b(?:true|false)\b/, "constant.language"],
        [/\b(?:let|if|else|while|for|print)\b/, "keyword"],
        [/\b(?:int|float|bool|string)\b/, "type.identifier"],
        [/[a-zA-Z_][\w]*/, "identifier"],
        [/[=!<>]=?/, "operator"],
        [/[+\-*/%]/, "operator"],
        [/[&|]{2}/, "operator"],
        [/\s+/, "white"]
      ],
      string: [
        [/[^\\"]+/, "string"],
        [/\\./, "string.escape"],
        [/"/, { token: "string.quote", bracket: "@close", next: "@pop" }]
      ]
    }
  });

  monaco.languages.register({ id: "algorithm" });
  monaco.languages.setLanguageConfiguration("algorithm", {
    comments: { lineComment: "//" },
    autoClosingPairs: [{ open: "\"", close: "\"" }]
  });

  monaco.languages.setMonarchTokensProvider("algorithm", {
    tokenizer: {
      root: [
        [/\/\/.*$/, "comment"],
        [/\b(?:ALGORITHM|BEGIN|END|DECLARE|AS|SET|IF|THEN|ELSE|ENDIF|WHILE|DO|ENDWHILE|FOR|TO|STEP|ENDFOR|OUTPUT|PRINT)\b/i, "keyword"],
        [/\b(?:INTEGER|REAL|BOOLEAN|STRING|TRUE|FALSE)\b/i, "type.identifier"],
        [/\d+\.\d+/, "number.float"],
        [/\d+/, "number"],
        [/"/, { token: "string.quote", bracket: "@open", next: "@algorithmString" }],
        [/[()<>:=,-]/, "operator"],
        [/[a-zA-Z_][\w]*/, "identifier"],
        [/\s+/, "white"]
      ],
      algorithmString: [
        [/[^\\"]+/, "string"],
        [/\\./, "string.escape"],
        [/"/, { token: "string.quote", bracket: "@close", next: "@pop" }]
      ]
    }
  });
}

function registerTheme(monaco) {
  monaco.editor.defineTheme("flowlab-sandstone", {
    base: "vs",
    inherit: true,
    rules: [
      { token: "keyword", foreground: "A53D21", fontStyle: "bold" },
      { token: "type.identifier", foreground: "0F766E" },
      { token: "number", foreground: "B45309" },
      { token: "number.float", foreground: "B45309" },
      { token: "constant.language", foreground: "065F46", fontStyle: "bold" },
      { token: "string", foreground: "9333EA" },
      { token: "comment", foreground: "8A6E5A", fontStyle: "italic" }
    ],
    colors: {
      "editor.background": "#FCF7EF",
      "editorLineNumber.foreground": "#B19584",
      "editor.selectionBackground": "#F7D8CA",
      "editorCursor.foreground": "#CF5C36",
      "editorIndentGuide.background1": "#E3D5C7",
      "editor.lineHighlightBackground": "#FFF5EC"
    }
  });
}

function registerBehaviorProviders(monaco, languageId, behavior) {
  monaco.languages.registerCompletionItemProvider(behavior.editorLanguage, {
    provideCompletionItems(model) {
      const suggestions = buildCompletionSuggestions(monaco, behavior.snippets);
      const matches = [...model.getValue().matchAll(/\b(?:let|DECLARE)\s+([a-zA-Z_]\w*)/g)];
      const variableSuggestions = matches.map((match) => ({
        label: match[1],
        kind: monaco.languages.CompletionItemKind.Variable,
        insertText: match[1],
        detail: "Declared variable"
      }));

      return {
        suggestions: [...suggestions, ...variableSuggestions]
      };
    }
  });

  if (behavior.hoverDocs) {
    monaco.languages.registerHoverProvider(behavior.editorLanguage, {
      provideHover(model, position) {
        const word = model.getWordAtPosition(position);
        if (!word) {
          return null;
        }

        const documentation = behavior.hoverDocs[word.word] ?? behavior.hoverDocs[word.word.toLowerCase()];
        if (!documentation) {
          return null;
        }

        return {
          contents: [
            { value: `**${word.word}**` },
            { value: documentation }
          ]
        };
      }
    });
  }

  if (languageId === "flowlang") {
    monaco.languages.registerSignatureHelpProvider(behavior.editorLanguage, {
      signatureHelpTriggerCharacters: ["("],
      provideSignatureHelp(model, position) {
        const lineContent = model
          .getLineContent(position.lineNumber)
          .slice(0, position.column - 1);

        if (!lineContent.endsWith("print")) {
          return {
            value: null,
            dispose() {}
          };
        }

        return {
          value: {
            signatures: [
              {
                label: "print(value)",
                documentation:
                  "Outputs a value and creates a flowchart output step.",
                parameters: [
                  { label: "value", documentation: "Expression to display" }
                ]
              }
            ],
            activeSignature: 0,
            activeParameter: 0
          },
          dispose() {}
        };
      }
    });
  }
}

function registerLanguages(monaco) {
  if (languagesRegistered) {
    return;
  }

  languagesRegistered = true;
  registerCustomLanguages(monaco);
  registerTheme(monaco);

  for (const [languageId, behavior] of Object.entries(LANGUAGE_BEHAVIORS)) {
    registerBehaviorProviders(monaco, languageId, behavior);
  }
}

function createFallbackEditor(container, textarea, loadingElement, initialValue, initialLanguage) {
  container.style.display = "none";
  textarea.style.display = "block";
  textarea.value = initialValue;
  loadingElement.style.display = "none";

  let currentLanguage = initialLanguage;

  return {
    kind: "fallback",
    getValue() {
      return textarea.value;
    },
    setValue(value) {
      textarea.value = value;
    },
    focus() {
      textarea.focus();
    },
    setDiagnostics() {},
    setLanguage(language) {
      currentLanguage = language;
    },
    getLanguage() {
      return currentLanguage;
    }
  };
}

/**
 * @param {{
 *   container: HTMLElement,
 *   fallbackTextarea: HTMLTextAreaElement,
 *   loadingElement: HTMLElement,
 *   initialValue: string,
 *   initialLanguage: string
 * }} options
 */
export async function createSourceEditor(options) {
  const {
    container,
    fallbackTextarea,
    loadingElement,
    initialValue,
    initialLanguage
  } = options;

  try {
    const monaco = await loadMonaco();
    registerLanguages(monaco);

    const editorLanguage = getLanguageDefinition(initialLanguage).editorLanguage;
    const model = monaco.editor.createModel(initialValue, editorLanguage);
    const editor = monaco.editor.create(container, {
      model,
      language: editorLanguage,
      theme: "flowlab-sandstone",
      automaticLayout: true,
      fontFamily: "'SFMono-Regular', Consolas, monospace",
      fontLigatures: true,
      fontSize: 15,
      lineNumbersMinChars: 3,
      minimap: { enabled: false },
      padding: { top: 16, bottom: 16 },
      roundedSelection: true,
      scrollBeyondLastLine: false,
      smoothScrolling: true,
      suggest: {
        preview: true,
        showWords: false
      }
    });

    loadingElement.style.display = "none";
    let currentLanguage = initialLanguage;

    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => {
      document.getElementById("compile-button")?.dispatchEvent(new Event("click"));
    });

    return {
      kind: "monaco",
      getValue() {
        return editor.getValue();
      },
      setValue(value) {
        editor.setValue(value);
      },
      focus() {
        editor.focus();
      },
      setDiagnostics(diagnostics) {
        const markers = diagnostics
          .filter((diagnostic) => diagnostic.severity === "error" && diagnostic.location)
          .map((diagnostic) => ({
            severity: monaco.MarkerSeverity.Error,
            message: `[${diagnostic.stage}] ${diagnostic.message}`,
            startLineNumber: diagnostic.location.line,
            startColumn: diagnostic.location.column,
            endLineNumber: diagnostic.location.endLine,
            endColumn: Math.max(
              diagnostic.location.endColumn,
              diagnostic.location.column + 1
            )
          }));

        monaco.editor.setModelMarkers(model, "source-input", markers);
      },
      setLanguage(language) {
        currentLanguage = language;
        monaco.editor.setModelLanguage(
          model,
          getLanguageDefinition(language).editorLanguage
        );
      },
      getLanguage() {
        return currentLanguage;
      }
    };
  } catch {
    return createFallbackEditor(
      container,
      fallbackTextarea,
      loadingElement,
      initialValue,
      initialLanguage
    );
  }
}
