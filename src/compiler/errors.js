export class CompilerError extends Error {
  /**
   * @param {string} stage
   * @param {string} message
   * @param {{ line?: number, column?: number, endLine?: number, endColumn?: number } | null} [location]
   */
  constructor(stage, message, location = null) {
    super(message);
    this.name = "CompilerError";
    this.stage = stage;
    this.location = location;
  }
}

/**
 * @param {{ line?: number, column?: number, endLine?: number, endColumn?: number } | null | undefined} location
 */
export function normalizeLocation(location) {
  if (!location) {
    return {
      line: 1,
      column: 1,
      endLine: 1,
      endColumn: 1
    };
  }

  return {
    line: location.line ?? 1,
    column: location.column ?? 1,
    endLine: location.endLine ?? location.line ?? 1,
    endColumn: location.endColumn ?? location.column ?? 1
  };
}

/**
 * @param {{ line: number, column: number, endLine: number, endColumn: number }} start
 * @param {{ line: number, column: number, endLine: number, endColumn: number }} end
 */
export function mergeLocations(start, end) {
  return {
    line: start.line,
    column: start.column,
    endLine: end.endLine,
    endColumn: end.endColumn
  };
}

/**
 * @param {unknown} error
 */
export function toDiagnostic(error) {
  if (error instanceof CompilerError) {
    return {
      stage: error.stage,
      severity: "error",
      message: error.message,
      location: normalizeLocation(error.location)
    };
  }

  return {
    stage: "compiler",
    severity: "error",
    message: error instanceof Error ? error.message : "Unknown compiler error",
    location: normalizeLocation(null)
  };
}
