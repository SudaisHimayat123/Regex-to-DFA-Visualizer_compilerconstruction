import { useRef, useEffect } from 'react';
import {
  Play,
  Pause,
  SkipForward,
  RotateCcw,
  Terminal,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Cpu,
} from 'lucide-react';

const SIM_TABS = [
  { key: 'nfa', label: 'NFA Simulator', short: 'NFA', subtitle: 'ε-closure active state sets' },
  { key: 'dfa', label: 'DFA Simulator', short: 'DFA', subtitle: 'Deterministic subset states' },
  {
    key: 'mindfa',
    label: 'Minimized DFA Simulator',
    short: 'Min-DFA',
    subtitle: 'Canonical minimal states',
  },
];

export default function SimulatorPanel({
  activeSimTab,
  onSelectSimTab,
  automata,
  simStates,
  onInputChange,
  onSpeedChange,
  onRunToggle,
  onStep,
  onReset,
}) {
  const traceEndRef = useRef(null);
  const currentSim = simStates[activeSimTab];
  const currentAutomaton = automata[activeSimTab];
  const currentMeta = SIM_TABS.find((t) => t.key === activeSimTab);

  // Auto-scroll trace log as new steps arrive
  useEffect(() => {
    if (traceEndRef.current) {
      traceEndRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [currentSim.trace.length]);

  const isFinished = currentSim.result !== null || currentSim.dead;
  const canStep = Boolean(currentAutomaton) && (!currentSim.on || !isFinished);

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && currentAutomaton) {
      onRunToggle(activeSimTab);
    }
  };

  return (
    <section className="simulator-section glass-card">
      <div className="section-header">
        <div className="section-title-group">
          <Cpu size={16} className="section-icon" />
          <h2>Phase-Wise Automaton Simulators</h2>
        </div>

        {/* Three independent simulator selection tabs */}
        <div className="sim-tab-bar" role="tablist" aria-label="Automaton Simulators">
          {SIM_TABS.map((tab) => {
            const isActive = activeSimTab === tab.key;
            const sim = simStates[tab.key];
            const ready = Boolean(automata[tab.key]);

            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={isActive}
                className={`sim-tab-btn ${isActive ? 'active' : ''} ${!ready ? 'unbuilt' : ''}`}
                onClick={() => onSelectSimTab(tab.key)}
              >
                <span>{tab.label}</span>
                {sim.result === 'accept' && <span className="sim-tab-dot ok" title="Accepted" />}
                {sim.result === 'reject' && <span className="sim-tab-dot fail" title="Rejected" />}
                {!sim.result && ready && <span className="sim-tab-dot ready" title="Ready" />}
              </button>
            );
          })}
        </div>
      </div>

      {!currentAutomaton ? (
        <div className="sim-locked-notice">
          <AlertCircle size={18} />
          <div>
            <strong>{currentMeta.label} requires the {currentMeta.short} phase.</strong>
            <p>
              Click{' '}
              <code>
                {activeSimTab === 'nfa'
                  ? 'Generate NFA'
                  : activeSimTab === 'dfa'
                  ? 'Generate DFA'
                  : 'Minimize DFA'}
              </code>{' '}
              in the conversion pipeline above to generate this automaton before simulating.
            </p>
          </div>
        </div>
      ) : (
        <div className="sim-body">
          {/* Independent Controls Row for this Phase */}
          <div className="sim-controls-bar">
            <div className="sim-input-group">
              <label className="sim-field-label" htmlFor={`sim-input-${activeSimTab}`}>
                TEST STRING ({currentMeta.short})
              </label>
              <div className="sim-input-row">
                <input
                  id={`sim-input-${activeSimTab}`}
                  type="text"
                  className="sim-text-input"
                  value={currentSim.input}
                  onChange={(e) => onInputChange(activeSimTab, e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Enter test string (leave empty for ε)..."
                  spellCheck="false"
                />
                <button
                  type="button"
                  className="btn-eps-mini"
                  title="Test empty string (ε)"
                  onClick={() => onInputChange(activeSimTab, '')}
                >
                  Clear (ε)
                </button>
              </div>
            </div>

            <div className="sim-action-buttons">
              <button
                type="button"
                className="btn btn-ghost"
                disabled={!currentSim.on}
                onClick={() => onReset(activeSimTab)}
                title="Reset this simulator"
              >
                <RotateCcw size={15} /> Reset
              </button>

              <button
                type="button"
                className="btn btn-secondary"
                disabled={!canStep}
                onClick={() => onStep(activeSimTab)}
                title="Execute one transition step"
              >
                <SkipForward size={15} /> Step
              </button>

              <button
                type="button"
                className="btn btn-primary-action"
                onClick={() => onRunToggle(activeSimTab)}
                title={currentSim.auto ? 'Pause simulation' : 'Run step-by-step simulation'}
              >
                {currentSim.auto ? <Pause size={15} /> : <Play size={15} />}
                {currentSim.auto ? 'Pause' : currentSim.on && !isFinished ? 'Resume' : 'Run'}
              </button>

              <div className="speed-control" title="Animation delay per step">
                <span>Speed</span>
                <input
                  type="range"
                  min={120}
                  max={1100}
                  step={50}
                  value={1220 - currentSim.speed}
                  onChange={(e) => onSpeedChange(activeSimTab, 1220 - Number(e.target.value))}
                />
              </div>
            </div>
          </div>

          {/* Input Tape + Live Status + Execution Trace */}
          <div className="sim-workspace-grid">
            {/* Left: Visual Input Tape & Active State Summary */}
            <div className="sim-tape-card">
              <div className="sim-card-top">
                <span className="sim-card-label">INPUT TAPE</span>
                <span className="tape-pos">
                  {currentSim.on
                    ? `head at position ${Math.min(currentSim.idx, currentSim.chars.length)} / ${currentSim.chars.length}`
                    : `length ${[...currentSim.input].length} · ready`}
                </span>
              </div>

              <div className="tape-cells">
                {(() => {
                  const displayChars = currentSim.on ? currentSim.chars : [...currentSim.input];
                  if (displayChars.length === 0) {
                    return (
                      <div className={`tape-cell ${currentSim.on ? 'current' : ''}`} title="Empty string ε">
                        ε
                      </div>
                    );
                  }
                  return displayChars.map((ch, idx) => {
                    let cls = 'tape-cell';
                    if (currentSim.on) {
                      if (idx < currentSim.idx) cls += ' read';
                      else if (idx === currentSim.idx && !isFinished) cls += ' current';
                    }
                    return (
                      <div key={idx} className={cls}>
                        {ch}
                      </div>
                    );
                  });
                })()}
                <div
                  className={`tape-cell end-marker ${
                    currentSim.on && currentSim.idx >= currentSim.chars.length ? 'current' : ''
                  }`}
                  title="End of input"
                >
                  ⊣
                </div>
              </div>

              {/* Active State(s) & Verdict Banner */}
              <div
                className={`sim-verdict-banner ${
                  currentSim.result === 'accept'
                    ? 'accept'
                    : currentSim.result === 'reject'
                    ? 'reject'
                    : currentSim.on
                    ? 'running'
                    : 'idle'
                }`}
              >
                <div className="verdict-left">
                  {currentSim.result === 'accept' && <CheckCircle2 size={18} />}
                  {currentSim.result === 'reject' && <XCircle size={18} />}
                  <div>
                    <div className="verdict-title">
                      {currentSim.result === 'accept'
                        ? `ACCEPTED "${currentSim.str || 'ε'}"`
                        : currentSim.result === 'reject'
                        ? `REJECTED "${currentSim.str || 'ε'}"`
                        : currentSim.on
                        ? `Simulating "${currentSim.str || 'ε'}" on ${currentMeta.short}`
                        : `Ready to simulate on ${currentMeta.short}`}
                    </div>
                    <div className="verdict-sub">
                      {currentSim.on
                        ? currentSim.activeStates.length > 0
                          ? activeSimTab === 'nfa'
                            ? `Active NFA state set: {${currentSim.activeStates.join(', ')}}`
                            : `Current state: ${currentSim.activeStates[0]}`
                          : 'Active state set: ∅ (dead state)'
                        : `${currentMeta.subtitle} · Press Run or Step to highlight graph live`}
                    </div>
                  </div>
                </div>

                {currentSim.result && (
                  <span className={`verdict-chip ${currentSim.result}`}>
                    {currentSim.result === 'accept' ? '✓ ACCEPT' : '✗ REJECT'}
                  </span>
                )}
              </div>
            </div>

            {/* Right: Timestamped Execution Trace */}
            <div className="sim-trace-card">
              <div className="sim-card-top">
                <span className="sim-card-label">
                  <Terminal size={13} /> EXECUTION TRACE ({currentMeta.short})
                </span>
                <span className="tape-pos">{currentSim.trace.length} entries</span>
              </div>

              <div className="trace-list">
                {currentSim.trace.length === 0 ? (
                  <div className="trace-empty">
                    Click <strong>Run</strong> or <strong>Step</strong> to trace δ-transitions on the{' '}
                    {currentMeta.short}.
                  </div>
                ) : (
                  currentSim.trace.map((entry, idx) => (
                    <div key={idx} className={`trace-row ${entry.type}`}>
                      <span className="trace-time">{entry.time}</span>
                      <span className="trace-msg">{entry.msg}</span>
                    </div>
                  ))
                )}
                <div ref={traceEndRef} />
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
