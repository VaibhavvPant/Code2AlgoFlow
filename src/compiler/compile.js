import { analyzeProgram } from "./semantic.js";
import { generateAlgorithm } from "./algorithm.js";
import { buildFlowchart } from "./flowchart.js";
import { toDiagnostic } from "./errors.js";
import { lexSource } from "./lexer.js";
import {
  getLanguageDefinition,
  mapLocationToSource,
  normalizeSource
} from "./normalize.js";
import { parseTokens } from "./parser.js";

/**
 * @param {string} source
 * @param {{ language?: string }} [options]
 */
export function compileSource(source, options = {}) {
  const inputLanguage = getLanguageDefinition(options.language).id;
  /** @type {Array<any>} */
  let tokens = [];
  let ast = null;
  let flowchart = null;
  let algorithm = "";
  /** @type {Array<any>} */
  let symbolTable = [];
  /** @type {Array<any>} */
  const diagnostics = [];
  let normalizedSource = source;
  /** @type {number[]} */
  let lineMap = [0];

  try {
    const normalized = normalizeSource(source, inputLanguage);
    normalizedSource = normalized.normalizedSource;
    lineMap = normalized.lineMap;

    for (const note of normalized.notes) {
      diagnostics.push({
        stage: "translation",
        severity: "info",
        message: note,
        location: null
      });
    }
  } catch (error) {
    diagnostics.push(toDiagnostic(error));
    return {
      success: false,
      inputLanguage,
      normalizedSource,
      tokens,
      ast,
      symbolTable,
      algorithm,
      flowchart,
      diagnostics
    };
  }

  try {
    tokens = lexSource(normalizedSource);
  } catch (error) {
    const diagnostic = toDiagnostic(error);
    diagnostics.push({
      ...diagnostic,
      location: mapLocationToSource(diagnostic.location, lineMap)
    });
    return {
      success: false,
      inputLanguage,
      normalizedSource,
      tokens,
      ast,
      symbolTable,
      algorithm,
      flowchart,
      diagnostics
    };
  }

  try {
    ast = parseTokens(tokens);
  } catch (error) {
    const diagnostic = toDiagnostic(error);
    diagnostics.push({
      ...diagnostic,
      location: mapLocationToSource(diagnostic.location, lineMap)
    });
    return {
      success: false,
      inputLanguage,
      normalizedSource,
      tokens,
      ast,
      symbolTable,
      algorithm,
      flowchart,
      diagnostics
    };
  }

  const semantic = analyzeProgram(ast);
  symbolTable = semantic.symbolTable;
  diagnostics.push(
    ...semantic.diagnostics.map((diagnostic) => ({
      ...diagnostic,
      location: mapLocationToSource(diagnostic.location, lineMap)
    }))
  );
  algorithm = generateAlgorithm(ast);
  flowchart = buildFlowchart(ast);

  const success = diagnostics.every((diagnostic) => diagnostic.severity !== "error");
  if (success) {
    diagnostics.push({
      stage: "compiler",
      severity: "success",
      message: "Compilation succeeded. Algorithm and flowchart outputs generated cleanly.",
      location: null
    });
  }

  return {
    success,
    inputLanguage,
    normalizedSource,
    tokens,
    ast,
    symbolTable,
    algorithm,
    flowchart,
    diagnostics
  };
}
