import { CompilerError, normalizeLocation } from "./errors.js";

export const SUPPORTED_LANGUAGES = [
  {
    id: "flowlang",
    label: "FlowLang",
    editorLanguage: "flowlang",
    sampleLabel: "Core compiler language"
  },
  {
    id: "pseudocode",
    label: "Algorithm / Pseudocode",
    editorLanguage: "algorithm",
    sampleLabel: "Structured textbook-style steps"
  },
  {
    id: "cpp",
    label: "C / C++",
    editorLanguage: "cpp",
    sampleLabel: "Brace-based subset"
  },
  {
    id: "python",
    label: "Python",
    editorLanguage: "python",
    sampleLabel: "Indentation-based subset"
  },
  {
    id: "java",
    label: "Java",
    editorLanguage: "java",
    sampleLabel: "Class/method wrapper tolerant subset"
  }
];

const TYPE_MAP = {
  int: "int",
  integer: "int",
  float: "float",
  double: "float",
  real: "float",
  bool: "bool",
  boolean: "bool",
  string: "string",
  char: "string",
  "std::string": "string"
};

const RESERVED_NAMES = new Set([
  "and",
  "or",
  "not",
  "true",
  "false",
  "mod",
  "div"
]);

function createEmitter() {
  /** @type {string[]} */
  const lines = [];
  /** @type {number[]} */
  const lineMap = [0];

  return {
    emit(line, sourceLine) {
      lines.push(line);
      lineMap.push(sourceLine);
    },
    result() {
      return {
        normalizedSource: lines.join("\n"),
        lineMap
      };
    }
  };
}

function buildIdentityLineMap(source) {
  const lineCount = source === "" ? 1 : source.split("\n").length;
  const lineMap = [0];

  for (let line = 1; line <= lineCount; line += 1) {
    lineMap.push(line);
  }

  return lineMap;
}

function stripLineComment(line, token) {
  let inString = false;
  let quote = "";

  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];
    const next = line[index + 1] ?? "";

    if (inString) {
      if (character === "\\" && next) {
        index += 1;
        continue;
      }

      if (character === quote) {
        inString = false;
        quote = "";
      }
      continue;
    }

    if (character === "\"" || character === "'") {
      inString = true;
      quote = character;
      continue;
    }

    if (line.slice(index, index + token.length) === token) {
      return line.slice(0, index);
    }
  }

  return line;
}

function splitOutsideStrings(text, separator) {
  /** @type {string[]} */
  const parts = [];
  let current = "";
  let inString = false;
  let quote = "";

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    const next = text[index + 1] ?? "";

    if (inString) {
      current += character;

      if (character === "\\" && next) {
        current += next;
        index += 1;
        continue;
      }

      if (character === quote) {
        inString = false;
        quote = "";
      }
      continue;
    }

    if (character === "\"" || character === "'") {
      inString = true;
      quote = character;
      current += character;
      continue;
    }

    if (text.slice(index, index + separator.length) === separator) {
      parts.push(current.trim());
      current = "";
      index += separator.length - 1;
      continue;
    }

    current += character;
  }

  parts.push(current.trim());
  return parts;
}

function extractIdentifiers(expression) {
  return [...expression.matchAll(/\b[a-zA-Z_]\w*\b/g)]
    .map((match) => match[0])
    .filter((identifier) => !RESERVED_NAMES.has(identifier));
}

function inferTypeFromExpression(expression, symbols) {
  const value = expression.trim();

  if (!value) {
    return "int";
  }

  if (/^"(?:[^"\\]|\\.)*"$/.test(value)) {
    return "string";
  }

  if (/^(true|false)$/.test(value)) {
    return "bool";
  }

  if (/^-?\d+$/.test(value)) {
    return "int";
  }

  if (/^-?\d+\.\d+$/.test(value)) {
    return "float";
  }

  if (/^(?:!|\(|true|false)/.test(value) || /(?:==|!=|>=|<=|>|<|&&|\|\|)/.test(value)) {
    return "bool";
  }

  if (/"/.test(value)) {
    return "string";
  }

  const identifiers = extractIdentifiers(value);
  for (const identifier of identifiers) {
    if (symbols.get(identifier) === "string") {
      return "string";
    }
  }

  if (value.includes("/") || /\d+\.\d+/.test(value)) {
    return "float";
  }

  for (const identifier of identifiers) {
    if (symbols.get(identifier) === "float") {
      return "float";
    }
  }

  if (/[\+\-*%]/.test(value)) {
    return "int";
  }

  if (identifiers.length === 1 && symbols.has(identifiers[0])) {
    return symbols.get(identifiers[0]) ?? "int";
  }

  return "int";
}

