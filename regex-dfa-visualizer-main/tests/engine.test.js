import assert from 'node:assert/strict';
import { runJFlexCupSync } from '../compiler/jflexCupRunner.js';
import {
  buildNFA,
  buildNFAFromAST,
  buildDFA,
  minimizeDFA,
  EPSILON,
} from '../src/core/RegexEngine.js';
import {
  initNfaSimulation,
  stepNfaSimulation,
  initDetSimulation,
  stepDetSimulation,
  evaluateNFA,
  evaluateDFA,
  evaluateMinDFA,
} from '../src/core/SimulatorEngine.js';

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    console.log(`  ✓ ${name}`);
    passed++;
  } catch (err) {
    console.error(`  ✗ ${name}`);
    console.error(`    ${err.message}`);
    failed++;
  }
}

function generateStrings(alphabet, maxLen) {
  const result = [''];
  const alpha = alphabet.length > 0 ? alphabet : ['a'];
  let layer = [''];
  for (let len = 1; len <= maxLen; len++) {
    const next = [];
    for (const prefix of layer) {
      for (const ch of alpha) {
        const s = prefix + ch;
        next.push(s);
        result.push(s);
      }
    }
    layer = next;
  }
  return result;
}

function toNativeRegex(expr) {
  const jsExpr = expr.replace(/ε/g, '(?:)');
  return new RegExp(`^(${jsExpr})$`);
}

console.log('\n=== 1. JFlex Scanner Tests (scanner.jflex -> RegexScanner.java) ===');
test('JFlex scans (a|b)*abb into exact token types with line & column tracking', () => {
  const res = runJFlexCupSync('(a|b)*abb');
  assert.equal(res.valid, true);
  assert.equal(res.scanner.ok, true);
  assert.deepEqual(
    res.scanner.tokens.map((t) => t.type),
    ['LPAREN', 'SYMBOL', 'UNION', 'SYMBOL', 'RPAREN', 'STAR', 'SYMBOL', 'SYMBOL', 'SYMBOL', 'EOF']
  );
  assert.deepEqual(
    res.scanner.tokens.slice(0, 6).map((t) => [t.lexeme, t.line, t.column]),
    [
      ['(', 1, 0],
      ['a', 1, 1],
      ['|', 1, 2],
      ['b', 1, 3],
      [')', 1, 4],
      ['*', 1, 5],
    ]
  );
  assert.deepEqual(res.alphabet, ['a', 'b']);
});

test('JFlex scans +, ?, ε and excludes ε from alphabet Σ', () => {
  const res = runJFlexCupSync('(ab)+ε?');
  assert.equal(res.valid, true);
  assert.deepEqual(res.alphabet, ['a', 'b']);
  assert.ok(res.tokens.some((t) => t.type === 'EPSILON'));
  assert.ok(res.tokens.some((t) => t.type === 'PLUS'));
  assert.ok(res.tokens.some((t) => t.type === 'OPTIONAL'));
});

test('JFlex ignores whitespace between regex tokens', () => {
  const res = runJFlexCupSync(' ( a | b ) * abb ');
  assert.equal(res.valid, true);
  assert.equal(res.postfix, 'ab|*a.b.b.');
});

const lexicalErrorCases = [
  ['', 'empty string'],
  ['   ', 'whitespace only'],
  ['a@b', 'invalid @ character'],
  ['a$b', 'invalid $ character'],
  ['[a-z]', 'unsupported bracket'],
  ['a.b', 'explicit dot character'],
  ['(a|b)#', 'trailing # character'],
];

for (const [expr, desc] of lexicalErrorCases) {
  test(`JFlex reports LEXICAL error (${desc}): "${expr}"`, () => {
    const res = runJFlexCupSync(expr);
    assert.equal(res.valid, false);
    assert.equal(res.errorStage, 'LEXICAL');
    assert.equal(res.scanner.ok, false);
    assert.equal(res.parser.status, 'blocked');
    assert.ok(res.error && res.error.length > 0);
  });
}

