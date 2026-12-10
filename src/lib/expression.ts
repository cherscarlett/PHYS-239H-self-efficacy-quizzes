type Operator = "+" | "-" | "*" | "/" | "^";

export type Expression =
  | { type: "number"; value: number }
  | { type: "symbol"; name: string }
  | { type: "negate"; operand: Expression }
  | { type: "binary"; operator: Operator; left: Expression; right: Expression }
  | { type: "call"; name: string; argument: Expression };

type Token =
  | { type: "number"; value: number }
  | { type: "name"; name: string }
  | { type: "operator"; value: string };

const FUNCTIONS = new Map<string, (value: number) => number>([
  ["sqrt", Math.sqrt],
  ["sin", Math.sin],
  ["cos", Math.cos],
  ["tan", Math.tan],
]);
const CONSTANTS = new Map<string, number>([["pi", Math.PI]]);
const GREEK: Record<string, string> = {
  "α": "alpha", "β": "beta", "γ": "gamma", "δ": "delta", "Δ": "Delta", "ε": "epsilon", "η": "eta",
  "θ": "theta", "κ": "kappa", "λ": "lambda", "μ": "mu", "ν": "nu", "π": "pi", "ρ": "rho", "σ": "sigma",
  "τ": "tau", "φ": "phi", "Φ": "Phi", "ω": "omega",
};
const GREEK_PATTERN = new RegExp(`([${Object.keys(GREEK).join("")}])(_?\\d+)?`, "g");
const LATEX_ALIASES = new Map([["varepsilon", "epsilon"], ["varphi", "phi"], ["vartheta", "theta"]]);
const SUBSCRIPT_DIGITS = "₀₁₂₃₄₅₆₇₈₉";
const LATEX_NAMES = new Set([...Object.values(GREEK), ...FUNCTIONS.keys()]);
const LATEX_OPERATORS = new Map([["cdot", "*"], ["times", "*"], ["ast", "*"], ["div", "/"]]);
const LATEX_SPACES = new Set([",", ";", ":", "!", " ", "quad", "qquad"]);
const LATEX_DELIMITERS = new Set(["left", "right", "mleft", "mright", "bigl", "bigr", "Bigl", "Bigr"]);
const OPENING_DELIMITERS = new Set(["(", "[", "{", "lbrace", "lbrack"]);
const CLOSING_DELIMITERS = new Set([")", "]", "}", "rbrace", "rbrack"]);
const SAMPLE_VALUES = [1.37, 0.82, 2.19, 1.64, 0.53, 2.71, 1.18, 0.97, 2.43, 1.89, 0.66, 1.52, 2.06, 0.74, 1.29, 2.58, 0.91];

function normalize(text: string): string {
  return text
    .replace(/[₀-₉]+/g, (digits) => `_${[...digits].map((digit) => SUBSCRIPT_DIGITS.indexOf(digit)).join("")}`)
    .replace(GREEK_PATTERN, (_match, letter: string, subscript = "") =>
      ` ${GREEK[letter]}${subscript} `)
    .replace(/[·×]/g, "*")
    .replace(/−/g, "-")
    .replace(/²/g, "^2")
    .replace(/³/g, "^3")
    .replace(/√/g, " sqrt");
}

function split(word: string, vocabulary: string[]): string[] {
  const names = [...vocabulary.map((name) => name.replace(/_.*$/, "")), ...FUNCTIONS.keys(), ...CONSTANTS.keys()];
  const best: string[][] = [[]];
  for (let start = 0; start < word.length; start += 1) {
    const before = best[start];
    if (!before) continue;
    for (const name of [...names, word[start]]) {
      const end = start + name.length;
      if (name && word.startsWith(name, start) && (!best[end] || best[end].length > before.length + 1)) {
        best[end] = [...before, name];
      }
    }
  }
  return best[word.length];
}

