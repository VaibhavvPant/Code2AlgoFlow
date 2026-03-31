function escapeLabel(text) {
  return String(text).replace(/"/g, "'").replace(/\n/g, " ");
}

export class FlowchartBuilder {
  constructor() {
    this.nodeCounter = 0;
    this.nodes = [];
    this.edges = [];
  }

  /**
   * @param {any} program
   */
  build(program) {
    const start = this.addNode("terminator", "Start");
    const end = this.addNode("terminator", "End");
    const graph = this.buildStatements(program.statements);

    if (graph.entry) {
      this.addEdge(start, graph.entry);
      this.connectExits(graph.exits, end);
    } else {
      this.addEdge(start, end);
    }

    return {
      nodes: this.nodes,
      edges: this.edges,
      mermaid: this.toMermaid()
    };
  }

  buildStatements(statements) {
    let entry = null;
    let exits = [];

    for (const statement of statements) {
      const fragment = this.buildStatement(statement);
      if (!fragment.entry) {
        continue;
      }

      if (!entry) {
        entry = fragment.entry;
      } else {
        this.connectExits(exits, fragment.entry);
      }

      exits = fragment.exits;
    }

    return { entry, exits };
  }

  buildStatement(statement) {
    switch (statement.kind) {
      case "VariableDeclaration":
        return this.simpleProcess(this.variableDeclarationText(statement));
      case "AssignmentStatement":
        return this.simpleProcess(`${statement.name} = ${this.expressionToText(statement.value)}`);
      case "PrintStatement":
        return this.simpleProcess(`print(${this.expressionToText(statement.expression)})`, "io");
      case "BlockStatement":
        return this.buildStatements(statement.statements);
      case "IfStatement":
        return this.buildIf(statement);
      case "WhileStatement":
        return this.buildWhile(statement);
      case "ForStatement":
        return this.buildFor(statement);
      default:
        return this.simpleProcess(statement.kind);
    }
  }

  buildIf(statement) {
    const decision = this.addNode("decision", this.expressionToText(statement.condition));
    const thenFragment = this.buildStatement(statement.thenBranch);
    const exits = [];

    if (thenFragment.entry) {
      this.addEdge(decision, thenFragment.entry, "Yes");
      exits.push(...thenFragment.exits);
    } else {
      exits.push({ id: decision, label: "Yes" });
    }

    if (statement.elseBranch) {
      const elseFragment = this.buildStatement(statement.elseBranch);
      if (elseFragment.entry) {
        this.addEdge(decision, elseFragment.entry, "No");
        exits.push(...elseFragment.exits);
      } else {
        exits.push({ id: decision, label: "No" });
      }
    } else {
      exits.push({ id: decision, label: "No" });
    }

    return {
      entry: decision,
      exits
    };
  }

  buildWhile(statement) {
    const decision = this.addNode("decision", this.expressionToText(statement.condition));
    const bodyFragment = this.buildStatement(statement.body);

    if (bodyFragment.entry) {
      this.addEdge(decision, bodyFragment.entry, "Yes");
      this.connectExits(bodyFragment.exits, decision);
    } else {
      this.addEdge(decision, decision, "Yes");
    }

    return {
      entry: decision,
      exits: [{ id: decision, label: "No" }]
    };
  }

  buildFor(statement) {
    const initializerFragment = statement.initializer
      ? this.buildStatement(statement.initializer)
      : { entry: null, exits: [] };
    const decision = this.addNode(
      "decision",
      statement.condition ? this.expressionToText(statement.condition) : "true"
    );
    const bodyFragment = this.buildStatement(statement.body);
    const incrementFragment = statement.increment
      ? this.buildStatement(statement.increment)
      : { entry: null, exits: [] };

    if (initializerFragment.entry) {
      this.connectExits(initializerFragment.exits, decision);
    }

    if (bodyFragment.entry) {
      this.addEdge(decision, bodyFragment.entry, "Yes");
      if (incrementFragment.entry) {
        this.connectExits(bodyFragment.exits, incrementFragment.entry);
        this.connectExits(incrementFragment.exits, decision);
      } else {
        this.connectExits(bodyFragment.exits, decision);
      }
    } else if (incrementFragment.entry) {
      this.addEdge(decision, incrementFragment.entry, "Yes");
      this.connectExits(incrementFragment.exits, decision);
    } else {
      this.addEdge(decision, decision, "Yes");
    }

    return {
      entry: initializerFragment.entry || decision,
      exits: [{ id: decision, label: "No" }]
    };
  }

  simpleProcess(label, kind = "process") {
    const id = this.addNode(kind, label);
    return {
      entry: id,
      exits: [{ id, label: null }]
    };
  }

  variableDeclarationText(statement) {
    if (!statement.initializer) {
      return `let ${statement.name}: ${statement.declaredType}`;
    }

    return `let ${statement.name}: ${statement.declaredType} = ${this.expressionToText(statement.initializer)}`;
  }

  expressionToText(expression) {
    switch (expression.kind) {
      case "Literal":
        return typeof expression.value === "string"
          ? `"${expression.value}"`
          : String(expression.value);
      case "Identifier":
        return expression.name;
      case "GroupingExpression":
        return `(${this.expressionToText(expression.expression)})`;
      case "UnaryExpression":
        return `${this.operatorText(expression.operator)}${this.expressionToText(expression.argument)}`;
      case "BinaryExpression":
        return `${this.expressionToText(expression.left)} ${this.operatorText(expression.operator)} ${this.expressionToText(expression.right)}`;
      default:
        return expression.kind;
    }
  }

  operatorText(operator) {
    const map = {
      PLUS: "+",
      MINUS: "-",
      STAR: "*",
      SLASH: "/",
      PERCENT: "%",
      BANG: "!",
      BANG_EQUAL: "!=",
      EQUAL_EQUAL: "==",
      GREATER: ">",
      GREATER_EQUAL: ">=",
      LESS: "<",
      LESS_EQUAL: "<=",
      AND: "&&",
      OR: "||"
    };

    return map[operator] ?? operator;
  }

  addNode(kind, label) {
    this.nodeCounter += 1;
    const id = `N${this.nodeCounter}`;
    this.nodes.push({ id, kind, label });
    return id;
  }

  /**
   * @param {Array<{ id: string, label: string | null }>} exits
   * @param {string} target
   */
  connectExits(exits, target) {
    for (const exit of exits) {
      this.addEdge(exit.id, target, exit.label ?? undefined);
    }
  }

  addEdge(from, to, label) {
    this.edges.push({ from, to, label: label ?? null });
  }

  toMermaid() {
    const nodeLines = this.nodes.map((node) => this.formatNode(node));
    const edgeLines = this.edges.map((edge) => {
      return edge.label
        ? `${edge.from} -- ${edge.label} --> ${edge.to}`
        : `${edge.from} --> ${edge.to}`;
    });

    return ["flowchart TD", ...nodeLines, ...edgeLines].join("\n");
  }

  formatNode(node) {
    const label = escapeLabel(node.label);

    switch (node.kind) {
      case "terminator":
        return `${node.id}(["${label}"])`;
      case "decision":
        return `${node.id}{"${label}"}`;
      case "io":
        return `${node.id}["Output: ${label}"]`;
      default:
        return `${node.id}["${label}"]`;
    }
  }
}

/**
 * @param {any} program
 */
export function buildFlowchart(program) {
  return new FlowchartBuilder().build(program);
}
