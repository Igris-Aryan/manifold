// Manifold — expression parser and compiler.

const CONSTANTS = { pi: Math.PI, tau: Math.PI * 2, e: Math.E, phi: (1 + Math.sqrt(5)) / 2, inf: Infinity, infinity: Infinity };

const FUNCS = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan,
  asin: Math.asin, acos: Math.acos, atan: Math.atan, atan2: Math.atan2,
  sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh,
  exp: Math.exp, ln: Math.log, log: Math.log10,
  sqrt: Math.sqrt, cbrt: Math.cbrt, abs: Math.abs, sign: Math.sign,
  floor: Math.floor, ceil: Math.ceil, round: Math.round,
  min: Math.min, max: Math.max, hypot: Math.hypot, pow: Math.pow,
  mod: (a, b) => ((a % b) + b) % b,
  clamp: (x, a, b) => Math.min(Math.max(x, a), b),
  step: (edge, x) => (x < edge ? 0 : 1),
};

const FIXED_ARITY = { atan2: 2, pow: 2, mod: 2, clamp: 3, step: 2 };

function normalize(src) {
  return String(src)
    .replace(/π/g, "pi").replace(/τ/g, "tau")
    .replace(/[·×]/g, "*").replace(/÷/g, "/").replace(/−/g, "-")
    .replace(/√/g, "sqrt");
}

export function parse(source) {
  const src = normalize(source);
  const toks = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (c === " " || c === "\t" || c === "\n" || c === "\r") { i++; continue; }
    const rest = src.slice(i);
    const num = /^(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/.exec(rest);
    if (num) { toks.push({ k: "num", v: parseFloat(num[0]) }); i += num[0].length; continue; }
    const id = /^[A-Za-z_][A-Za-z0-9_]*/.exec(rest);
    if (id) { toks.push({ k: "id", v: id[0] }); i += id[0].length; continue; }
    if ("+-*/^%(),".includes(c)) { toks.push({ k: c, p: i }); i++; continue; }
    throw new Error("Unexpected character “" + c + "” at position " + (i + 1));
  }
  if (!toks.length) throw new Error("The equation is empty.");
  let pos = 0;
  const peek = () => toks[pos];
  const next = () => toks[pos++];
  const expect = (k) => {
    const t = toks[pos];
    if (!t || t.k !== k) throw new Error("Expected “" + k + "”" + (t ? " near position " + (t.p + 1) : " at the end"));
    pos++;
    return t;
  };

  function parseAdd() {
    let a = parseMul();
    for (;;) {
      const t = peek();
      if (t && (t.k === "+" || t.k === "-")) { next(); a = { t: "bin", op: t.k, a, b: parseMul() }; }
      else return a;
    }
  }
  function parseMul() {
    let a = parseUnary();
    for (;;) {
      const t = peek();
      if (!t) return a;
      if (t.k === "*" || t.k === "/" || t.k === "%") { next(); a = { t: "bin", op: t.k, a, b: parseUnary() }; }
      else if (t.k === "num" || t.k === "id" || t.k === "(") { a = { t: "bin", op: "*", a, b: parseUnary() }; }
      else return a;
    }
  }
  function parseUnary() {
    const t = peek();
    if (t && (t.k === "-" || t.k === "+")) { next(); const a = parseUnary(); return t.k === "-" ? { t: "neg", a } : a; }
    return parsePower();
  }
  function parsePower() {
    const base = parseAtom();
    if (peek() && peek().k === "^") { next(); return { t: "bin", op: "^", a: base, b: parseUnary() }; }
    return base;
  }
  function parseAtom() {
    const t = next();
    if (!t) throw new Error("Unexpected end of equation.");
    if (t.k === "num") return { t: "num", v: t.v };
    if (t.k === "(") { const e = parseAdd(); expect(")"); return e; }
    if (t.k === "id") {
      const lname = t.v.toLowerCase();
      if (FUNCS[lname] && peek() && peek().k === "(") {
        next();
        const args = [];
        if (peek() && peek().k !== ")") {
          args.push(parseAdd());
          while (peek() && peek().k === ",") { next(); args.push(parseAdd()); }
        }
        expect(")");
        if (FIXED_ARITY[lname]) { if (args.length !== FIXED_ARITY[lname]) throw new Error(lname + " takes " + FIXED_ARITY[lname] + " arguments."); }
        else if (["min", "max", "hypot"].includes(lname)) { if (args.length < 2) throw new Error(lname + " needs at least 2 arguments."); }
        else if (args.length !== 1) throw new Error(lname + " takes 1 argument.");
        return { t: "call", f: lname, args };
      }
      if (FUNCS[lname]) throw new Error("Write " + t.v + "(…) with parentheses.");
      if (lname in CONSTANTS) return { t: "num", v: CONSTANTS[lname] };
      return { t: "var", n: t.v };
    }
    throw new Error("Unexpected “" + t.k + "”.");
  }

  const ast = parseAdd();
  if (pos < toks.length) throw new Error("Unexpected “" + toks[pos].v + "” after the equation.");
  return ast;
}

export function collectVars(ast, out = new Set()) {
  if (!ast) return out;
  if (ast.t === "var") out.add(ast.n);
  else if (ast.t === "neg") collectVars(ast.a, out);
  else if (ast.t === "bin") { collectVars(ast.a, out); collectVars(ast.b, out); }
  else if (ast.t === "call") ast.args.forEach((a) => collectVars(a, out));
  return out;
}

function codegen(ast) {
  switch (ast.t) {
    case "num": return "(" + ast.v + ")";
    case "var": return "$" + ast.n;
    case "neg": return "(-" + codegen(ast.a) + ")";
    case "bin": return ast.op === "^"
      ? "Math.pow(" + codegen(ast.a) + "," + codegen(ast.b) + ")"
      : "(" + codegen(ast.a) + ast.op + codegen(ast.b) + ")";
    case "call": return "F." + ast.f + "(" + ast.args.map(codegen).join(",") + ")";
    default: throw new Error("Bad expression.");
  }
}

export function compile(ast, coords, params) {
  const args = [...coords, ...params].map((n) => "$" + n).join(",");
  return new Function("F", "return function(" + args + "){ return " + codegen(ast) + "; };")(FUNCS);
}