console.log('\n=== 2. Java CUP Parser & AST Tests (parser.cup -> RegexParser.java) ===');
const requiredValidExpressions = [
  { expr: 'a', postfix: 'a' },
  { expr: 'a|b', postfix: 'ab|' },
  { expr: 'ab', postfix: 'ab.' },
  { expr: 'a(b|c)*', postfix: 'abc|*.' },
  { expr: '(a|b)*abb', postfix: 'ab|*a.b.b.' },
  { expr: 'a+b?', postfix: 'a+b?.' },
  { expr: 'a|bc*', postfix: 'abc*.|' },
  { expr: 'a|b|c', postfix: 'ab|c|' },
  { expr: '((a|b)+c?)*', postfix: 'ab|+c?.*' },
];

for (const { expr, postfix } of requiredValidExpressions) {
  test(`Java CUP parses valid regex "${expr}" -> AST (postfix: ${postfix})`, () => {
    const res = runJFlexCupSync(expr);
    assert.equal(res.valid, true, `Expected valid for "${expr}", got: ${res.error}`);
    assert.equal(res.parser.ok, true);
    assert.ok(res.ast && res.ast.type);
    assert.equal(res.postfix, postfix);
  });
}

test('Java CUP AST enforces precedence: quantifier > concat > union for a|bc*', () => {
  const res = runJFlexCupSync('a|bc*');
  const ast = res.ast;
  assert.equal(ast.type, 'Union');
  assert.equal(ast.left.type, 'Literal');
  assert.equal(ast.left.value, 'a');
  assert.equal(ast.right.type, 'Concat');
  assert.equal(ast.right.left.value, 'b');
  assert.equal(ast.right.right.type, 'Star');
  assert.equal(ast.right.right.operand.value, 'c');
});

const requiredInvalidSyntaxExpressions = [
  ['a|', 'trailing union'],
  ['*ab', 'leading star'],
  ['+ab', 'leading plus'],
  ['?ab', 'leading optional'],
  ['|ab', 'leading union'],
  ['a||b', 'empty alternation branch'],
  ['(a|b', 'unmatched opening parenthesis'],
  ['a|b)', 'unmatched closing parenthesis'],
  ['a(b|)', 'missing branch operand before )'],
  ['(|a)', 'empty left branch after ('],
  ['()', 'empty parentheses'],
  ['a**', 'consecutive quantifiers **'],
  ['a+*', 'consecutive quantifiers +*'],
  ['a|*b', 'union followed by unary operator'],
  ['(*a)', 'open paren followed by unary operator'],
];

for (const [expr, desc] of requiredInvalidSyntaxExpressions) {
  test(`Java CUP reports SYNTAX error after JFlex succeeds (${desc}): "${expr}"`, () => {
    const res = runJFlexCupSync(expr);
    assert.equal(res.valid, false);
    assert.equal(res.scanner.ok, true, 'JFlex scanner should have accepted valid tokens');
    assert.equal(res.parser.ok, false);
    assert.equal(res.errorStage, 'SYNTAX');
    assert.ok(res.error && res.error.length > 0);
  });
}

console.log('\n=== 3. Full Pipeline: JFlex -> Java CUP AST -> Thompson NFA -> DFA -> Min-DFA ===');
test('Worked example (a|b)*abb end-to-end from JFlex/CUP AST', () => {
  const frontend = runJFlexCupSync('(a|b)*abb');
  assert.equal(frontend.valid, true);

  const nfa = buildNFAFromAST(frontend.ast, frontend);
  const dfa = buildDFA(nfa);
  const minDfa = minimizeDFA(dfa);

  assert.equal(dfa.stateCount, 5);
  assert.equal(minDfa.stateCount, 4);
  assert.equal(minDfa.statesRemoved, 1);
  assert.equal(minDfa.startState, 'q0');

  for (const [name, fn, aut] of [
    ['NFA', evaluateNFA, nfa],
    ['DFA', evaluateDFA, dfa],
    ['Min-DFA', evaluateMinDFA, minDfa],
  ]) {
    assert.equal(fn(aut, 'abb'), true, `${name} should ACCEPT "abb"`);
    assert.equal(fn(aut, 'abab'), false, `${name} should REJECT "abab"`);
    assert.equal(fn(aut, 'aabb'), true, `${name} should ACCEPT "aabb"`);
    assert.equal(fn(aut, ''), false, `${name} should REJECT ""`);
    assert.equal(fn(aut, 'abbc'), false, `${name} should REJECT "abbc"`);
  }
});

