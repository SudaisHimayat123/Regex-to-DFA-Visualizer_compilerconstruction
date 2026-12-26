import { computeEpsilonClosure, EPSILON } from './RegexEngine.js';

/**
 * Formats an elapsed millisecond count as MM:SS.mmm (e.g. 00:00.350)
 */
export function formatTimestamp(ms) {
  const safe = Math.max(0, Math.round(ms));
  const mins = Math.floor(safe / 60000);
  const secs = Math.floor((safe % 60000) / 1000);
  const millis = safe % 1000;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

/**
 * Creates a clean idle simulator state for a given phase ('nfa' | 'dfa' | 'mindfa').
 */
export function createIdleSimState(defaultInput = 'abb') {
  return {
    input: defaultInput,
    on: false,
    auto: false,
    speed: 450,
    str: '',
    chars: [],
    idx: 0,
    activeStates: [], // Array of state labels (e.g. ['s0','s1'] or ['D0'] or ['q0'])
    activeEdges: [],  // Array of { source, target, label }
    visitedStates: [],
    visitedEdges: [],
    dead: false,
    result: null,     // null | 'accept' | 'reject'
    trace: [],        // Array of { time, step, type: 'init'|'step'|'ok'|'fail', msg }
    stepCount: 0,
    elapsedMs: 0,
    automaton: null,  // Snapshot of the automaton at simulation start
  };
}

// ─── NFA Simulator ──────────────────────────────────────────────────────────
export function initNfaSimulation(nfa, rawInput, speed = 450) {
  const chars = [...rawInput];
  const { closure, epsEdges } = computeEpsilonClosure(nfa.states, [nfa.startState]);
  const sortedIds = [...closure].sort((a, b) => a - b);
  const activeLabels = sortedIds.map((id) => `s${id}`);
  const cyEpsEdges = epsEdges.map((e) => ({
    source: `s${e.source}`,
    target: `s${e.target}`,
    label: EPSILON,
  }));

  const trace = [
    {
      time: formatTimestamp(0),
      step: 0,
      type: 'init',
      msg: `start → ε-closure({s${nfa.startState}}) = {${activeLabels.join(', ')}}`,
    },
  ];

  // Empty string resolves immediately
  if (chars.length === 0) {
    const accepted = sortedIds.some((id) => nfa.states.get(id).isAccept);
    const acceptingHits = sortedIds.filter((id) => nfa.states.get(id).isAccept).map((id) => `s${id}`);
    trace.push({
      time: formatTimestamp(0),
      step: 1,
      type: accepted ? 'ok' : 'fail',
      msg: accepted
        ? `ACCEPTED — {${acceptingHits.join(', ')}} ∩ F ≠ ∅ (empty string ε)`
        : `REJECTED — {${activeLabels.join(', ')}} ∩ F = ∅ (empty string ε)`,
    });

    return {
      input: rawInput,
      on: true,
      auto: false,
      speed,
      str: rawInput,
      chars,
      idx: 0,
      activeStates: activeLabels,
      activeEdges: cyEpsEdges,
      visitedStates: [...activeLabels],
      visitedEdges: [...cyEpsEdges],
      dead: false,
      result: accepted ? 'accept' : 'reject',
      trace,
      stepCount: 1,
      elapsedMs: 0,
      automaton: nfa,
    };
  }

  return {
    input: rawInput,
    on: true,
    auto: false,
    speed,
    str: rawInput,
    chars,
    idx: 0,
    activeStates: activeLabels,
    activeEdges: cyEpsEdges,
    visitedStates: [...activeLabels],
    visitedEdges: [...cyEpsEdges],
    dead: false,
    result: null,
    trace,
    stepCount: 0,
    elapsedMs: 0,
    automaton: nfa,
  };
}

export function stepNfaSimulation(prev) {
  if (!prev.on || prev.result !== null || prev.dead || !prev.automaton) {
    return prev;
  }

  const nfa = prev.automaton;
  const nextStep = prev.stepCount + 1;
  const nextElapsed = prev.elapsedMs + prev.speed;

  // All characters consumed -> check acceptance
  if (prev.idx >= prev.chars.length) {
    const activeIds = prev.activeStates.map((lbl) => Number(lbl.slice(1)));
    const acceptingHits = activeIds.filter((id) => nfa.states.get(id)?.isAccept).map((id) => `s${id}`);
    const accepted = acceptingHits.length > 0;
    return {
      ...prev,
      auto: false,
      result: accepted ? 'accept' : 'reject',
      stepCount: nextStep,
      elapsedMs: nextElapsed,
      trace: [
        ...prev.trace,
        {
          time: formatTimestamp(nextElapsed),
          step: nextStep,
          type: accepted ? 'ok' : 'fail',
          msg: accepted
            ? `ACCEPTED — {${acceptingHits.join(', ')}} ∩ F ≠ ∅`
            : `REJECTED — {${prev.activeStates.join(', ')}} ∩ F = ∅`,
        },
      ],
    };
  }

  const ch = prev.chars[prev.idx];
  const curIds = prev.activeStates.map((lbl) => Number(lbl.slice(1)));

  // Check if symbol is in alphabet
  if (!nfa.alphabet.includes(ch)) {
    return {
      ...prev,
      activeStates: [],
      activeEdges: [],
      dead: true,
      auto: false,
      result: 'reject',
      stepCount: nextStep,
      elapsedMs: nextElapsed,
      trace: [
        ...prev.trace,
        {
          time: formatTimestamp(nextElapsed),
          step: nextStep,
          type: 'fail',
          msg: `REJECTED — symbol '${ch}' ∉ Σ = {${nfa.alphabet.join(', ') || '∅'}}`,
        },
      ],
    };
  }

  // Compute move(active, ch)
  const moveSet = new Set();
  const directEdges = [];
  for (const id of curIds) {
    const st = nfa.states.get(id);
    if (st && st.transitions[ch]) {
      for (const tgt of st.transitions[ch]) {
        moveSet.add(tgt);
        directEdges.push({ source: `s${id}`, target: `s${tgt}`, label: ch });
      }
    }
  }

  if (moveSet.size === 0) {
    return {
      ...prev,
      activeStates: [],
      activeEdges: [],
      dead: true,
      auto: false,
      result: 'reject',
      stepCount: nextStep,
      elapsedMs: nextElapsed,
      trace: [
        ...prev.trace,
        {
          time: formatTimestamp(nextElapsed),
          step: nextStep,
          type: 'fail',
          msg: `δ_NFA({${prev.activeStates.join(', ')}}, '${ch}') → ∅ (dead) · REJECTED`,
        },
      ],
    };
  }

  // Compute ε-closure(moveSet)
  const { closure, epsEdges } = computeEpsilonClosure(nfa.states, moveSet);
  const nextIds = [...closure].sort((a, b) => a - b);
  const nextLabels = nextIds.map((id) => `s${id}`);
  const moveLabels = [...moveSet].sort((a, b) => a - b).map((id) => `s${id}`);

  const cyEpsEdges = epsEdges.map((e) => ({
    source: `s${e.source}`,
    target: `s${e.target}`,
    label: EPSILON,
  }));
  const stepEdges = [...directEdges, ...cyEpsEdges];

  const visitedStateSet = new Set([...prev.visitedStates, ...nextLabels]);
  const visitedEdges = [...prev.visitedEdges, ...stepEdges];
  const nextIdx = prev.idx + 1;

  const nextTrace = [
    ...prev.trace,
    {
      time: formatTimestamp(nextElapsed),
      step: nextStep,
      type: 'step',
      msg: `δ_NFA({${prev.activeStates.join(', ')}}, '${ch}') = {${moveLabels.join(', ')}} → ε-closure = {${nextLabels.join(', ')}}`,
    },
  ];

  // If this was the final character, evaluate acceptance right away so user sees clean verdict
  if (nextIdx >= prev.chars.length) {
    const acceptingHits = nextIds.filter((id) => nfa.states.get(id)?.isAccept).map((id) => `s${id}`);
    const accepted = acceptingHits.length > 0;
    nextTrace.push({
      time: formatTimestamp(nextElapsed),
      step: nextStep + 1,
      type: accepted ? 'ok' : 'fail',
      msg: accepted
        ? `ACCEPTED — {${acceptingHits.join(', ')}} ∩ F ≠ ∅`
        : `REJECTED — {${nextLabels.join(', ')}} ∩ F = ∅`,
    });
    return {
      ...prev,
      idx: nextIdx,
      activeStates: nextLabels,
      activeEdges: stepEdges,
      visitedStates: [...visitedStateSet],
      visitedEdges,
      auto: false,
      result: accepted ? 'accept' : 'reject',
      stepCount: nextStep + 1,
      elapsedMs: nextElapsed,
      trace: nextTrace,
    };
  }

  return {
    ...prev,
    idx: nextIdx,
    activeStates: nextLabels,
    activeEdges: stepEdges,
    visitedStates: [...visitedStateSet],
    visitedEdges,
    stepCount: nextStep,
    elapsedMs: nextElapsed,
    trace: nextTrace,
  };
}

// ─── Deterministic Automaton Simulator (DFA & Minimized DFA) ────────────────
export function initDetSimulation(automaton, rawInput, speed = 450, isDfa = false) {
  const chars = [...rawInput];
  const startId = automaton.startState;
  const startObj = automaton.states.get(startId);
  const subsetNote = isDfa && startObj?.nfaLabels ? ` (NFA: {${startObj.nfaLabels.join(', ')}})` : '';

  const trace = [
    {
      time: formatTimestamp(0),
      step: 0,
      type: 'init',
      msg: `start → ${startId}${subsetNote}`,
    },
  ];

  if (chars.length === 0) {
    const accepted = Boolean(startObj?.isAccept);
    trace.push({
      time: formatTimestamp(0),
      step: 1,
      type: accepted ? 'ok' : 'fail',
      msg: accepted
        ? `ACCEPTED — ${startId} ∈ F (empty string ε)`
        : `REJECTED — ${startId} ∉ F (empty string ε)`,
    });

    return {
      input: rawInput,
      on: true,
      auto: false,
      speed,
      str: rawInput,
      chars,
      idx: 0,
      activeStates: [startId],
      activeEdges: [],
      visitedStates: [startId],
      visitedEdges: [],
      dead: false,
      result: accepted ? 'accept' : 'reject',
      trace,
      stepCount: 1,
      elapsedMs: 0,
      automaton,
    };
  }

  return {
    input: rawInput,
    on: true,
    auto: false,
    speed,
    str: rawInput,
    chars,
    idx: 0,
    activeStates: [startId],
    activeEdges: [],
    visitedStates: [startId],
    visitedEdges: [],
    dead: false,
    result: null,
    trace,
    stepCount: 0,
    elapsedMs: 0,
    automaton,
  };
}

export function stepDetSimulation(prev, isDfa = false) {
  if (!prev.on || prev.result !== null || prev.dead || !prev.automaton) {
    return prev;
  }

  const automaton = prev.automaton;
  const curId = prev.activeStates[0];
  const curObj = automaton.states.get(curId);
  const nextStep = prev.stepCount + 1;
  const nextElapsed = prev.elapsedMs + prev.speed;

  if (prev.idx >= prev.chars.length) {
    const accepted = Boolean(curObj?.isAccept);
    return {
      ...prev,
      auto: false,
      result: accepted ? 'accept' : 'reject',
      stepCount: nextStep,
      elapsedMs: nextElapsed,
      trace: [
        ...prev.trace,
        {
          time: formatTimestamp(nextElapsed),
          step: nextStep,
          type: accepted ? 'ok' : 'fail',
          msg: accepted ? `ACCEPTED — ${curId} ∈ F` : `REJECTED — ${curId} ∉ F`,
        },
      ],
    };
  }

  const ch = prev.chars[prev.idx];

  if (!automaton.alphabet.includes(ch)) {
    return {
      ...prev,
      activeEdges: [],
      dead: true,
      auto: false,
      result: 'reject',
      stepCount: nextStep,
      elapsedMs: nextElapsed,
      trace: [
        ...prev.trace,
        {
          time: formatTimestamp(nextElapsed),
          step: nextStep,
          type: 'fail',
          msg: `REJECTED — symbol '${ch}' ∉ Σ = {${automaton.alphabet.join(', ') || '∅'}}`,
        },
      ],
    };
  }

  const nxtId = curObj ? curObj.trans[ch] : undefined;

  if (nxtId === undefined) {
    return {
      ...prev,
      activeEdges: [],
      dead: true,
      auto: false,
      result: 'reject',
      stepCount: nextStep,
      elapsedMs: nextElapsed,
      trace: [
        ...prev.trace,
        {
          time: formatTimestamp(nextElapsed),
          step: nextStep,
          type: 'fail',
          msg: `δ(${curId}, '${ch}') → ∅ (dead state) · REJECTED`,
        },
      ],
    };
  }

  const nxtObj = automaton.states.get(nxtId);
  const edge = { source: curId, target: nxtId, label: ch };
  const visitedStateSet = new Set([...prev.visitedStates, nxtId]);
  const visitedEdges = [...prev.visitedEdges, edge];
  const nextIdx = prev.idx + 1;
  const subsetNote = isDfa && nxtObj?.nfaLabels ? ` {${nxtObj.nfaLabels.join(',')}}` : '';

  const nextTrace = [
    ...prev.trace,
    {
      time: formatTimestamp(nextElapsed),
      step: nextStep,
      type: 'step',
      msg: `δ(${curId}, '${ch}') → ${nxtId}${subsetNote}`,
    },
  ];

  if (nextIdx >= prev.chars.length) {
    const accepted = Boolean(nxtObj?.isAccept);
    nextTrace.push({
      time: formatTimestamp(nextElapsed),
      step: nextStep + 1,
      type: accepted ? 'ok' : 'fail',
      msg: accepted ? `ACCEPTED — ${nxtId} ∈ F` : `REJECTED — ${nxtId} ∉ F`,
    });
    return {
      ...prev,
      idx: nextIdx,
      activeStates: [nxtId],
      activeEdges: [edge],
      visitedStates: [...visitedStateSet],
      visitedEdges,
      auto: false,
      result: accepted ? 'accept' : 'reject',
      stepCount: nextStep + 1,
      elapsedMs: nextElapsed,
      trace: nextTrace,
    };
  }

  return {
    ...prev,
    idx: nextIdx,
    activeStates: [nxtId],
    activeEdges: [edge],
    visitedStates: [...visitedStateSet],
    visitedEdges,
    stepCount: nextStep,
    elapsedMs: nextElapsed,
    trace: nextTrace,
  };
}

// ─── Synchronous Evaluators (used for Automated Equivalence Tests) ──────────
export function evaluateNFA(nfa, str) {
  let state = initNfaSimulation(nfa, str, 0);
  while (state.result === null) {
    state = stepNfaSimulation(state);
  }
  return state.result === 'accept';
}

export function evaluateDFA(dfa, str) {
  let state = initDetSimulation(dfa, str, 0, true);
  while (state.result === null) {
    state = stepDetSimulation(state, true);
  }
  return state.result === 'accept';
}

export function evaluateMinDFA(minDfa, str) {
  let state = initDetSimulation(minDfa, str, 0, false);
  while (state.result === null) {
    state = stepDetSimulation(state, false);
  }
  return state.result === 'accept';
}
