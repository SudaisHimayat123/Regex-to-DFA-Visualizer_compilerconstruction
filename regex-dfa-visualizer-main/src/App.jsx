import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Download,
  Maximize2,
  ZoomIn,
  ZoomOut,
  HelpCircle,
  Home,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Layers,
  GitBranch,
  Minimize2,
  ArrowRight,
  X,
  Loader2,
} from 'lucide-react';
import { buildNFA, buildDFA, minimizeDFA } from './core/RegexEngine';
import {
  createIdleSimState,
  initNfaSimulation,
  stepNfaSimulation,
  initDetSimulation,
  stepDetSimulation,
} from './core/SimulatorEngine';
import CytoscapeGraph from './components/CytoscapeGraph';
import TransitionTable from './components/TransitionTable';
import SimulatorPanel from './components/SimulatorPanel';
import PipelineSummary from './components/PipelineSummary';
import ExportModal from './components/ExportModal';
import LandingPage from './components/LandingPage';
import CompilerFrontendPanel from './components/CompilerFrontendPanel';

const EXAMPLES = [
  { regex: '(a|b)*abb', desc: 'strings ending in abb', sample: 'abb' },
  { regex: 'a(b|c)*', desc: 'a followed by b/c', sample: 'abcb' },
  { regex: 'a+b?', desc: 'one-or-more a, optional b', sample: 'aab' },
  { regex: '(ab)+ε', desc: 'ε-literal demo', sample: 'abab' },
  { regex: '(0|1)*1(0|1)', desc: 'second-last is 1', sample: '0110' },
  { regex: 'a(a|b)*b', desc: "starts 'a', ends 'b'", sample: 'aabb' },
  { regex: 'ε', desc: 'empty string only', sample: '' },
];

const INVALID_DEMOS = [
  { regex: 'a@b', label: 'invalid character', kind: 'LEXICAL' },
  { regex: 'a.b', label: 'explicit dot token', kind: 'LEXICAL' },
  { regex: 'a|', label: 'trailing union', kind: 'SYNTAX' },
  { regex: '*ab', label: 'leading operator', kind: 'SYNTAX' },
  { regex: 'a||b', label: 'empty alternation branch', kind: 'SYNTAX' },
  { regex: '(a|b', label: 'unmatched parenthesis', kind: 'SYNTAX' },
  { regex: 'a(b|)', label: 'missing branch operand', kind: 'SYNTAX' },
  { regex: 'a**', label: 'consecutive quantifiers', kind: 'SYNTAX' },
];

const INITIAL_FRONTEND_STATE = {
  engine: 'JFlex 1.9.1 + Java CUP v0.11b',
  valid: false,
  error: null,
  errorStage: null,
  regex: '',
  explicitConcat: '',
  postfix: '',
  alphabet: [],
  tokens: [],
  ast: null,
  scanner: { ok: false, tokens: [], alphabet: [], error: null },
  parser: {
    ok: false,
    status: 'blocked',
    ast: null,
    stats: { nodeCount: 0, leafCount: 0, depth: 0 },
    postfix: '',
    explicitConcat: '',
    textTree: '',
    error: null,
  },
};

async function compileWithJFlexCup(regex, signal) {
  const res = await fetch('/api/compile-frontend', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ regex }),
    signal,
  });
  const payload = await res.json();
  if (!res.ok && !payload.errorStage) {
    throw new Error(payload.error || `HTTP ${res.status}`);
  }
  return payload;
}

