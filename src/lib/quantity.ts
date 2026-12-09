export type Dimensions = Record<string, number>;
export type Quantity = { value: number; dimensions: Dimensions | null };

type Unit = { factor: number; dimensions: Dimensions };
type Token = { type: "name" | "number" | "sign" | "^" | "*" | "/" | "(" | ")"; text: string; spaced: boolean };

const ONE: Unit = { factor: 1, dimensions: {} };

const UNITS = new Map<string, Unit>([
  ["m", { factor: 1, dimensions: { m: 1 } }],
  ["cm", { factor: 1e-2, dimensions: { m: 1 } }],
  ["mm", { factor: 1e-3, dimensions: { m: 1 } }],
  ["km", { factor: 1e3, dimensions: { m: 1 } }],
  ["s", { factor: 1, dimensions: { s: 1 } }],
  ["min", { factor: 60, dimensions: { s: 1 } }],
  ["h", { factor: 3600, dimensions: { s: 1 } }],
  ["kg", { factor: 1, dimensions: { kg: 1 } }],
  ["g", { factor: 1e-3, dimensions: { kg: 1 } }],
  ["n", { factor: 1, dimensions: { kg: 1, m: 1, s: -2 } }],
  ["j", { factor: 1, dimensions: { kg: 1, m: 2, s: -2 } }],
  ["w", { factor: 1, dimensions: { kg: 1, m: 2, s: -3 } }],
  ["hz", { factor: 1, dimensions: { s: -1 } }],
  ["rad", { factor: 1, dimensions: { rad: 1 } }],
  ["deg", { factor: Math.PI / 180, dimensions: { rad: 1 } }],
  ["rev", { factor: 2 * Math.PI, dimensions: { rad: 1 } }],
  ["rpm", { factor: (2 * Math.PI) / 60, dimensions: { rad: 1, s: -1 } }],
]);

const NAMES = new Map<string, string>([
  ["meter", "m"], ["meters", "m"], ["metre", "m"], ["metres", "m"],
  ["centimeter", "cm"], ["centimeters", "cm"], ["centimetre", "cm"], ["centimetres", "cm"],
  ["millimeter", "mm"], ["millimeters", "mm"], ["millimetre", "mm"], ["millimetres", "mm"],
  ["kilometer", "km"], ["kilometers", "km"], ["kilometre", "km"], ["kilometres", "km"],
  ["sec", "s"], ["secs", "s"], ["second", "s"], ["seconds", "s"],
  ["mins", "min"], ["minute", "min"], ["minutes", "min"],
  ["hr", "h"], ["hrs", "h"], ["hour", "h"], ["hours", "h"],
  ["kgs", "kg"], ["kilogram", "kg"], ["kilograms", "kg"], ["gram", "g"], ["grams", "g"],
  ["newton", "n"], ["newtons", "n"], ["joule", "j"], ["joules", "j"], ["watt", "w"], ["watts", "w"],
  ["hertz", "hz"],
  ["rads", "rad"], ["radian", "rad"], ["radians", "rad"],
  ["degree", "deg"], ["degrees", "deg"],
  ["revs", "rev"], ["revolution", "rev"], ["revolutions", "rev"],
]);

const SUPERSCRIPTS: Record<string, string> = {
  "⁰": "0", "¹": "1", "²": "2", "³": "3", "⁴": "4", "⁵": "5", "⁶": "6", "⁷": "7", "⁸": "8", "⁹": "9",
  "⁻": "-", "⁺": "+",
};

const NUMBER = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/i;
const POWER_OF_TEN = /^\s*[*x]\s*10\s*\^\s*(?:\(\s*([+-]?\d+)\s*\)|([+-]?\d+))/i;

function readGroup(text: string, start: number): [string, number] {
  let index = start;
  while (text[index] === " ") index++;
  if (text[index] !== "{") return [text[index] ?? "", index + 1];
  let depth = 0;
  for (let end = index; end < text.length; end++) {
    if (text[end] === "{") depth++;
    if (text[end] === "}" && --depth === 0) return [text.slice(index + 1, end), end + 1];
  }
  return [text.slice(index + 1), text.length];
}