function tokenize(text: string, vocabulary?: string[]): Token[] | null {
  const source = normalize(text);
  const tokens: Token[] = [];
  let index = 0;
  while (index < source.length) {
    const rest = source.slice(index);
    const space = /^\s+/.exec(rest);
    const number = /^(\d+\.?\d*|\.\d+)/.exec(rest);
    const word = /^([A-Za-z]+)(?:_?(\d+)|_(perp|[A-Za-z]))?/.exec(rest);
    if (space) {
      index += space[0].length;
    } else if (number) {
      tokens.push({ type: "number", value: Number(number[0]) });
      index += number[0].length;
    } else if (word) {
      const names = vocabulary ? split(word[1], vocabulary) : [word[1]];
      const subscript = word[2] ?? word[3];
      if (subscript !== undefined) names[names.length - 1] += `_${subscript}`;
      for (const name of names) tokens.push({ type: "name", name });
      index += word[0].length;
    } else if ("+-*/^()".includes(rest[0])) {
      tokens.push({ type: "operator", value: rest[0] });
      index += 1;
    } else {
      return null;
    }
  }
  return tokens;
}

function binary(operator: Operator, left: Expression, right: Expression | null): Expression | null {
  return right && { type: "binary", operator, left, right };
}

function parseTokens(tokens: Token[]): Expression | null {
  let position = 0;

  const accept = (value: string) => {
    const token = tokens[position];
    if (token?.type !== "operator" || token.value !== value) return false;
    position += 1;
    return true;
  };

  const startsFactor = () => {
    const token = tokens[position];
    return token !== undefined && (token.type !== "operator" || token.value === "(");
  };

  const sum = (): Expression | null => {
    let left = product();
    while (left) {
      if (accept("+")) left = binary("+", left, product());
      else if (accept("-")) left = binary("-", left, product());
      else break;
    }
    return left;
  };

  const product = (): Expression | null => {
    let left = signed();
    while (left) {
      if (accept("*")) left = binary("*", left, signed());
      else if (accept("/")) left = binary("/", left, signed());
      else if (startsFactor()) left = binary("*", left, power());
      else break;
    }
    return left;
  };

  const signed = (): Expression | null => {
    if (accept("-")) {
      const operand = signed();
      return operand && { type: "negate", operand };
    }
    if (accept("+")) return signed();
    return power();
  };

  const power = (): Expression | null => {
    const base = atom();
    return base && accept("^") ? binary("^", base, signed()) : base;
  };

  const atom = (): Expression | null => {
    const token = tokens[position];
    if (token?.type === "number") {
      position += 1;
      return { type: "number", value: token.value };
    }
    if (token?.type === "name") {
      position += 1;
      if (!FUNCTIONS.has(token.name)) return { type: "symbol", name: token.name };
      if (accept("(")) {
        const argument = sum();
        return argument && accept(")") ? { type: "call", name: token.name, argument } : null;
      }
      const argument = power();
      return argument && { type: "call", name: token.name, argument };
    }
    if (accept("(")) {
      const inner = sum();
      return inner && accept(")") ? inner : null;
    }
    return null;
  };

  const tree = sum();
  return tree && position === tokens.length ? tree : null;
}

function evaluate(expression: Expression, values: Map<string, number>): number {
  switch (expression.type) {
    case "number":
      return expression.value;
    case "symbol":
      return CONSTANTS.get(expression.name) ?? values.get(expression.name) ?? Number.NaN;
    case "negate":
      return -evaluate(expression.operand, values);
    case "call":
      return (FUNCTIONS.get(expression.name) ?? (() => Number.NaN))(evaluate(expression.argument, values));
    case "binary": {
      const left = evaluate(expression.left, values);
      const right = evaluate(expression.right, values);
      if (expression.operator === "+") return left + right;
      if (expression.operator === "-") return left - right;
      if (expression.operator === "*") return left * right;
      if (expression.operator === "/") return left / right;
      return left ** right;
    }
  }
}