function mapTypeName(typeName) {
  return TYPE_MAP[typeName.toLowerCase().trim()] ?? "int";
}

function normalizeExpression(expression, options) {
  const { language, context = "expression" } = options;
  let value = expression.trim();

  value = value.replace(/'([^'\\]|\\.)'/g, (_, inner) => `"${inner}"`);

  if (language === "pseudocode") {
    value = value
      .replace(/<>/gi, "!=")
      .replace(/\bAND\b/gi, "&&")
      .replace(/\bOR\b/gi, "||")
      .replace(/\bNOT\b/gi, "!")
      .replace(/\bMOD\b/gi, "%")
      .replace(/\bDIV\b/gi, "/")
      .replace(/\bTRUE\b/gi, "true")
      .replace(/\bFALSE\b/gi, "false");

    if (context === "condition") {
      value = value.replace(/(?<![<>=!])=(?!=)/g, "==");
    }
  }

  if (language === "python") {
    value = value
      .replace(/\bTrue\b/g, "true")
      .replace(/\bFalse\b/g, "false")
      .replace(/\band\b/g, "&&")
      .replace(/\bor\b/g, "||")
      .replace(/\bnot\b/g, "!");
  }

  return value.trim();
}

function buildAssignment(name, expression, state) {
  const normalizedExpression = normalizeExpression(expression, state);
  if (!state.symbols.has(name)) {
    const inferredType = inferTypeFromExpression(normalizedExpression, state.symbols);
    state.symbols.set(name, inferredType);
    return `let ${name}: ${inferredType} = ${normalizedExpression};`;
  }

  return `${name} = ${normalizedExpression};`;
}

function emitDeclaration(emitter, names, typeName, initializer, sourceLine, state) {
  const type = mapTypeName(typeName);
  for (const name of names) {
    state.symbols.set(name, type);
    if (initializer) {
      emitter.emit(
        `let ${name}: ${type} = ${normalizeExpression(initializer, state)};`,
        sourceLine
      );
    } else {
      emitter.emit(`let ${name}: ${type};`, sourceLine);
    }
  }
}

function normalizeForUpdate(update, state) {
  const value = update.trim();
  let match = value.match(/^(?:\+\+|--)?\s*([a-zA-Z_]\w*)\s*(\+\+|--)?$/);
  if (match) {
    const operator = match[2] ?? (value.includes("--") ? "--" : "++");
    return `${match[1]} = ${match[1]} ${operator === "--" ? "-" : "+"} 1`;
  }

  match = value.match(/^([a-zA-Z_]\w*)\s*([+\-*/])=\s*(.+)$/);
  if (match) {
    return `${match[1]} = ${match[1]} ${match[2]} ${normalizeExpression(match[3], state)}`;
  }

  match = value.match(/^([a-zA-Z_]\w*)\s*=\s*(.+)$/);
  if (match) {
    if (!state.symbols.has(match[1])) {
      state.symbols.set(
        match[1],
        inferTypeFromExpression(normalizeExpression(match[2], state), state.symbols)
      );
    }
    return `${match[1]} = ${normalizeExpression(match[2], state)}`;
  }

  return normalizeExpression(value, state);
}

function normalizeForInitializer(initializer, state) {
  const value = initializer.trim();
  let match = value.match(
    /^(?:const\s+|final\s+)?(?:unsigned\s+)?(?:long\s+|short\s+)?(int|float|double|bool|boolean|string|String|std::string|char)\s+([a-zA-Z_]\w*)\s*=\s*(.+)$/i
  );
  if (match) {
    const type = mapTypeName(match[1]);
    state.symbols.set(match[2], type);
    return `let ${match[2]}: ${type} = ${normalizeExpression(match[3], state)}`;
  }

  match = value.match(/^([a-zA-Z_]\w*)\s*=\s*(.+)$/);
  if (match) {
    if (!state.symbols.has(match[1])) {
      state.symbols.set(
        match[1],
        inferTypeFromExpression(normalizeExpression(match[2], state), state.symbols)
      );
    }
    return `${match[1]} = ${normalizeExpression(match[2], state)}`;
  }

  return normalizeExpression(value, state);
}