test('Step-by-step simulator traces & phase dependency guards work with CUP AST pipeline', () => {
  const frontend = runJFlexCupSync('(a|b)*abb');
  const nfa = buildNFA(frontend);

  let nSim = initNfaSimulation(nfa, 'abb', 350);
  assert.ok(nSim.activeEdges.some((e) => e.label === EPSILON));
  while (nSim.result === null) nSim = stepNfaSimulation(nSim);
  assert.equal(nSim.result, 'accept');

  const dfa = buildDFA(nfa);
  const minDfa = minimizeDFA(dfa);
  let mSim = initDetSimulation(minDfa, 'abb', 350, false);
  while (mSim.result === null) mSim = stepDetSimulation(mSim, false);
  assert.equal(mSim.result, 'accept');
  assert.deepEqual(mSim.activeStates, ['q3']);

  assert.throws(() => buildNFA(null), /requires a parsed AST/i);
  assert.throws(() => buildDFA(null), /NFA has not been generated/i);
  assert.throws(() => minimizeDFA(null), /DFA has not been generated/i);
});

console.log('\n=== 4. Exhaustive Language Equivalence (JFlex/CUP -> NFA = DFA = Min-DFA = Ground Truth) ===');
const equivalenceSuite = [
  { regex: '(a|b)*abb', maxLen: 6 },
  { regex: 'a', maxLen: 4 },
  { regex: 'a|b', maxLen: 4 },
  { regex: 'ab', maxLen: 4 },
  { regex: 'a*', maxLen: 5 },
  { regex: 'a+b?', maxLen: 4 },
  { regex: '(ab)+', maxLen: 6 },
  { regex: '(ab)+ε', maxLen: 6 },
  { regex: 'a(b|c)*', maxLen: 4 },
  { regex: '(0|1)*1(0|1)', maxLen: 6 },
  { regex: 'ε', maxLen: 3 },
  { regex: 'a|ε', maxLen: 4 },
  { regex: 'a?b?', maxLen: 4 },
  { regex: '(a|b)?a', maxLen: 5 },
  { regex: 'a*b|b', maxLen: 5 },
  { regex: 'a*b|c*b', maxLen: 4 },
];

for (const { regex, maxLen } of equivalenceSuite) {
  test(`Equivalence for "${regex}" via JFlex+CUP -> NFA/DFA/Min-DFA`, () => {
    const frontend = runJFlexCupSync(regex);
    assert.equal(frontend.valid, true, `JFlex/CUP rejected "${regex}": ${frontend.error}`);

    const nfa = buildNFA(frontend);
    const dfa = buildDFA(nfa);
    const minDfa = minimizeDFA(dfa);
    const nativeRe = toNativeRegex(regex);

    assert.ok(!nfa.alphabet.includes('ε'), 'ε must be excluded from Σ');
    assert.ok(minDfa.stateCount <= dfa.stateCount);

    const testStrings = [...generateStrings(nfa.alphabet, maxLen), 'z', 'az', 'za'];
    for (const s of testStrings) {
      const expected = nativeRe.test(s);
      assert.equal(evaluateNFA(nfa, s), expected, `NFA mismatch on "${s}" for /${regex}/`);
      assert.equal(evaluateDFA(dfa, s), expected, `DFA mismatch on "${s}" for /${regex}/`);
      assert.equal(evaluateMinDFA(minDfa, s), expected, `Min-DFA mismatch on "${s}" for /${regex}/`);
    }
  });
}

console.log(`\nSummary: ${passed} passed, ${failed} failed.`);
if (failed > 0) process.exit(1);
