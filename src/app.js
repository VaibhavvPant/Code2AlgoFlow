import { compileSource } from "./compiler/compile.js";
import {
  getLanguageDefinition,
  SUPPORTED_LANGUAGES
} from "./compiler/normalize.js";
import { createSourceEditor } from "./editor/intellisense.js?v=5";

const SAMPLE_PROGRAMS = {
  flowlang: `let processed: int = 0;
let pending: int = 2;
let priority: bool = true;

for (let batch: int = 1; batch <= 4; batch = batch + 1) {
  processed = processed + 12;

  if (processed > 24 && priority) {
    print("Priority review");
  } else {
    print("Standard review");
  }
}

while (pending > 0) {
  pending = pending - 1;
  print(pending);
}

print(processed);
`,
  pseudocode: `ALGORITHM ProcessTracker
DECLARE processed AS INTEGER = 0
DECLARE pending AS INTEGER = 2
DECLARE priority AS BOOLEAN = TRUE

FOR batch = 1 TO 4 STEP 1
  SET processed = processed + 12

  IF processed > 24 AND priority THEN
    OUTPUT "Priority review"
  ELSE
    OUTPUT "Standard review"
  ENDIF
ENDFOR

WHILE pending > 0 DO
  SET pending = pending - 1
  OUTPUT pending
ENDWHILE

OUTPUT processed
END
`,
  cpp: `#include <iostream>
using namespace std;

int main() {
  int processed = 0;
  int pending = 2;
  bool priority = true;

  for (int batch = 1; batch <= 4; batch++) {
    processed = processed + 12;

    if (processed > 24 && priority) {
      cout << "Priority review";
    } else {
      cout << "Standard review";
    }
  }

  while (pending > 0) {
    pending = pending - 1;
    cout << pending;
  }

  cout << processed;
  return 0;
}
`,
  python: `processed = 0
pending = 2
priority = True

for batch in range(1, 5):
    processed = processed + 12

    if processed > 24 and priority:
        print("Priority review")
    else:
        print("Standard review")

while pending > 0:
    pending = pending - 1
    print(pending)

print(processed)
`,
  java: `public class ProcessFlow {
  public static void main(String[] args) {
    int processed = 0;
    int pending = 2;
    boolean priority = true;

    for (int batch = 1; batch <= 4; batch++) {
      processed = processed + 12;

      if (processed > 24 && priority) {
        System.out.println("Priority review");
      } else {
        System.out.println("Standard review");
      }
    }

    while (pending > 0) {
      pending = pending - 1;
      System.out.println(pending);
    }

    System.out.println(processed);
  }
}
`
};

const LANGUAGE_HELP = {
  flowlang: "Core compiler language with typed declarations and explicit braces.",
  pseudocode:
    "Textbook-style algorithm notation with DECLARE, IF/ENDIF, WHILE/ENDWHILE, FOR/ENDFOR, and OUTPUT.",
  cpp: "Supported subset: declarations, assignments, if/else, while, for, cout, and printf-like output.",
  python:
    "Supported subset: assignments with inferred declarations, if/elif/else, while, for-in-range, and print().",
  java:
    "Supported subset: class/main wrappers, declarations, assignments, if/else, while, for, and System.out.println."
};

