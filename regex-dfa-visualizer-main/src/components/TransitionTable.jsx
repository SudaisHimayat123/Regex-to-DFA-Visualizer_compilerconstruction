import { EPSILON } from '../core/RegexEngine';

export default function TransitionTable({ phase, automaton, activeStates = [] }) {
  if (!automaton || !automaton.states) return null;

  const activeSet = new Set(activeStates);
  const alphabet = automaton.alphabet || [];

  if (phase === 'nfa') {
    const columns = [...alphabet, EPSILON];
    const entries = [...automaton.states.values()];

    return (
      <div className="phase-table-wrap">
        <div className="phase-meta-bar">
          <span className="meta-pill start">
            Start: <code>{automaton.startLabel}</code>
          </span>
          <span className="meta-pill accept">
            Accept: <code>{automaton.acceptLabels.join(', ')}</code>
          </span>
          <span className="meta-pill">
            States: <code>{automaton.stateCount}</code>
          </span>
          <span className="meta-pill">
            Transitions: <code>{automaton.transitionCount}</code> ({automaton.epsTransitionCount} ε)
          </span>
        </div>

        <div className="table-scroll">
          <table className="delta-table">
            <thead>
              <tr>
                <th className="col-state">δ (NFA)</th>
                {columns.map((sym) => (
                  <th key={sym} className={sym === EPSILON ? 'col-eps' : ''}>
                    {sym}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {entries.map((st) => {
                const isActive = activeSet.has(st.label);
                return (
                  <tr key={st.id} className={isActive ? 'row-active' : ''}>
                    <td className="state-cell">
                      <span className="state-markers">
                        {st.isStart && (
                          <span className="marker-start" title="Start State">
                            →
                          </span>
                        )}
                        {st.isAccept && (
                          <span className="marker-accept" title="Accepting State">
                            *
                          </span>
                        )}
                      </span>
                      <span className="state-name">{st.label}</span>
                    </td>
                    {columns.map((sym) => {
                      const targets = st.transitions[sym]
                        ? [...st.transitions[sym]].sort((a, b) => a - b).map((t) => `s${t}`)
                        : [];
                      return (
                        <td key={sym} className={targets.length ? 'cell-val' : 'cell-empty'}>
                          {targets.length ? `{${targets.join(', ')}}` : '∅'}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (phase === 'dfa') {
    const entries = [...automaton.states.values()];

    return (
      <div className="phase-table-wrap">
        <div className="phase-meta-bar">
          <span className="meta-pill start">
            Start: <code>{automaton.startState}</code>
          </span>
          <span className="meta-pill accept">
            Accept: <code>{automaton.acceptStates.length ? automaton.acceptStates.join(', ') : '∅'}</code>
          </span>
          <span className="meta-pill">
            States: <code>{automaton.stateCount}</code>
          </span>
          <span className="meta-pill">
            Transitions: <code>{automaton.transitionCount}</code>
          </span>
        </div>

        {automaton.warning && <div className="phase-warning">{automaton.warning}</div>}

        <div className="table-scroll">
          <table className="delta-table">
            <thead>
              <tr>
                <th className="col-state">δ (DFA)</th>
                <th className="col-subset">NFA Subset (ε-closure)</th>
                {alphabet.map((sym) => (
                  <th key={sym}>{sym}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {entries.map((st) => {
                const isActive = activeSet.has(st.id);
                return (
                  <tr key={st.id} className={isActive ? 'row-active' : ''}>
                    <td className="state-cell">
                      <span className="state-markers">
                        {st.isStart && (
                          <span className="marker-start" title="Start State">
                            →
                          </span>
                        )}
                        {st.isAccept && (
                          <span className="marker-accept" title="Accepting State">
                            *
                          </span>
                        )}
                      </span>
                      <span className="state-name">{st.id}</span>
                    </td>
                    <td className="subset-cell">
                      <code>{`{${st.nfaLabels.join(', ')}}`}</code>
                    </td>
                    {alphabet.map((sym) => {
                      const tgt = st.trans[sym];
                      return (
                        <td key={sym} className={tgt ? 'cell-val' : 'cell-empty'}>
                          {tgt || '∅'}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // Minimized DFA
  const entries = [...automaton.states.values()];
  return (
    <div className="phase-table-wrap">
      <div className="phase-meta-bar">
        <span className="meta-pill start">
          Start: <code>{automaton.startState}</code>
        </span>
        <span className="meta-pill accept">
          Accept: <code>{automaton.acceptStates.length ? automaton.acceptStates.join(', ') : '∅'}</code>
        </span>
        <span className="meta-pill">
          States: <code>{automaton.stateCount}</code>
        </span>
        <span className="meta-pill">
          Removed: <code>{automaton.statesRemoved}</code>
        </span>
      </div>

      <div className="table-scroll">
        <table className="delta-table">
          <thead>
            <tr>
              <th className="col-state">δ (Min-DFA)</th>
              <th className="col-subset">Merged DFA States</th>
              {alphabet.map((sym) => (
                <th key={sym}>{sym}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {entries.map((st) => {
              const isActive = activeSet.has(st.id);
              const isMerged = st.mergedDfaStates.length > 1;
              return (
                <tr key={st.id} className={isActive ? 'row-active' : ''}>
                  <td className="state-cell">
                    <span className="state-markers">
                      {st.isStart && (
                        <span className="marker-start" title="Start State">
                          →
                        </span>
                      )}
                      {st.isAccept && (
                        <span className="marker-accept" title="Accepting State">
                          *
                        </span>
                      )}
                    </span>
                    <span className="state-name">{st.id}</span>
                  </td>
                  <td className="subset-cell">
                    <code className={isMerged ? 'merged-tag' : ''}>
                      {`{${st.mergedDfaStates.join(', ')}}`}
                    </code>
                  </td>
                  {alphabet.map((sym) => {
                    const tgt = st.trans[sym];
                    return (
                      <td key={sym} className={tgt ? 'cell-val' : 'cell-empty'}>
                        {tgt || '∅'}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