function latexToText(latex: string): string | null {
  let index = 0;

  const readCommand = (): string | null => {
    const match = /^\\([A-Za-z]+|.)/.exec(latex.slice(index));
    if (!match) return null;
    index += match[0].length;
    return match[1];
  };

  const argument = (): string | null => {
    while (latex[index] === " ") index += 1;
    if (latex[index] !== "{") return index < latex.length ? item() : null;
    index += 1;
    const inner = sequence("}");
    if (inner === null || latex[index] !== "}") return null;
    index += 1;
    return inner;
  };

  const command = (): string | null => {
    const name = readCommand();
    if (name === null) return null;
    if (name === "frac" || name === "dfrac" || name === "tfrac") {
      const numerator = argument();
      const denominator = numerator === null ? null : argument();
      return denominator === null ? null : `((${numerator})/(${denominator}))`;
    }
    if (name === "sqrt") {
      let root: string | null = null;
      if (latex[index] === "[") {
        index += 1;
        root = sequence("]");
        if (root === null || latex[index] !== "]") return null;
        index += 1;
      }
      const radicand = argument();
      if (radicand === null) return null;
      return root === null ? ` sqrt(${radicand})` : `((${radicand})^(1/(${root})))`;
    }
    if (LATEX_DELIMITERS.has(name)) {
      const delimiter = latex[index] === "\\" ? readCommand() : latex[index++];
      if (delimiter === null || delimiter === undefined) return null;
      if (OPENING_DELIMITERS.has(delimiter)) return "(";
      if (CLOSING_DELIMITERS.has(delimiter)) return ")";
      return delimiter === "." ? "" : null;
    }
    if (LATEX_NAMES.has(name) || name === "perp") return ` ${name}`;
    if (LATEX_ALIASES.has(name)) return ` ${LATEX_ALIASES.get(name)}`;
    if (LATEX_SPACES.has(name)) return " ";
    return LATEX_OPERATORS.get(name) ?? null;
  };

  const item = (): string | null => {
    const char = latex[index];
    if (char === "\\") return command();
    if (char === "{") {
      const inner = argument();
      return inner === null ? null : `(${inner})`;
    }
    index += 1;
    if (char === "^") {
      const exponent = argument();
      return exponent === null ? null : `^(${exponent})`;
    }
    if (char === "_") {
      const subscript = argument();
      return subscript === null ? null : `_${subscript.trim()}`;
    }
    if (char === "[") return "(";
    if (char === "]") return ")";
    return char;
  };

  const sequence = (end?: string): string | null => {
    let text = "";
    while (index < latex.length && latex[index] !== end) {
      if (latex[index] === "}") return null;
      const piece = item();
      if (piece === null) return null;
      text += piece;
    }
    return text;
  };

  const text = sequence();
  return text !== null && index === latex.length ? text : null;
}

export function parseExpression(text: string, vocabulary?: string[]): Expression | null {
  const tokens = tokenize(text, vocabulary);
  return tokens && tokens.length > 0 ? parseTokens(tokens) : null;
}

export function parseLatexExpression(latex: string, vocabulary: string[] = []): Expression | null {
  const text = latexToText(latex);
  return text === null ? null : parseExpression(text, [...vocabulary, ...LATEX_NAMES]);
}

export function parseAnswerExpression(text: string): Expression | null {
  const sides = text.split("=");
  if (sides.length > 2) return null;
  const expression = sides[sides.length - 1];
  return parseLatexExpression(expression) ?? parseExpression(expression);
}

export function expressionSymbols(expression: Expression): string[] {
  if (expression.type === "symbol") return CONSTANTS.has(expression.name) ? [] : [expression.name];
  if (expression.type === "negate") return expressionSymbols(expression.operand);
  if (expression.type === "call") return expressionSymbols(expression.argument);
  if (expression.type === "binary") return [...expressionSymbols(expression.left), ...expressionSymbols(expression.right)];
  return [];
}

export function equivalent(first: Expression, second: Expression): boolean {
  const names = [...new Set([...expressionSymbols(first), ...expressionSymbols(second)])].sort();
  let compared = 0;
  for (let sample = 0; sample < 6; sample += 1) {
    const values = new Map(names.map((name, index): [string, number] =>
      [name, SAMPLE_VALUES[(5 * sample + 3 * index) % SAMPLE_VALUES.length]]));
    const expected = evaluate(first, values);
    const actual = evaluate(second, values);
    if (!Number.isFinite(expected)) continue;
    if (!Number.isFinite(actual) ||
        Math.abs(expected - actual) > 1e-9 * Math.max(1, Math.abs(expected), Math.abs(actual))) return false;
    compared += 1;
  }
  return compared > 0;
}