const editorContainer = /** @type {HTMLElement} */ (document.getElementById("editor"));
const fallbackEditor = /** @type {HTMLTextAreaElement} */ (
  document.getElementById("fallback-editor")
);
const loadingElement = /** @type {HTMLElement} */ (
  document.getElementById("editor-loading")
);
const compileButton = /** @type {HTMLButtonElement} */ (
  document.getElementById("compile-button")
);
const sampleButton = /** @type {HTMLButtonElement} */ (
  document.getElementById("sample-button")
);
const copyMermaidButton = /** @type {HTMLButtonElement} */ (
  document.getElementById("copy-mermaid-button")
);
const languageSelect = /** @type {HTMLSelectElement} */ (
  document.getElementById("language-select")
);
const sourceLanguageTitle = /** @type {HTMLElement} */ (
  document.getElementById("source-language-title")
);
const sourceLanguageHelp = /** @type {HTMLElement} */ (
  document.getElementById("source-language-help")
);
const diagnosticsOutput = /** @type {HTMLElement} */ (
  document.getElementById("diagnostics")
);
const algorithmOutput = /** @type {HTMLElement} */ (
  document.getElementById("algorithm-output")
);
const normalizedOutput = /** @type {HTMLElement} */ (
  document.getElementById("normalized-output")
);
const tokensOutput = /** @type {HTMLElement} */ (
  document.getElementById("tokens-output")
);
const astOutput = /** @type {HTMLElement} */ (
  document.getElementById("ast-output")
);
const semanticOutput = /** @type {HTMLElement} */ (
  document.getElementById("semantic-output")
);
const intermediateOutput = /** @type {HTMLElement} */ (
  document.getElementById("intermediate-output")
);
const optimizationOutput = /** @type {HTMLElement} */ (
  document.getElementById("optimization-output")
);
const targetOutput = /** @type {HTMLElement} */ (
  document.getElementById("target-output")
);
const symbolsOutput = /** @type {HTMLElement} */ (
  document.getElementById("symbols-output")
);
const mermaidSource = /** @type {HTMLElement} */ (
  document.getElementById("mermaid-source")
);
const flowchartSurface = /** @type {HTMLElement} */ (
  document.getElementById("flowchart")
);
const compileStatus = /** @type {HTMLElement} */ (
  document.getElementById("compile-status")
);
const sourceMode = /** @type {HTMLElement} */ (
  document.getElementById("source-mode")
);
const tokenCount = /** @type {HTMLElement} */ (document.getElementById("token-count"));
const symbolCount = /** @type {HTMLElement} */ (
  document.getElementById("symbol-count")
);
const nodeCount = /** @type {HTMLElement} */ (document.getElementById("node-count"));

let editorController = null;
let currentLanguage = "flowlang";
let lastMermaidGraph = "";

initialize();

async function initialize() {
  languageSelect.innerHTML = SUPPORTED_LANGUAGES.map(
    (language) =>
      `<option value="${language.id}">${escapeHtml(language.label)}</option>`
  ).join("");

  languageSelect.value = currentLanguage;
  updateLanguageUi(currentLanguage);

  editorController = await createSourceEditor({
    container: editorContainer,
    fallbackTextarea: fallbackEditor,
    loadingElement,
    initialValue: SAMPLE_PROGRAMS[currentLanguage],
    initialLanguage: currentLanguage
  });

  languageSelect.addEventListener("change", () => {
    currentLanguage = languageSelect.value;
    editorController?.setLanguage(currentLanguage);
    updateLanguageUi(currentLanguage);
    loadSample(currentLanguage);
  });

  sampleButton.addEventListener("click", () => {
    loadSample(currentLanguage);
  });

  compileButton.addEventListener("click", () => {
    runCompilation();
  });

  copyMermaidButton.addEventListener("click", async () => {
    if (!lastMermaidGraph) {
      return;
    }

    try {
      await navigator.clipboard.writeText(lastMermaidGraph);
      copyMermaidButton.textContent = "Copied";
      window.setTimeout(() => {
        copyMermaidButton.textContent = "Copy Mermaid";
      }, 1200);
    } catch {
      copyMermaidButton.textContent = "Copy failed";
      window.setTimeout(() => {
        copyMermaidButton.textContent = "Copy Mermaid";
      }, 1200);
    }
  });

  runCompilation();
}

function loadSample(language) {
  editorController?.setValue(SAMPLE_PROGRAMS[language]);
  editorController?.focus();
  runCompilation();
}

function updateLanguageUi(language) {
  const definition = getLanguageDefinition(language);
  sourceLanguageTitle.textContent = definition.label;
  sourceLanguageHelp.textContent = LANGUAGE_HELP[language];
  sourceMode.textContent = `${definition.label} input`;
}