function replaceFractions(text: string): string {
  const match = /\\?[dt]?frac/.exec(text);
  if (!match) return text;
  const [numerator, afterNumerator] = readGroup(text, match.index + match[0].length);
  const [denominator, afterDenominator] = readGroup(text, afterNumerator);
  return replaceFractions(`${text.slice(0, match.index)}(${numerator})/(${denominator})${text.slice(afterDenominator)}`);
}

function normalize(text: string): string {
  const assigned = text.slice(text.lastIndexOf("=") + 1)
    .replace(/\\left|\\right|\\[bB]igg?[lr]?/g, "")
    .replace(/\^\s*\{?\s*\\circ\s*\}?|\\circ|\\degree/g, "°")
    .replace(/\\(?:cdot|times|ast)/g, "*")
    .replace(/\\[,;:! ]|~/g, " ")
    .replace(/\\(?:mathrm|textrm|text|mathit|operatorname|rm)\b/g, "");
  return replaceFractions(assigned)
    .replace(/\\/g, "")
    .replace(/[·⋅∙•×]/g, "*")
    .replace(/[−–—]/g, "-")
    .replace(/[⁺⁻]?[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (run) => `^${[...run].map((char) => SUPERSCRIPTS[char]).join("")}`)
    .replace(/°/g, " deg ")
    .replace(/[{[]/g, "(")
    .replace(/[}\]]/g, ")")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenize(text: string): Token[] | null {
  const tokens: Token[] = [];
  let spaced = false;
  for (let index = 0; index < text.length;) {
    const rest = text.slice(index);
    const name = /^\p{L}+/u.exec(rest);
    const digits = /^\d+/.exec(rest);
    const char = text[index];
    if (char === " ") {
      spaced = true;
      index++;
      continue;
    }
    if (name) tokens.push({ type: "name", text: name[0], spaced });
    else if (digits) tokens.push({ type: "number", text: digits[0], spaced });
    else if (char === "-" || char === "+") tokens.push({ type: "sign", text: char, spaced });
    else if ("^*/()".includes(char)) tokens.push({ type: char as Token["type"], text: char, spaced });
    else return null;
    index += name?.[0].length ?? digits?.[0].length ?? 1;
    spaced = false;
  }
  return tokens;
}

function unitNamed(name: string): Unit | undefined {
  const key = name.toLowerCase();
  return UNITS.get(key) ?? UNITS.get(NAMES.get(key) ?? "");
}

function segment(name: string): Unit[] | null {
  const key = name.toLowerCase();
  const best: (string[] | null)[] = Array.from({ length: key.length + 1 }, () => null);
  best[0] = [];
  for (let end = 1; end <= key.length; end++) {
    for (let start = 0; start < end; start++) {
      const previous = best[start];
      const piece = key.slice(start, end);
      const current = best[end];
      if (previous && UNITS.has(piece) && (!current || previous.length + 1 < current.length)) {
        best[end] = [...previous, piece];
      }
    }
  }
  return best[key.length]?.map((piece) => UNITS.get(piece) as Unit) ?? null;
}

function combine(first: Unit, second: Unit, sign: 1 | -1): Unit {
  const dimensions = { ...first.dimensions };
  for (const [key, power] of Object.entries(second.dimensions)) {
    dimensions[key] = (dimensions[key] ?? 0) + sign * power;
  }
  return { factor: sign === 1 ? first.factor * second.factor : first.factor / second.factor, dimensions };
}

function raise(unit: Unit, power: number): Unit {
  return {
    factor: unit.factor ** power,
    dimensions: Object.fromEntries(Object.entries(unit.dimensions).map(([key, value]) => [key, value * power])),
  };
}

function parseUnits(text: string): Unit | null {
  const tokens = tokenize(text);
  if (!tokens || tokens.length === 0) return null;
  let position = 0;
  const peek = (): Token | undefined => tokens[position];

  const signedInteger = (): number | null => {
    let sign = 1;
    const first = peek();
    if (first?.type === "sign") {
      sign = first.text === "-" ? -1 : 1;
      position++;
    }
    const token = peek();
    if (token?.type !== "number") return null;
    position++;
    return sign * Number(token.text);
  };

  const exponent = (): number | null => {
    if (peek()?.type !== "(") return signedInteger();
    position++;
    const value = signedInteger();
    if (value === null || peek()?.type !== ")") return null;
    position++;
    return value;
  };

  const withExponent = (unit: Unit): Unit | null => {
    const next = peek();
    if (next?.type === "^") {
      position++;
      const power = exponent();
      return power === null ? null : raise(unit, power);
    }
    if (next?.type === "number" && !next.spaced) {
      position++;
      return raise(unit, Number(next.text));
    }
    return unit;
  };

  const atom = (): Unit | null => {
    const token = peek();
    if (!token) return null;
    position++;
    if (token.type === "(") {
      const inner = expression();
      if (!inner || peek()?.type !== ")") return null;
      position++;
      return withExponent(inner);
    }
    if (token.type === "number") return token.text === "1" ? ONE : null;
    if (token.type !== "name") return null;
    const next = peek();
    const named = unitNamed(token.text);
    const units = next?.type === "^" || (next?.type === "number" && !next.spaced)
      ? segment(token.text) ?? (named ? [named] : null)
      : named ? [named] : segment(token.text);
    if (!units) return null;
    const last = withExponent(units[units.length - 1]);
    return last && units.slice(0, -1).reduce((total, unit) => combine(total, unit, 1), last);
  };

  const product = (): Unit | null => {
    let result = atom();
    while (result) {
      const next = peek();
      if (!next || next.type === "/" || next.type === ")") return result;
      if (next.type === "*") position++;
      const factor = atom();
      result = factor && combine(result, factor, 1);
    }
    return null;
  };

  const expression = (): Unit | null => {
    let result = product();
    while (result && peek()?.type === "/") {
      position++;
      const divisor = product();
      result = divisor && combine(result, divisor, -1);
    }
    return result;
  };

  const result = expression();
  return result && position === tokens.length ? result : null;
}

export function parseQuantity(text: string): Quantity | null {
  const normalized = normalize(text);
  const number = NUMBER.exec(normalized);
  if (!number) return null;
  let value = Number(number[0]);
  let rest = normalized.slice(number[0].length);
  const power = POWER_OF_TEN.exec(rest);
  if (power) {
    value *= 10 ** Number(power[1] ?? power[2]);
    rest = rest.slice(power[0].length);
  }
  if (!Number.isFinite(value)) return null;
  const unit = rest.trim() === "" ? ONE : parseUnits(rest.trim());
  return unit ? { value: value * unit.factor, dimensions: unit.dimensions } : { value, dimensions: null };
}

export function isRecognizedQuantity(text: string): boolean {
  return parseQuantity(text)?.dimensions != null;
}

function sameDimensions(first: Dimensions, second: Dimensions): boolean {
  const keys = new Set([...Object.keys(first), ...Object.keys(second)]);
  return [...keys].every((key) => (first[key] ?? 0) === (second[key] ?? 0));
}

export function sameQuantity(entry: Quantity | null, target: Quantity | null, tolerance: number): boolean {
  if (!entry?.dimensions || !target?.dimensions || !sameDimensions(entry.dimensions, target.dimensions)) return false;
  return entry.value === target.value ||
    Math.abs(entry.value - target.value) <= Math.max(tolerance, 1e-9) * Math.abs(target.value);
}

export function acceptsQuantity(entry: Quantity | null, answer: Quantity | null, tolerance: number): boolean {
  return sameQuantity(entry, answer, tolerance) ||
    (answer?.value === 0 && entry?.value === 0 && entry.dimensions !== null && sameDimensions(entry.dimensions, {}));
}