function buildForRange(variable, start, end, step, state, inclusive) {
  const normalizedStart = normalizeExpression(start, state);
  const normalizedEnd = normalizeExpression(end, state);
  const normalizedStep = normalizeExpression(step, state);
  const stepMagnitude = normalizedStep.startsWith("-")
    ? normalizedStep.slice(1).trim()
    : normalizedStep;
  const isNegative = normalizedStep.startsWith("-");
  const comparison = inclusive
    ? isNegative ? ">=" : "<="
    : isNegative ? ">" : "<";

  state.symbols.set(variable, "int");

  return `for (let ${variable}: int = ${normalizedStart}; ${variable} ${comparison} ${normalizedEnd}; ${variable} = ${variable} ${isNegative ? "-" : "+"} ${stepMagnitude}) {`;
}

function normalizeBraceFor(line, language, state) {
  const match = line.match(/^for\s*\((.*)\)\s*\{?$/);
  if (!match) {
    return null;
  }

  const clauses = splitOutsideStrings(match[1], ";");
  if (clauses.length !== 3) {
    throw new CompilerError(
      "translation",
      `Unsupported ${language === "java" ? "Java" : "C/C++"} for-loop clauses.`,
      null
    );
  }

  const initializer = normalizeForInitializer(clauses[0], state);
  const condition = clauses[1].trim()
    ? normalizeExpression(clauses[1], {
        language,
        context: "condition"
      })
    : "true";
  const update = normalizeForUpdate(clauses[2], {
    language,
    symbols: state.symbols
  });

  return `for (${initializer}; ${condition}; ${update}) {`;
}

function normalizePythonFor(line, state) {
  const match = line.match(/^for\s+([a-zA-Z_]\w*)\s+in\s+range\((.+)\):$/);
  if (!match) {
    return null;
  }

  const args = splitOutsideStrings(match[2], ",");
  if (args.length === 1) {
    return buildForRange(match[1], "0", args[0], "1", state, false);
  }

  if (args.length === 2) {
    return buildForRange(match[1], args[0], args[1], "1", state, false);
  }

  if (args.length === 3) {
    return buildForRange(match[1], args[0], args[1], args[2], state, false);
  }

  throw new CompilerError("translation", "Unsupported Python range() usage.", null);
}

function normalizePseudocode(source) {
  const state = { language: "pseudocode", symbols: new Map() };
  const emitter = createEmitter();
  const blockStack = [];
  const lines = source.split("\n");

  for (let index = 0; index < lines.length; index += 1) {
    const sourceLine = index + 1;
    const trimmed = stripLineComment(stripLineComment(lines[index], "//"), "#").trim();
    if (!trimmed) {
      continue;
    }

    if (/^(algorithm\b.*|begin\b)$/i.test(trimmed)) {
      continue;
    }

    if (/^end\b$/i.test(trimmed) && blockStack.length === 0) {
      continue;
    }

    if (/^end\s*if$|^endif$/i.test(trimmed)) {
      if (blockStack.pop() !== "if") {
        throw new CompilerError("translation", "ENDIF without matching IF.", {
          line: sourceLine,
          column: 1
        });
      }
      emitter.emit("}", sourceLine);
      continue;
    }

    if (/^end\s*while$|^endwhile$/i.test(trimmed)) {
      if (blockStack.pop() !== "while") {
        throw new CompilerError("translation", "ENDWHILE without matching WHILE.", {
          line: sourceLine,
          column: 1
        });
      }
      emitter.emit("}", sourceLine);
      continue;
    }

    if (/^end\s*for$|^endfor$/i.test(trimmed)) {
      if (blockStack.pop() !== "for") {
        throw new CompilerError("translation", "ENDFOR without matching FOR.", {
          line: sourceLine,
          column: 1
        });
      }
      emitter.emit("}", sourceLine);
      continue;
    }

    let match =
      trimmed.match(/^else\s+if\s+(.+?)\s+then$/i) ??
      trimmed.match(/^elseif\s+(.+?)\s+then$/i);
    if (match) {
      if (blockStack[blockStack.length - 1] !== "if") {
        throw new CompilerError("translation", "ELSE IF without matching IF.", {
          line: sourceLine,
          column: 1
        });
      }
      emitter.emit("}", sourceLine);
      emitter.emit(
        `else if (${normalizeExpression(match[1], {
          language: "pseudocode",
          context: "condition"
        })}) {`,
        sourceLine
      );
      continue;
    }

    if (/^else$/i.test(trimmed)) {
      if (blockStack[blockStack.length - 1] !== "if") {
        throw new CompilerError("translation", "ELSE without matching IF.", {
          line: sourceLine,
          column: 1
        });
      }
      emitter.emit("}", sourceLine);
      emitter.emit("else {", sourceLine);
      continue;
    }

    match = trimmed.match(/^if\s+(.+?)\s+then$/i);
    if (match) {
      blockStack.push("if");
      emitter.emit(
        `if (${normalizeExpression(match[1], {
          language: "pseudocode",
          context: "condition"
        })}) {`,
        sourceLine
      );
      continue;
    }

    match = trimmed.match(/^while\s+(.+?)\s+do$/i);
    if (match) {
      blockStack.push("while");
      emitter.emit(
        `while (${normalizeExpression(match[1], {
          language: "pseudocode",
          context: "condition"
        })}) {`,
        sourceLine
      );
      continue;
    }

    match = trimmed.match(
      /^for\s+([a-zA-Z_]\w*)\s*=\s*(.+?)\s+to\s+(.+?)(?:\s+step\s+(.+))?$/i
    );
    if (match) {
      blockStack.push("for");
      emitter.emit(
        buildForRange(match[1], match[2], match[3], match[4] ?? "1", state, true),
        sourceLine
      );
      continue;
    }

    match =
      trimmed.match(
        /^declare\s+([a-zA-Z_]\w*(?:\s*,\s*[a-zA-Z_]\w*)*)\s+as\s+([a-zA-Z:]+)(?:\s*=\s*(.+))?$/i
      ) ??
      trimmed.match(
        /^declare\s+([a-zA-Z_]\w*(?:\s*,\s*[a-zA-Z_]\w*)*)\s*:\s*([a-zA-Z:]+)(?:\s*=\s*(.+))?$/i
      );
    if (match) {
      emitDeclaration(
        emitter,
        match[1].split(",").map((name) => name.trim()),
        match[2],
        match[3] ?? null,
        sourceLine,
        state
      );
      continue;
    }

    match = trimmed.match(/^output\s+(.+)$/i) ?? trimmed.match(/^print\s+(.+)$/i);
    if (match) {
      emitter.emit(
        `print(${normalizeExpression(match[1], { language: "pseudocode" })});`,
        sourceLine
      );
      continue;
    }

    match = trimmed.match(/^set\s+([a-zA-Z_]\w*)\s*(?:<-|=)\s*(.+)$/i);
    if (match) {
      emitter.emit(buildAssignment(match[1], match[2], state), sourceLine);
      continue;
    }

    match = trimmed.match(/^([a-zA-Z_]\w*)\s*(?:<-|=)\s*(.+)$/);
    if (match) {
      emitter.emit(buildAssignment(match[1], match[2], state), sourceLine);
      continue;
    }

    throw new CompilerError("translation", `Unsupported pseudocode syntax: ${trimmed}`, {
      line: sourceLine,
      column: 1
    });
  }

  if (blockStack.length > 0) {
    throw new CompilerError("translation", "Unclosed pseudocode block.", null);
  }

  return {
    ...emitter.result(),
    notes: [
      "Normalized algorithm-style pseudocode into the FlowLang compiler core."
    ]
  };
}

function normalizeBraceLanguage(source, language) {
  const state = { language, symbols: new Map() };
  const emitter = createEmitter();
  /** @type {Array<"control" | "wrapper">} */
  const blockStack = [];
  const lines = source.split("\n");

  for (let index = 0; index < lines.length; index += 1) {
    const sourceLine = index + 1;
    let trimmed = stripLineComment(lines[index], "//").trim();

    if (!trimmed || /^(#include\b|using\s+namespace\b|package\b|import\b)/.test(trimmed)) {
      continue;
    }

    if (/^return\b/.test(trimmed)) {
      continue;
    }

    while (trimmed.startsWith("}")) {
      const block = blockStack.pop();
      if (block === "control") {
        emitter.emit("}", sourceLine);
      }
      trimmed = trimmed.slice(1).trim();
      if (trimmed.startsWith(";")) {
        trimmed = trimmed.slice(1).trim();
      }
    }

    if (!trimmed) {
      continue;
    }

    let match =
      trimmed.match(/^else\s+if\s*\((.*)\)\s*\{?$/) ??
      trimmed.match(/^elseif\s*\((.*)\)\s*\{?$/);
    if (match) {
      emitter.emit(
        `else if (${normalizeExpression(match[1], {
          language,
          context: "condition"
        })}) {`,
        sourceLine
      );
      blockStack.push("control");
      continue;
    }

    if (/^else\s*\{?$/.test(trimmed)) {
      emitter.emit("else {", sourceLine);
      blockStack.push("control");
      continue;
    }

    match = trimmed.match(/^if\s*\((.*)\)\s*\{?$/);
    if (match) {
      emitter.emit(
        `if (${normalizeExpression(match[1], {
          language,
          context: "condition"
        })}) {`,
        sourceLine
      );
      blockStack.push("control");
      continue;
    }

    match = trimmed.match(/^while\s*\((.*)\)\s*\{?$/);
    if (match) {
      emitter.emit(
        `while (${normalizeExpression(match[1], {
          language,
          context: "condition"
        })}) {`,
        sourceLine
      );
      blockStack.push("control");
      continue;
    }

    const normalizedFor = normalizeBraceFor(trimmed, language, state);
    if (normalizedFor) {
      emitter.emit(normalizedFor, sourceLine);
      blockStack.push("control");
      continue;
    }

    if (/^(?:public|private|protected|static|final|class|interface|enum)\b.*\{$/.test(trimmed)) {
      blockStack.push("wrapper");
      continue;
    }

    if (
      /^(?:int|void|float|double|bool|boolean|String|string|char)\s+[a-zA-Z_]\w*\s*\([^)]*\)\s*\{$/.test(
        trimmed
      )
    ) {
      blockStack.push("wrapper");
      continue;
    }

    match = trimmed.match(
      /^(?:const\s+|final\s+)?(?:unsigned\s+)?(?:long\s+|short\s+)?(int|float|double|bool|boolean|string|String|std::string|char)\s+([a-zA-Z_]\w*)\s*(?:=\s*(.+))?;$/
    );
    if (match) {
      emitDeclaration(
        emitter,
        [match[2]],
        match[1],
        match[3] ?? null,
        sourceLine,
        state
      );
      continue;
    }

    match = trimmed.match(/^(?:std::)?cout\s*<<(.*);$/);
    if (match) {
      const parts = splitOutsideStrings(match[1], "<<")
        .map((part) => part.trim())
        .filter((part) => part && part !== "endl" && part !== "std::endl");

      for (const part of parts) {
        emitter.emit(
          `print(${normalizeExpression(part, { language })});`,
          sourceLine
        );
      }
      continue;
    }

    match = trimmed.match(/^printf\s*\((.*)\)\s*;$/);
    if (match) {
      const argumentsList = splitOutsideStrings(match[1], ",");
      const printable = argumentsList.length > 1
        ? argumentsList.slice(1)
        : argumentsList;

      for (const part of printable) {
        emitter.emit(
          `print(${normalizeExpression(part, { language })});`,
          sourceLine
        );
      }
      continue;
    }

    match = trimmed.match(/^System\.out\.print(?:ln)?\((.*)\)\s*;$/);
    if (match) {
      emitter.emit(
        `print(${normalizeExpression(match[1], { language })});`,
        sourceLine
      );
      continue;
    }

    match = trimmed.match(/^([a-zA-Z_]\w*)\s*(\+\+|--)$/);
    if (match) {
      emitter.emit(
        `${match[1]} = ${match[1]} ${match[2] === "--" ? "-" : "+"} 1;`,
        sourceLine
      );
      continue;
    }

    match = trimmed.match(/^([a-zA-Z_]\w*)\s*([+\-*/])=\s*(.+);$/);
    if (match) {
      emitter.emit(
        `${match[1]} = ${match[1]} ${match[2]} ${normalizeExpression(match[3], {
          language
        })};`,
        sourceLine
      );
      continue;
    }

    match = trimmed.match(/^([a-zA-Z_]\w*)\s*=\s*(.+);$/);
    if (match) {
      emitter.emit(buildAssignment(match[1], match[2], state), sourceLine);
      continue;
    }

    throw new CompilerError(
      "translation",
      `Unsupported ${language === "java" ? "Java" : "C/C++"} syntax: ${trimmed}`,
      { line: sourceLine, column: 1 }
    );
  }

  return {
    ...emitter.result(),
    notes: [
      `Normalized ${language === "java" ? "Java" : "C/C++"} subset into the FlowLang compiler core.`
    ]
  };
}

function normalizePython(source) {
  const state = { language: "python", symbols: new Map() };
  const emitter = createEmitter();
  const indentStack = [0];
  let pendingIndent = null;
  const lines = source.split("\n");

  for (let index = 0; index < lines.length; index += 1) {
    const sourceLine = index + 1;
    const rawLine = stripLineComment(lines[index], "#");
    const trimmed = rawLine.trim();
    if (!trimmed) {
      continue;
    }

    const indent = rawLine.match(/^\s*/)?.[0].replace(/\t/g, "    ").length ?? 0;

    if (pendingIndent !== null) {
      if (indent <= pendingIndent) {
        throw new CompilerError(
          "translation",
          "Expected an indented block after Python control statement.",
          { line: sourceLine, column: 1 }
        );
      }
      indentStack.push(indent);
      pendingIndent = null;
    } else if (indent > indentStack[indentStack.length - 1]) {
      throw new CompilerError(
        "translation",
        "Unexpected indentation in Python input.",
        { line: sourceLine, column: 1 }
      );
    }

    while (indent < indentStack[indentStack.length - 1]) {
      indentStack.pop();
      emitter.emit("}", sourceLine);
    }

    let match = trimmed.match(/^if\s+(.+):$/);
    if (match) {
      emitter.emit(
        `if (${normalizeExpression(match[1], {
          language: "python",
          context: "condition"
        })}) {`,
        sourceLine
      );
      pendingIndent = indent;
      continue;
    }

    match = trimmed.match(/^elif\s+(.+):$/);
    if (match) {
      emitter.emit(
        `else if (${normalizeExpression(match[1], {
          language: "python",
          context: "condition"
        })}) {`,
        sourceLine
      );
      pendingIndent = indent;
      continue;
    }

    if (trimmed === "else:") {
      emitter.emit("else {", sourceLine);
      pendingIndent = indent;
      continue;
    }

    match = trimmed.match(/^while\s+(.+):$/);
    if (match) {
      emitter.emit(
        `while (${normalizeExpression(match[1], {
          language: "python",
          context: "condition"
        })}) {`,
        sourceLine
      );
      pendingIndent = indent;
      continue;
    }

    const normalizedFor = normalizePythonFor(trimmed, state);
    if (normalizedFor) {
      emitter.emit(normalizedFor, sourceLine);
      pendingIndent = indent;
      continue;
    }

    match = trimmed.match(/^print\((.*)\)$/);
    if (match) {
      emitter.emit(
        `print(${normalizeExpression(match[1], { language: "python" })});`,
        sourceLine
      );
      continue;
    }

    match = trimmed.match(/^([a-zA-Z_]\w*)\s*=\s*(.+)$/);
    if (match) {
      emitter.emit(buildAssignment(match[1], match[2], state), sourceLine);
      continue;
    }

    throw new CompilerError("translation", `Unsupported Python syntax: ${trimmed}`, {
      line: sourceLine,
      column: 1
    });
  }

  if (pendingIndent !== null) {
    throw new CompilerError("translation", "Unclosed Python control block.", null);
  }

  while (indentStack.length > 1) {
    indentStack.pop();
    emitter.emit("}", lines.length || 1);
  }

  return {
    ...emitter.result(),
    notes: [
      "Normalized Python subset into the FlowLang compiler core."
    ]
  };
}

export function getLanguageDefinition(languageId) {
  return (
    SUPPORTED_LANGUAGES.find((language) => language.id === languageId) ??
    SUPPORTED_LANGUAGES[0]
  );
}

export function mapLocationToSource(location, lineMap) {
  const normalized = normalizeLocation(location);

  return {
    line: lineMap[normalized.line] ?? normalized.line,
    column: normalized.column,
    endLine: lineMap[normalized.endLine] ?? normalized.endLine,
    endColumn: normalized.endColumn
  };
}

export function normalizeSource(source, languageId = "flowlang") {
  const language = getLanguageDefinition(languageId).id;
  const unixSource = source.replace(/\r\n?/g, "\n");

  if (language === "flowlang") {
    return {
      normalizedSource: unixSource,
      lineMap: buildIdentityLineMap(unixSource),
      notes: ["Compiled FlowLang source directly."]
    };
  }

  if (language === "pseudocode") {
    return normalizePseudocode(unixSource);
  }

  if (language === "python") {
    return normalizePython(unixSource);
  }

  if (language === "cpp" || language === "java") {
    return normalizeBraceLanguage(unixSource, language);
  }

  throw new CompilerError("translation", `Unsupported language "${languageId}".`, null);
}