async function runCompilation() {
  if (!editorController) {
    return;
  }

  const result = compileSource(editorController.getValue(), {
    language: currentLanguage
  });

  editorController.setDiagnostics(result.diagnostics);
  renderDiagnostics(result.diagnostics);
  renderAlgorithm(result.algorithm);
  renderNormalized(result.normalizedSource);
  renderTokens(result.tokens);
  renderAst(result.ast);
  renderSemantic(result);
  renderIntermediate(result);
  renderOptimization(result);
  renderTargetCode(result);
  renderSymbols(result.symbolTable);
  renderStatus(result);

  lastMermaidGraph = result.flowchart?.mermaid ?? "";
  mermaidSource.textContent = lastMermaidGraph || "No flowchart generated.";
  await renderFlowchart(lastMermaidGraph, result.success);
}

function renderDiagnostics(diagnostics) {
  diagnosticsOutput.innerHTML = "";

  if (!diagnostics.length) {
    diagnosticsOutput.textContent = "No compiler messages yet.";
    diagnosticsOutput.className = "diagnostics-list empty-state";
    return;
  }

  diagnosticsOutput.className = "diagnostics-list";

  for (const diagnostic of diagnostics) {
    const item = document.createElement("article");
    item.className = `diagnostic-item ${diagnostic.severity}`;

    const title = document.createElement("p");
    title.className = "diagnostic-title";
    title.textContent = getDiagnosticTitle(diagnostic);

    const body = document.createElement("p");
    body.textContent = diagnostic.message;

    const meta = document.createElement("p");
    meta.className = "diagnostic-meta";
    meta.textContent = diagnostic.location
      ? `Line ${diagnostic.location.line}, Column ${diagnostic.location.column}`
      : "Applies to the overall translation/compiler pass";

    item.append(title, body, meta);
    diagnosticsOutput.appendChild(item);
  }
}

function renderAlgorithm(algorithm) {
  algorithmOutput.textContent =
    algorithm || "Generated pseudocode will appear here.";
}

function renderNormalized(normalizedSource) {
  normalizedOutput.textContent =
    normalizedSource || "Normalized compiler input will appear here.";
}

function renderTokens(tokens) {
  if (!tokens.length) {
    tokensOutput.innerHTML = `<div class="empty-state">Token stream will appear here.</div>`;
    return;
  }

  const rows = tokens.map((token) => ({
    type: token.type,
    lexeme: token.lexeme === "" ? "<EOF>" : token.lexeme,
    literal: token.literal ?? "",
    position: `${token.line}:${token.column}`
  }));

  tokensOutput.innerHTML = buildTable(rows);
}

function renderAst(ast) {
  astOutput.textContent = ast
    ? JSON.stringify(ast, null, 2)
    : "AST unavailable because parsing did not complete.";
}

function renderSemantic(result) {
  const semanticDiagnostics = result.diagnostics.filter(
    (diagnostic) => diagnostic.stage === "semantic"
  );
  const errorCount = semanticDiagnostics.filter(
    (diagnostic) => diagnostic.severity === "error"
  ).length;

  semanticOutput.className = `phase-summary ${errorCount ? "has-errors" : "is-success"}`;
  semanticOutput.innerHTML = [
    phaseMetric("Declarations", result.symbolTable.length),
    phaseMetric("Semantic diagnostics", semanticDiagnostics.length),
    phaseMetric("Type/scope errors", errorCount),
    `<p>${escapeHtml(
      errorCount
        ? "Semantic analysis found issues in scope or type usage. Check Diagnostics for exact source locations."
        : "Semantic analysis completed with valid declarations, assignments, expressions, and control-flow checks."
    )}</p>`
  ].join("");
}

function renderIntermediate(result) {
  intermediateOutput.textContent =
    result.algorithm ||
    "Intermediate representation unavailable because earlier phases did not complete.";
}