export default function App() {
  const [showLanding, setShowLanding] = useState(false);
  const [regexStr, setRegexStr] = useState('(a|b)*abb');
  const [examplesOpen, setExamplesOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  // Live JFlex Scanner + Java CUP Parser result
  const [regexInfo, setRegexInfo] = useState(INITIAL_FRONTEND_STATE);
  const [isCompilingFrontend, setIsCompilingFrontend] = useState(true);

  // Independent automata phase results (never auto-chained!)
  const [nfaResult, setNfaResult] = useState(null);
  const [dfaResult, setDfaResult] = useState(null);
  const [minDfaResult, setMinDfaResult] = useState(null);

  // Independent phase error/dependency notices
  const [phaseErrors, setPhaseErrors] = useState({ nfa: null, dfa: null, mindfa: null });
  const [phaseNotice, setPhaseNotice] = useState(null);

  // Active visualization phase tab & simulator tab
  const [activeView, setActiveView] = useState('nfa');
  const [activeSimTab, setActiveSimTab] = useState('nfa');

  // Three completely independent simulator states
  const [simStates, setSimStates] = useState({
    nfa: createIdleSimState('abb'),
    dfa: createIdleSimState('abb'),
    mindfa: createIdleSimState('abb'),
  });

  const cyRef = useRef(null);
  const inputRef = useRef(null);
  const dropdownRef = useRef(null);
  const compileReqIdRef = useRef(0);

  const automata = useMemo(
    () => ({ nfa: nfaResult, dfa: dfaResult, mindfa: minDfaResult }),
    [nfaResult, dfaResult, minDfaResult]
  );

  // Execute the real JFlex + Java CUP compiler frontend whenever regexStr changes
  const runFrontendCompile = useCallback(async (inputRegex, signal) => {
    const reqId = ++compileReqIdRef.current;
    setIsCompilingFrontend(true);
    try {
      const result = await compileWithJFlexCup(inputRegex, signal);
      if (reqId === compileReqIdRef.current) {
        setRegexInfo(result);
        setIsCompilingFrontend(false);
      }
      return result;
    } catch (err) {
      if (err.name === 'AbortError') return null;
      const fallbackErr = {
        ...INITIAL_FRONTEND_STATE,
        valid: false,
        error: `Could not reach JFlex/Java CUP compiler bridge (/api/compile-frontend): ${err.message}`,
        errorStage: 'BRIDGE',
        regex: inputRegex,
      };
      if (reqId === compileReqIdRef.current) {
        setRegexInfo(fallbackErr);
        setIsCompilingFrontend(false);
      }
      return fallbackErr;
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      runFrontendCompile(regexStr, controller.signal);
    }, 140);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [regexStr, runFrontendCompile]);

  // Close Examples dropdown on outside click
  useEffect(() => {
    const handleOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setExamplesOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  // Invalidate all previously generated automata whenever the regex changes
  const handleRegexChange = (nextRegex, suggestedSample = null) => {
    setRegexStr(nextRegex);
    setNfaResult(null);
    setDfaResult(null);
    setMinDfaResult(null);
    setPhaseErrors({ nfa: null, dfa: null, mindfa: null });
    setPhaseNotice(null);
    setSimStates((prev) => ({
      nfa: createIdleSimState(suggestedSample !== null ? suggestedSample : prev.nfa.input),
      dfa: createIdleSimState(suggestedSample !== null ? suggestedSample : prev.dfa.input),
      mindfa: createIdleSimState(suggestedSample !== null ? suggestedSample : prev.mindfa.input),
    }));
  };

  // Insert ε at the current cursor position in the regex input
  const insertEpsilon = () => {
    const el = inputRef.current;
    if (!el) return;
    const s = el.selectionStart ?? regexStr.length;
    const e = el.selectionEnd ?? regexStr.length;
    const next = regexStr.slice(0, s) + 'ε' + regexStr.slice(e);
    handleRegexChange(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(s + 1, s + 1);
    });
  };

  // ─── Phase 1: Generate NFA (Thompson's Construction from JFlex/CUP AST) ───
  const handleGenerateNFA = async () => {
    setPhaseNotice(null);

    // Ensure we always have the latest JFlex/CUP result for the current regexStr
    let latestInfo = regexInfo;
    if (isCompilingFrontend || latestInfo.regex !== regexStr.trim()) {
      latestInfo = await runFrontendCompile(regexStr);
      if (!latestInfo) return;
    }

    if (!latestInfo.valid || !latestInfo.ast) {
      const stageLabel =
        latestInfo.errorStage === 'LEXICAL'
          ? 'Lexical Error (JFlex Scanner)'
          : latestInfo.errorStage === 'SYNTAX'
          ? 'Syntax Error (Java CUP Parser)'
          : 'Compiler Frontend Error';
      setPhaseErrors((prev) => ({ ...prev, nfa: latestInfo.error }));
      setPhaseNotice({
        type: 'error',
        text: `Cannot generate NFA — ${stageLabel}: ${latestInfo.error}`,
      });
      return;
    }

    try {
      // Strictly consume the AST produced by Java CUP (parser.cup)
      const nfa = buildNFA(latestInfo);
      setNfaResult(nfa);
      setDfaResult(null);
      setMinDfaResult(null);
      setPhaseErrors({ nfa: null, dfa: null, mindfa: null });
      setSimStates((prev) => ({
        nfa: createIdleSimState(prev.nfa.input),
        dfa: createIdleSimState(prev.dfa.input),
        mindfa: createIdleSimState(prev.mindfa.input),
      }));
      setActiveView('nfa');
      setActiveSimTab('nfa');
    } catch (err) {
      setPhaseErrors((prev) => ({ ...prev, nfa: err.message }));
      setPhaseNotice({ type: 'error', text: `NFA Error: ${err.message}` });
    }
  };

  // ─── Phase 2: Generate DFA (Subset Construction from NFA) ─────────────────
  const handleGenerateDFA = () => {
    setPhaseNotice(null);
    if (!nfaResult) {
      const msg =
        "Phase 1 required: Click 'Generate NFA' first to construct the NFA from the Java CUP AST before running Subset Construction.";
      setPhaseErrors((prev) => ({ ...prev, dfa: msg }));
      setPhaseNotice({ type: 'warn', text: msg });
      return;
    }

    try {
      const dfa = buildDFA(nfaResult);
      setDfaResult(dfa);
      setMinDfaResult(null);
      setPhaseErrors((prev) => ({ ...prev, dfa: null, mindfa: null }));
      setSimStates((prev) => ({
        ...prev,
        dfa: createIdleSimState(prev.dfa.input),
        mindfa: createIdleSimState(prev.mindfa.input),
      }));
      setActiveView('dfa');
      setActiveSimTab('dfa');
      if (dfa.warning) {
        setPhaseNotice({ type: 'warn', text: dfa.warning });
      }
    } catch (err) {
      setPhaseErrors((prev) => ({ ...prev, dfa: err.message }));
      setPhaseNotice({ type: 'error', text: `DFA Error: ${err.message}` });
    }
  };

  // ─── Phase 3: Minimize DFA (Hopcroft's Minimization from DFA) ─────────────
  const handleMinimizeDFA = () => {
    setPhaseNotice(null);
    if (!dfaResult) {
      const msg = nfaResult
        ? "Phase 2 required: Click 'Generate DFA' first before running Hopcroft's Minimization."
        : "Phases 1 & 2 required: Click 'Generate NFA' and then 'Generate DFA' before minimizing.";
      setPhaseErrors((prev) => ({ ...prev, mindfa: msg }));
      setPhaseNotice({ type: 'warn', text: msg });
      return;
    }

    try {
      const minDfa = minimizeDFA(dfaResult);
      setMinDfaResult(minDfa);
      setPhaseErrors((prev) => ({ ...prev, mindfa: null }));
      setSimStates((prev) => ({
        ...prev,
        mindfa: createIdleSimState(prev.mindfa.input),
      }));
      setActiveView('mindfa');
      setActiveSimTab('mindfa');
    } catch (err) {
      setPhaseErrors((prev) => ({ ...prev, mindfa: err.message }));
      setPhaseNotice({ type: 'error', text: `Minimization Error: ${err.message}` });
    }
  };

  // ─── Independent Simulator Helpers ────────────────────────────────────────
  const stepPhaseSim = (phaseKey) => {
    setSimStates((prev) => {
      const cur = prev[phaseKey];
      const targetAutomaton = automata[phaseKey];
      if (!targetAutomaton) return prev;

      if (!cur.on) {
        const initialized =
          phaseKey === 'nfa'
            ? initNfaSimulation(targetAutomaton, cur.input, cur.speed)
            : initDetSimulation(targetAutomaton, cur.input, cur.speed, phaseKey === 'dfa');
        return { ...prev, [phaseKey]: initialized };
      }

      const stepped =
        phaseKey === 'nfa'
          ? stepNfaSimulation(cur)
          : stepDetSimulation(cur, phaseKey === 'dfa');
      return { ...prev, [phaseKey]: stepped };
    });
  };

  const handleSimRunToggle = (phaseKey) => {
    const targetAutomaton = automata[phaseKey];
    if (!targetAutomaton) return;

    setActiveView(phaseKey);

    setSimStates((prev) => {
      const cur = prev[phaseKey];

      if (cur.auto) {
        return { ...prev, [phaseKey]: { ...cur, auto: false } };
      }

      if (!cur.on || cur.result !== null || cur.dead) {
        const initialized =
          phaseKey === 'nfa'
            ? initNfaSimulation(targetAutomaton, cur.input, cur.speed)
            : initDetSimulation(targetAutomaton, cur.input, cur.speed, phaseKey === 'dfa');
        const shouldAuto = initialized.result === null && !initialized.dead;
        return { ...prev, [phaseKey]: { ...initialized, auto: shouldAuto } };
      }

      return { ...prev, [phaseKey]: { ...cur, auto: true } };
    });
  };

  const handleSimStep = (phaseKey) => {
    if (!automata[phaseKey]) return;
    setActiveView(phaseKey);
    stepPhaseSim(phaseKey);
  };

  const handleSimReset = (phaseKey) => {
    setSimStates((prev) => ({
      ...prev,
      [phaseKey]: {
        ...createIdleSimState(prev[phaseKey].input),
        speed: prev[phaseKey].speed,
      },
    }));
  };

  const handleSimInputChange = (phaseKey, val) => {
    setSimStates((prev) => ({
      ...prev,
      [phaseKey]: {
        ...createIdleSimState(val),
        speed: prev[phaseKey].speed,
      },
    }));
  };

  const handleSimSpeedChange = (phaseKey, ms) => {
    setSimStates((prev) => ({
      ...prev,
      [phaseKey]: { ...prev[phaseKey], speed: ms },
    }));
  };

  // Auto-run timers for NFA, DFA, and Min-DFA simulators
  useEffect(() => {
    const s = simStates.nfa;
    if (!s.auto || s.result !== null || s.dead) return;
    const t = setTimeout(() => stepPhaseSim('nfa'), s.speed);
    return () => clearTimeout(t);
  }, [
    simStates.nfa.auto,
    simStates.nfa.idx,
    simStates.nfa.stepCount,
    simStates.nfa.speed,
    simStates.nfa.result,
    simStates.nfa.dead,
  ]);

  useEffect(() => {
    const s = simStates.dfa;
    if (!s.auto || s.result !== null || s.dead) return;
    const t = setTimeout(() => stepPhaseSim('dfa'), s.speed);
    return () => clearTimeout(t);
  }, [
    simStates.dfa.auto,
    simStates.dfa.idx,
    simStates.dfa.stepCount,
    simStates.dfa.speed,
    simStates.dfa.result,
    simStates.dfa.dead,
  ]);

  useEffect(() => {
    const s = simStates.mindfa;
    if (!s.auto || s.result !== null || s.dead) return;
    const t = setTimeout(() => stepPhaseSim('mindfa'), s.speed);
    return () => clearTimeout(t);
  }, [
    simStates.mindfa.auto,
    simStates.mindfa.idx,
    simStates.mindfa.stepCount,
    simStates.mindfa.speed,
    simStates.mindfa.result,
    simStates.mindfa.dead,
  ]);

  const handleSelectSimTab = (tabKey) => {
    setActiveSimTab(tabKey);
    if (automata[tabKey]) {
      setActiveView(tabKey);
    }
  };

  const handleSelectView = (viewKey) => {
    setActiveView(viewKey);
    setActiveSimTab(viewKey);
  };

  const zoomGraph = (factor) => {
    const cy = cyRef.current;
    if (!cy) return;
    cy.zoom({
      level: cy.zoom() * factor,
      renderedPosition: { x: cy.width() / 2, y: cy.height() / 2 },
    });
  };

  if (showLanding) {
    return <LandingPage onSimulate={() => setShowLanding(false)} />;
  }

  const displayedAutomaton = automata[activeView];
  const displayedSim = simStates[activeView];

  return (
    <div className="app-shell">
      {/* ─── Header / Navigation ─────────────────────────────────────────── */}
      <header className="top-header">
        <div className="brand-lockup">
          <div className="brand-sigma">Σ</div>
          <div>
            <div className="brand-name">
              SigmaX · Regex to DFA Visualizer
              <span className="brand-course">JFlex + Java CUP</span>
            </div>
          </div>
        </div>

        {/* Dynamic Pipeline Progress Indicator */}
        <nav className="header-pipeline" aria-label="Pipeline Progress">
          <div
            className={`hp-step ${
              isCompilingFrontend ? '' : regexInfo.scanner.ok ? 'done' : 'err'
            }`}
          >
            <span className="hp-num">1</span>JFlex
          </div>
          <ArrowRight size={14} className="hp-arrow" />
          <div
            className={`hp-step ${
              isCompilingFrontend
                ? ''
                : regexInfo.parser.ok
                ? 'done'
                : regexInfo.parser.status === 'error'
                ? 'err'
                : ''
            }`}
          >
            <span className="hp-num">2</span>CUP / AST
          </div>
          <ArrowRight size={14} className="hp-arrow" />
          <div className={`hp-step ${nfaResult ? 'done' : ''}`}>
            <span className="hp-num">3</span>NFA
          </div>
          <ArrowRight size={14} className="hp-arrow" />
          <div className={`hp-step ${dfaResult ? 'done' : ''}`}>
            <span className="hp-num">4</span>DFA
          </div>
          <ArrowRight size={14} className="hp-arrow" />
          <div className={`hp-step ${minDfaResult ? 'done' : ''}`}>
            <span className="hp-num">5</span>Min-DFA
          </div>
        </nav>

        <div className="header-actions">
          <span className="version-pill">v2.0</span>
          <button
            type="button"
            className="icon-btn"
            onClick={() => setShowLanding(true)}
            title="Project Overview"
          >
            <Home size={15} />
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={() => setExportOpen(true)}
            title="Export Automaton as PNG"
          >
            <Download size={15} />
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={() => setHelpOpen(true)}
            title="Syntax & JFlex/CUP Guide"
          >
            <HelpCircle size={15} />
          </button>
        </div>
      </header>

      {/* ─── Main Scrollable Workspace ───────────────────────────────────── */}
      <main className="workspace">
        {/* 1. Regular Expression Input & Live JFlex/CUP Status Card */}
        <section className="regex-card glass-card">
          <div className="regex-input-top">
            <div className="regex-field-wrap">
              <label htmlFor="regex-input" className="field-kicker">
                REGULAR EXPRESSION
              </label>
              <div className="regex-input-row">
                <input
                  id="regex-input"
                  ref={inputRef}
                  type="text"
                  className={`regex-input ${
                    !isCompilingFrontend && !regexInfo.valid ? 'invalid' : ''
                  }`}
                  value={regexStr}
                  onChange={(e) => handleRegexChange(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleGenerateNFA();
                  }}
                  placeholder="Enter regular expression e.g. (a|b)*abb"
                  spellCheck="false"
                />
                <button
                  type="button"
                  className="btn-eps"
                  onClick={insertEpsilon}
                  title="Insert epsilon (ε) literal at cursor"
                >
                  ε
                </button>
              </div>
            </div>

            {/* Examples Dropdown */}
            <div className="examples-wrap" ref={dropdownRef}>
              <button
                type="button"
                className={`btn btn-secondary examples-toggle ${examplesOpen ? 'open' : ''}`}
                onClick={() => setExamplesOpen((v) => !v)}
              >
                Examples {examplesOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
              </button>

              {examplesOpen && (
                <div className="examples-popover glass-card">
                  <div className="examples-col">
                    <div className="pop-heading">VALID EXAMPLES</div>
                    {EXAMPLES.map((ex) => (
                      <button
                        key={ex.regex}
                        type="button"
                        className="example-row"
                        onClick={() => {
                          handleRegexChange(ex.regex, ex.sample);
                          setExamplesOpen(false);
                        }}
                      >
                        <code className="example-re">{ex.regex}</code>
                        <span className="example-desc">{ex.desc}</span>
                      </button>
                    ))}
                  </div>
                  <div className="examples-col validator-col">
                    <div className="pop-heading">JFLEX &amp; CUP ERROR DEMOS</div>
                    {INVALID_DEMOS.map((inv) => (
                      <button
                        key={inv.regex}
                        type="button"
                        className="validator-demo-row"
                        title={`Click to test ${inv.kind.toLowerCase()} error detection`}
                        onClick={() => {
                          handleRegexChange(inv.regex);
                          setExamplesOpen(false);
                        }}
                      >
                        <span className={`v-kind ${inv.kind === 'LEXICAL' ? 'lex' : 'syn'}`}>
                          {inv.kind === 'LEXICAL' ? 'LEX' : 'SYN'}
                        </span>
                        <span className="v-lbl">{inv.label}</span>
                        <code className="v-re">{inv.regex}</code>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Live Validation & Frontend Info Chips */}
          <div className="chips-row">
            {isCompilingFrontend ? (
              <span className="info-chip">
                <Loader2 size={14} className="spin" /> Scanning &amp; Parsing via JFlex + Java CUP…
              </span>
            ) : regexInfo.valid ? (
              <>
                <span className="info-chip valid">
                  <CheckCircle2 size={14} /> JFlex &amp; Java CUP Valid
                </span>
                <span className="info-chip">
                  Regex: <code>{regexInfo.regex}</code>
                </span>
                <span className="info-chip">
                  Σ ={' '}
                  <code>
                    {regexInfo.alphabet.length > 0
                      ? `{ ${regexInfo.alphabet.join(', ')} }`
                      : '∅'}
                  </code>
                </span>
                <span className="info-chip">
                  Concat: <code>{regexInfo.explicitConcat}</code>
                </span>
                <span className="info-chip">
                  Postfix (CUP AST): <code>{regexInfo.postfix}</code>
                </span>
              </>
            ) : regexInfo.errorStage === 'LEXICAL' ? (
              <span className="info-chip error lexical-chip">
                <XCircle size={14} /> <strong>LEXICAL ERROR (JFlex):</strong> {regexInfo.error}
              </span>
            ) : regexInfo.errorStage === 'SYNTAX' ? (
              <>
                <span className="info-chip valid">
                  <CheckCircle2 size={14} /> JFlex Scanner OK ({regexInfo.tokens.length} tokens)
                </span>
                <span className="info-chip error">
                  <XCircle size={14} /> <strong>SYNTAX ERROR (Java CUP):</strong> {regexInfo.error}
                </span>
              </>
            ) : (
              <span className="info-chip error">
                <XCircle size={14} /> {regexInfo.error}
              </span>
            )}
          </div>
        </section>

        {/* 1B. JFlex Scanner Tokens + Java CUP Parser Status + AST Panel */}
        <CompilerFrontendPanel
          regexInfo={regexInfo}
          isCompilingFrontend={isCompilingFrontend}
        />

        {/* 2. Separate Conversion Phase Buttons */}
        <section className="phase-actions-bar" aria-label="Independent Conversion Phases">
          <button
            type="button"
            className={`phase-action-btn ${nfaResult ? 'completed' : ''} ${
              activeView === 'nfa' && nfaResult ? 'viewing' : ''
            }`}
            onClick={handleGenerateNFA}
          >
            <div className="pab-top">
              <span className="pab-step">PHASE 1</span>
              <span className={`pab-status ${nfaResult ? 'ready' : ''}`}>
                {nfaResult ? `✓ ${nfaResult.stateCount} states` : 'Not generated'}
              </span>
            </div>
            <div className="pab-title">
              <Layers size={17} /> Generate NFA
            </div>
            <div className="pab-sub">Thompson&apos;s Construction from Java CUP AST</div>
          </button>

          <div className="pab-connector">
            <ArrowRight size={18} />
          </div>

          <button
            type="button"
            className={`phase-action-btn ${dfaResult ? 'completed' : ''} ${
              !nfaResult ? 'needs-prev' : ''
            } ${activeView === 'dfa' && dfaResult ? 'viewing' : ''}`}
            onClick={handleGenerateDFA}
          >
            <div className="pab-top">
              <span className="pab-step">PHASE 2</span>
              <span className={`pab-status ${dfaResult ? 'ready' : !nfaResult ? 'locked' : ''}`}>
                {dfaResult
                  ? `✓ ${dfaResult.stateCount} states`
                  : nfaResult
                  ? 'Ready to build'
                  : 'Requires NFA'}
              </span>
            </div>
            <div className="pab-title">
              <GitBranch size={17} /> Generate DFA
            </div>
            <div className="pab-sub">Subset Construction with ε-closures</div>
          </button>

          <div className="pab-connector">
            <ArrowRight size={18} />
          </div>

          <button
            type="button"
            className={`phase-action-btn ${minDfaResult ? 'completed' : ''} ${
              !dfaResult ? 'needs-prev' : ''
            } ${activeView === 'mindfa' && minDfaResult ? 'viewing' : ''}`}
            onClick={handleMinimizeDFA}
          >
            <div className="pab-top">
              <span className="pab-step">PHASE 3</span>
              <span
                className={`pab-status ${minDfaResult ? 'ready' : !dfaResult ? 'locked' : ''}`}
              >
                {minDfaResult
                  ? `✓ ${minDfaResult.stateCount} states`
                  : dfaResult
                  ? 'Ready to minimize'
                  : 'Requires DFA'}
              </span>
            </div>
            <div className="pab-title">
              <Minimize2 size={17} /> Minimize DFA
            </div>
            <div className="pab-sub">Hopcroft&apos;s Partition Refinement</div>
          </button>
        </section>

        {/* Phase Dependency / Error Banner */}
        {phaseNotice && (
          <div className={`phase-notice ${phaseNotice.type}`}>
            <AlertTriangle size={16} />
            <span>{phaseNotice.text}</span>
            <button
              type="button"
              className="notice-dismiss"
              onClick={() => setPhaseNotice(null)}
              aria-label="Dismiss message"
            >
              <X size={14} />
            </button>
          </div>
        )}

        {/* 3. Independent Phase Result Section (Graph + Phase Transition Table) */}
        <section className="result-stage glass-card">
          <div className="stage-toolbar">
            <div className="view-tabs" role="tablist" aria-label="Automaton Phase Views">
              {[
                { key: 'nfa', label: 'NFA', data: nfaResult },
                { key: 'dfa', label: 'DFA', data: dfaResult },
                { key: 'mindfa', label: 'Min-DFA', data: minDfaResult },
              ].map((t) => (
                <button
                  key={t.key}
                  type="button"
                  role="tab"
                  aria-selected={activeView === t.key}
                  className={`view-tab ${activeView === t.key ? 'active' : ''}`}
                  onClick={() => handleSelectView(t.key)}
                >
                  {t.label}
                  <span className={`tab-count ${t.data ? 'has-data' : ''}`}>
                    {t.data ? t.data.stateCount : '—'}
                  </span>
                </button>
              ))}
            </div>

            <div className="graph-tools">
              <button
                type="button"
                className="tool-btn"
                disabled={!displayedAutomaton}
                onClick={() => zoomGraph(1.2)}
                title="Zoom In"
              >
                <ZoomIn size={14} />
              </button>
              <button
                type="button"
                className="tool-btn"
                disabled={!displayedAutomaton}
                onClick={() => zoomGraph(0.82)}
                title="Zoom Out"
              >
                <ZoomOut size={14} />
              </button>
              <button
                type="button"
                className="tool-btn"
                disabled={!displayedAutomaton}
                onClick={() => cyRef.current?.fit(undefined, 40)}
                title="Fit Graph to View"
              >
                <Maximize2 size={14} /> Fit
              </button>
              <button
                type="button"
                className="tool-btn accent"
                disabled={!nfaResult && !dfaResult && !minDfaResult}
                onClick={() => setExportOpen(true)}
                title="Export Graph as PNG"
              >
                <Download size={14} /> Export PNG
              </button>
            </div>
          </div>

          {!displayedAutomaton ? (
            <div className="stage-empty-state">
              <div className="empty-orb">
                {activeView === 'nfa' ? (
                  <Layers size={28} />
                ) : activeView === 'dfa' ? (
                  <GitBranch size={28} />
                ) : (
                  <Minimize2 size={28} />
                )}
              </div>
              <h3>
                {activeView === 'nfa'
                  ? 'NFA Not Generated Yet'
                  : activeView === 'dfa'
                  ? 'DFA Not Generated Yet'
                  : 'Minimized DFA Not Generated Yet'}
              </h3>
              <p>
                {activeView === 'nfa'
                  ? 'Click "Generate NFA" above to run Thompson\'s Construction directly on the Java CUP AST.'
                  : activeView === 'dfa'
                  ? nfaResult
                    ? 'Your NFA is ready! Click "Generate DFA" above to execute Subset Construction.'
                    : 'Generate the NFA first (Phase 1), then click "Generate DFA" (Phase 2).'
                  : dfaResult
                  ? 'Your DFA is ready! Click "Minimize DFA" above to execute Hopcroft\'s Algorithm.'
                  : 'Complete Phases 1 and 2 first, then click "Minimize DFA" (Phase 3).'}
              </p>
              {phaseErrors[activeView] && (
                <div className="empty-err-note">{phaseErrors[activeView]}</div>
              )}
            </div>
          ) : (
            <div className="stage-split-grid">
              <div className="graph-panel">
                <CytoscapeGraph
                  phase={activeView}
                  automaton={displayedAutomaton}
                  cyRef={cyRef}
                  simState={displayedSim}
                />

                <div className="graph-legend-bar">
                  <div className="legend-items">
                    <span className="leg">
                      <i className="dot start" /> Start
                    </span>
                    <span className="leg">
                      <i className="dot accept" /> Accept
                    </span>
                    <span className="leg">
                      <i className="dot active" /> Active
                    </span>
                    <span className="leg">
                      <i className="dot visited" /> Visited
                    </span>
                    <span className="leg">
                      <i className="dot dead" /> Dead
                    </span>
                    {activeView === 'nfa' && (
                      <span className="leg">
                        <i className="line-eps" /> ε-transition
                      </span>
                    )}
                  </div>
                  <span className="graph-hint">drag · zoom · pan | Dagre LR layout</span>
                </div>
              </div>

              <div className="table-panel">
                <div className="table-panel-header">
                  <h3>
                    {activeView === 'nfa'
                      ? 'NFA Transition Table'
                      : activeView === 'dfa'
                      ? 'DFA Transition Table'
                      : 'Minimized DFA Transition Table'}
                  </h3>
                  <span className="table-legend-hint">→ start · * accept</span>
                </div>
                <TransitionTable
                  phase={activeView}
                  automaton={displayedAutomaton}
                  activeStates={displayedSim.on ? displayedSim.activeStates : []}
                />
              </div>
            </div>
          )}
        </section>

        {/* 4. Separate Simulator for Every Phase */}
        <SimulatorPanel
          activeSimTab={activeSimTab}
          onSelectSimTab={handleSelectSimTab}
          automata={automata}
          simStates={simStates}
          onInputChange={handleSimInputChange}
          onSpeedChange={handleSimSpeedChange}
          onRunToggle={handleSimRunToggle}
          onStep={handleSimStep}
          onReset={handleSimReset}
        />

        {/* 5. Pipeline Comparison & Statistics + Hopcroft Refinement */}
        <PipelineSummary nfa={nfaResult} dfa={dfaResult} minDfa={minDfaResult} />
      </main>

      {/* ─── Footer ──────────────────────────────────────────────────────── */}
      <footer className="app-footer">
        <div className="footer-left">
          <span className="footer-brand">Σ SigmaX · Regex to DFA Visualizer</span>
          <span className="footer-sep">·</span>
          <span>JFlex 1.9.1 + Java CUP v0.11b Frontend</span>
        </div>
        <div className="footer-right">
          <span>Supports:</span>
          <code>a-z A-Z 0-9 _ | * + ? ( ) ε</code>
          <span className="footer-sep">·</span>
          <span>AST → Thompson → Subset → Hopcroft</span>
        </div>
      </footer>

      {/* ─── Export PNG Modal ────────────────────────────────────────────── */}
      <ExportModal
        isOpen={exportOpen}
        onClose={() => setExportOpen(false)}
        activePhase={activeView}
        automata={automata}
      />

      {/* ─── Help & Reference Modal ──────────────────────────────────────── */}
      {helpOpen && (
        <div className="modal-backdrop" onClick={() => setHelpOpen(false)}>
          <div className="modal-card help-modal glass-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div className="modal-title">
                <HelpCircle size={18} />
                <h3>JFlex / Java CUP Pipeline &amp; Syntax Guide</h3>
              </div>
              <button
                type="button"
                className="icon-close-btn"
                onClick={() => setHelpOpen(false)}
                aria-label="Close help"
              >
                <X size={16} />
              </button>
            </div>
            <div className="modal-body help-body">
              <h4>Supported Regular Expression Operators</h4>
              <table className="help-table">
                <thead>
                  <tr>
                    <th>Operator</th>
                    <th>Meaning</th>
                    <th>Precedence</th>
                    <th>Example</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td><code>*</code>, <code>+</code>, <code>?</code></td>
                    <td>Kleene star, one-or-more, optional</td>
                    <td>3 (highest)</td>
                    <td><code>a*</code>, <code>(ab)+</code>, <code>a+b?</code></td>
                  </tr>
                  <tr>
                    <td><em>implicit</em></td>
                    <td>Concatenation (LALR(1) grammar rule)</td>
                    <td>2</td>
                    <td><code>ab</code>, <code>(a|b)*abb</code></td>
                  </tr>
                  <tr>
                    <td><code>|</code></td>
                    <td>Union / alternation</td>
                    <td>1 (lowest)</td>
                    <td><code>a|b</code></td>
                  </tr>
                  <tr>
                    <td><code>( )</code></td>
                    <td>Grouping</td>
                    <td>Overrides</td>
                    <td><code>a(b|c)*</code></td>
                  </tr>
                  <tr>
                    <td><code>ε</code></td>
                    <td>Epsilon (empty string literal, excluded from Σ)</td>
                    <td>Atom</td>
                    <td><code>(ab)+ε</code>, <code>a|ε</code></td>
                  </tr>
                </tbody>
              </table>

              <h4>Compilation Pipeline</h4>
              <ul className="help-list">
                <li>
                  <strong>Scanner (<code>scanner.jflex</code>):</strong> JFlex generates{' '}
                  <code>RegexScanner.java</code> for lexical analysis and line/column tracking.
                </li>
                <li>
                  <strong>Parser (<code>parser.cup</code>):</strong> Java CUP generates{' '}
                  <code>RegexParser.java</code> &amp; <code>sym.java</code> to validate LALR(1)
                  grammar and construct the <code>ASTNode</code> tree.
                </li>
                <li>
                  <strong>Automata Phases:</strong> Thompson&apos;s NFA (from CUP AST) → Subset
                  Construction DFA → Hopcroft Minimization.
                </li>
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
