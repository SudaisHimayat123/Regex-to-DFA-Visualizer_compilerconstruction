import { ArrowRight, Layers, GitBranch, Minimize2, Sparkles } from 'lucide-react';

export default function PipelineSummary({ nfa, dfa, minDfa }) {
  const reductionPct =
    dfa && minDfa && dfa.stateCount > 0
      ? Math.round((minDfa.statesRemoved / dfa.stateCount) * 100)
      : 0;

  return (
    <section className="summary-section glass-card">
      <div className="section-header">
        <div className="section-title-group">
          <Sparkles size={16} className="section-icon" />
          <h2>Pipeline Comparison &amp; Statistics</h2>
        </div>
        <span className="section-sub">
          Live metrics computed from each independently generated automaton
        </span>
      </div>

      {/* Visual Transformation Flow */}
      <div className="pipeline-flow-grid">
        {/* NFA Card */}
        <div className={`stat-stage-card ${nfa ? 'ready' : 'pending'}`}>
          <div className="stage-card-top">
            <span className="stage-kicker">
              <Layers size={13} /> Phase 1 · NFA
            </span>
            <span className={`stage-pill ${nfa ? 'ok' : ''}`}>
              {nfa ? 'Generated' : 'Pending'}
            </span>
          </div>
          <div className="stage-big-num">{nfa ? nfa.stateCount : '—'}</div>
          <div className="stage-unit">states · Thompson&apos;s Construction</div>
          <div className="stage-metrics">
            <div>
              <span>Transitions</span>
              <strong>{nfa ? nfa.transitionCount : '—'}</strong>
            </div>
            <div>
              <span>ε-Transitions</span>
              <strong>{nfa ? nfa.epsTransitionCount : '—'}</strong>
            </div>
            <div>
              <span>Accepting</span>
              <strong>{nfa ? nfa.acceptStates.length : '—'}</strong>
            </div>
          </div>
        </div>

        <div className="flow-connector">
          <ArrowRight size={20} />
          <span>Subset Construction</span>
        </div>

        {/* DFA Card */}
        <div className={`stat-stage-card ${dfa ? 'ready' : 'pending'}`}>
          <div className="stage-card-top">
            <span className="stage-kicker">
              <GitBranch size={13} /> Phase 2 · DFA
            </span>
            <span className={`stage-pill ${dfa ? 'ok' : ''}`}>
              {dfa ? 'Generated' : 'Pending'}
            </span>
          </div>
          <div className="stage-big-num">{dfa ? dfa.stateCount : '—'}</div>
          <div className="stage-unit">states · ε-closure subsets</div>
          <div className="stage-metrics">
            <div>
              <span>Transitions</span>
              <strong>{dfa ? dfa.transitionCount : '—'}</strong>
            </div>
            <div>
              <span>Accepting</span>
              <strong>{dfa ? dfa.acceptStates.length : '—'}</strong>
            </div>
            <div>
              <span>Start</span>
              <strong>{dfa ? dfa.startState : '—'}</strong>
            </div>
          </div>
        </div>

        <div className="flow-connector">
          <ArrowRight size={20} />
          <span>Hopcroft Minimization</span>
        </div>

        {/* Min-DFA Card */}
        <div className={`stat-stage-card highlight ${minDfa ? 'ready' : 'pending'}`}>
          <div className="stage-card-top">
            <span className="stage-kicker">
              <Minimize2 size={13} /> Phase 3 · Min-DFA
            </span>
            <span className={`stage-pill ${minDfa ? 'ok' : ''}`}>
              {minDfa ? 'Generated' : 'Pending'}
            </span>
          </div>
          <div className="stage-big-num">{minDfa ? minDfa.stateCount : '—'}</div>
          <div className="stage-unit">
            states · canonical{' '}
            {minDfa && minDfa.stateCount > 1 ? `q0…q${minDfa.stateCount - 1}` : 'q0'}
          </div>
          <div className="stage-metrics">
            <div>
              <span>Transitions</span>
              <strong>{minDfa ? minDfa.transitionCount : '—'}</strong>
            </div>
            <div>
              <span>Accepting</span>
              <strong>{minDfa ? minDfa.acceptStates.length : '—'}</strong>
            </div>
            <div>
              <span>Removed</span>
              <strong className={minDfa && minDfa.statesRemoved > 0 ? 'accent-green' : ''}>
                {minDfa ? `${minDfa.statesRemoved} (${reductionPct}%)` : '—'}
              </strong>
            </div>
          </div>
        </div>
      </div>

      {/* Hopcroft Partition Refinement Panel */}
      <div className="hopcroft-panel">
        <div className="hopcroft-header">
          <h3>Hopcroft Partition Refinement</h3>
          {minDfa && (
            <span className="hopcroft-badge">
              {minDfa.partitions.length} partition step{minDfa.partitions.length === 1 ? '' : 's'} ·{' '}
              {minDfa.statesRemoved === 0
                ? 'DFA was already minimal'
                : `${minDfa.statesRemoved} redundant state${minDfa.statesRemoved > 1 ? 's' : ''} merged`}
            </span>
          )}
        </div>

        {!minDfa ? (
          <div className="hopcroft-empty">
            Run <strong>Minimize DFA</strong> to inspect Hopcroft&apos;s partition refinement steps (P0, P1, …) and state merges.
          </div>
        ) : (
          <div className="hopcroft-grid">
            <div className="partition-steps">
              {minDfa.partitions.map((p) => (
                <div key={p.step} className="partition-row">
                  <div className="partition-eq">
                    <span className="part-label">{p.label} =</span>
                    <code className="part-sets">
                      {'{ '}
                      {p.groups.map((g) => `{${g.join(', ')}}`).join(', ')}
                      {' }'}
                    </code>
                  </div>
                  <div className="partition-desc">{p.description}</div>
                </div>
              ))}
            </div>

            <div className="merge-list">
              <div className="merge-title">Equivalence Classes &amp; State Mapping</div>
              {minDfa.merges.map((m) => (
                <div key={m.target} className={`merge-item ${m.isMerged ? 'merged' : ''}`}>
                  <code>
                    {m.isMerged
                      ? `${m.from.join(' ≡ ')} → merged into ${m.target}`
                      : `${m.from[0]} → ${m.target}`}
                  </code>
                  {m.isMerged && <span className="merged-pill">Merged</span>}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