function renderOptimization(result) {
  const nodeCountValue = result.flowchart?.nodes.length ?? 0;
  const edgeCountValue = result.flowchart?.edges.length ?? 0;
  const statementCount = result.ast?.statements?.length ?? 0;

  optimizationOutput.className = `phase-summary ${result.success ? "is-success" : "has-errors"}`;
  optimizationOutput.innerHTML = [
    phaseMetric("Top-level statements", statementCount),
    phaseMetric("Flow nodes", nodeCountValue),
    phaseMetric("Flow edges", edgeCountValue),
    `<p>${escapeHtml(
      result.success
        ? "The optimizer preserves the educational source structure, removes front-end syntax differences during normalization, and emits a compact control-flow representation for rendering."
        : "Optimization waits for a valid syntax and semantic result before control-flow output can be finalized."
    )}</p>`
  ].join("");
}

function renderTargetCode(result) {
  targetOutput.textContent =
    result.flowchart?.mermaid ||
    "Target Mermaid flowchart code unavailable because earlier phases did not complete.";
}

function renderSymbols(symbols) {
  if (!symbols.length) {
    symbolsOutput.innerHTML = `<div class="empty-state">No symbols declared.</div>`;
    return;
  }

  const rows = symbols.map((symbol) => ({
    name: symbol.name,
    type: symbol.type,
    scope: symbol.scopeDepth,
    position: `${symbol.line}:${symbol.column}`
  }));

  symbolsOutput.innerHTML = buildTable(rows);
}

function renderStatus(result) {
  compileStatus.textContent = result.success
    ? "Compiler pipeline ready"
    : "Compiler reported errors";
  compileStatus.className = `status-chip ${result.success ? "success" : "error"}`;
  sourceMode.textContent = `${getLanguageDefinition(result.inputLanguage).label} input`;
  tokenCount.textContent = `${result.tokens.length} tokens`;
  symbolCount.textContent = `${result.symbolTable.length} symbols`;
  nodeCount.textContent = `${result.flowchart?.nodes.length ?? 0} flow nodes`;
}

async function renderFlowchart(mermaidGraph, success) {
  flowchartSurface.innerHTML = "";

  if (!mermaidGraph) {
    flowchartSurface.innerHTML = `<div class="empty-state">Fix the compiler errors to generate a flowchart.</div>`;
    return;
  }

  if (!window.mermaid) {
    flowchartSurface.innerHTML = `<div class="empty-state">Mermaid failed to load, but the IR text is still available.</div>`;
    return;
  }

  try {
    window.mermaid.initialize({
      startOnLoad: false,
      theme: "base",
      securityLevel: "loose",
      themeVariables: {
        primaryColor: success ? "#F7D8CA" : "#FAD4D4",
        primaryBorderColor: success ? "#CF5C36" : "#B22727",
        primaryTextColor: "#241915",
        lineColor: "#6D5A4C",
        fontFamily: "Avenir Next, Segoe UI, sans-serif",
        tertiaryColor: "#FFF7EF"
      }
    });

    const graphId = `graph-${Date.now()}`;
    const { svg } = await window.mermaid.render(graphId, mermaidGraph);
    flowchartSurface.innerHTML = svg;
  } catch {
    flowchartSurface.innerHTML = `<div class="empty-state">Flowchart rendering failed. Check the Mermaid IR text.</div>`;
  }
}

function buildTable(rows) {
  if (!rows.length) {
    return `<div class="empty-state">No data available.</div>`;
  }

  const columns = Object.keys(rows[0]);
  const head = columns
    .map((column) => `<th>${escapeHtml(column)}</th>`)
    .join("");
  const body = rows
    .map((row) => {
      const cells = columns
        .map((column) => `<td>${escapeHtml(String(row[column]))}</td>`)
        .join("");
      return `<tr>${cells}</tr>`;
    })
    .join("");

  return `<table class="data-table"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
}

function phaseMetric(label, value) {
  return `<span class="phase-metric"><strong>${escapeHtml(label)}</strong>${escapeHtml(String(value))}</span>`;
}

function getDiagnosticTitle(diagnostic) {
  if (diagnostic.severity === "success") {
    return "Compilation Successful";
  }

  if (diagnostic.severity === "info") {
    return "Translation Note";
  }

  return `${capitalize(diagnostic.stage)} Error`;
}

function escapeHtml(value) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll("\"", "&quot;");
}

function capitalize(value) {
  return `${value.charAt(0).toUpperCase()}${value.slice(1)}`;
}
