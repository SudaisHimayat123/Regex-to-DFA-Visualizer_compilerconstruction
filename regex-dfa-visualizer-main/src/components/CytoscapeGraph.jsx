import { useEffect, useRef } from 'react';
import cytoscape from 'cytoscape';
import dagre from 'cytoscape-dagre';
import { EPSILON } from '../core/RegexEngine';

cytoscape.use(dagre);

/**
 * Generates Cytoscape stylesheet tailored for either 'dark' (default UI / dark PNG)
 * or 'light' (white PNG export).
 */
export function getCytoscapeStyle(theme = 'dark') {
  const isDark = theme === 'dark';

  const nodeBg = isDark ? '#141b3a' : '#f8fafc';
  const nodeBorder = isDark ? '#6366f1' : '#4f46e5';
  const nodeText = isDark ? '#f1f5f9' : '#0f172a';

  const startBg = isDark ? '#1e2952' : '#eef2ff';
  const startBorder = isDark ? '#60a5fa' : '#2563eb';

  const acceptBg = isDark ? '#0d2e2b' : '#ecfdf5';
  const acceptBorder = isDark ? '#34d399' : '#059669';

  const edgeColor = isDark ? '#64748b' : '#94a3b8';
  const edgeText = isDark ? '#e2e8f0' : '#334155';
  const edgeLabelBg = isDark ? '#0d132c' : '#ffffff';

  const epsColor = isDark ? '#818cf8' : '#6366f1';

  return [
    {
      selector: 'node',
      style: {
        'background-color': nodeBg,
        'border-width': 2.5,
        'border-color': nodeBorder,
        'label': 'data(label)',
        'color': nodeText,
        'text-valign': 'center',
        'text-halign': 'center',
        'font-size': '13px',
        'font-family': 'JetBrains Mono, monospace',
        'font-weight': '600',
        'width': '48px',
        'height': '48px',
        'transition-property': 'background-color, border-color, border-width, width, height, outline-color',
        'transition-duration': '0.25s',
      },
    },
    {
      selector: 'node[?isStartAnchor]',
      style: {
        'width': '1px',
        'height': '1px',
        'background-opacity': 0,
        'border-width': 0,
        'label': '',
        'events': 'no',
      },
    },
    {
      selector: 'node[?isStart]',
      style: {
        'background-color': startBg,
        'border-color': startBorder,
        'border-width': 3,
      },
    },
    {
      // Double-circle styling for accepting states using outer outline ring
      selector: 'node[?isAccept]',
      style: {
        'background-color': acceptBg,
        'border-color': acceptBorder,
        'border-width': 2.5,
        'outline-width': 2.5,
        'outline-color': acceptBorder,
        'outline-offset': 4,
        'outline-style': 'solid',
      },
    },
    {
      selector: 'node.visited',
      style: {
        'background-color': isDark ? '#2a2210' : '#fffbeb',
        'border-color': '#f59e0b',
        'color': isDark ? '#fde68a' : '#b45309',
      },
    },
    {
      selector: 'node.hl',
      style: {
        'background-color': isDark ? '#2e1a4a' : '#fce7f3',
        'border-color': '#f472b6',
        'border-width': 4,
        'color': isDark ? '#ffffff' : '#be185d',
        'width': '54px',
        'height': '54px',
        'font-weight': '700',
        'z-index': 100,
      },
    },
    {
      selector: 'node[?isAccept].hl',
      style: {
        'border-color': '#34d399',
        'outline-color': '#34d399',
        'background-color': isDark ? '#0f4c3a' : '#d1fae5',
      },
    },
    {
      selector: 'node.dead',
      style: {
        'background-color': isDark ? '#3b1118' : '#fee2e2',
        'border-color': '#ef4444',
        'border-width': 3.5,
        'color': isDark ? '#fca5a5' : '#b91c1c',
        'z-index': 100,
      },
    },
    {
      selector: 'edge',
      style: {
        'width': 2,
        'line-color': edgeColor,
        'target-arrow-color': edgeColor,
        'target-arrow-shape': 'triangle',
        'arrow-scale': 1.1,
        'curve-style': 'bezier',
        'label': 'data(label)',
        'font-size': '12px',
        'font-family': 'JetBrains Mono, monospace',
        'font-weight': '600',
        'color': edgeText,
        'text-background-color': edgeLabelBg,
        'text-background-opacity': isDark ? 0.9 : 0.95,
        'text-background-padding': '4px',
        'text-background-shape': 'roundrectangle',
        'control-point-step-size': 48,
        'transition-property': 'line-color, width, target-arrow-color, color',
        'transition-duration': '0.25s',
      },
    },
    {
      selector: 'edge[?isStartEdge]',
      style: {
        'line-color': startBorder,
        'target-arrow-color': startBorder,
        'width': 2.5,
        'color': startBorder,
        'font-size': '11px',
        'font-weight': '700',
        'text-margin-y': -10,
      },
    },
    {
      selector: `edge[label="${EPSILON}"]`,
      style: {
        'line-style': 'dashed',
        'line-dash-pattern': [6, 4],
        'line-color': epsColor,
        'target-arrow-color': epsColor,
        'color': isDark ? '#a5b4fc' : '#4f46e5',
        'width': 1.75,
      },
    },
    {
      selector: 'edge.visited',
      style: {
        'line-color': '#f59e0b',
        'target-arrow-color': '#f59e0b',
        'color': '#fbbf24',
        'width': 2.5,
      },
    },
    {
      selector: 'edge.hl',
      style: {
        'line-color': '#f472b6',
        'target-arrow-color': '#f472b6',
        'color': '#f472b6',
        'width': 3.5,
        'z-index': 100,
      },
    },
  ];
}

/**
 * Builds Cytoscape node/edge elements for a specific phase ('nfa' | 'dfa' | 'mindfa').
 * Uses clean state labels directly as node IDs so highlighting is exact and unambiguous.
 */
export function buildCytoscapeElements(phase, automaton) {
  if (!automaton || !automaton.states) return [];

  const nodes = [];
  const edges = [];

  if (phase === 'nfa') {
    // NFA: merge multiple symbols between same (source, target) EXCEPT keep ε distinct for dashed styling
    const edgeMap = new Map();

    for (const [id, st] of automaton.states) {
      const nodeId = `s${id}`;
      nodes.push({
        data: {
          id: nodeId,
          label: nodeId,
          isStart: st.isStart,
          isAccept: st.isAccept,
        },
      });

      for (const [sym, targets] of Object.entries(st.transitions)) {
        for (const tgtId of targets) {
          const tgtNodeId = `s${tgtId}`;
          const isEps = sym === EPSILON;
          const key = isEps ? `${nodeId}|${tgtNodeId}|EPS` : `${nodeId}|${tgtNodeId}|SYM`;
          if (!edgeMap.has(key)) {
            edgeMap.set(key, { source: nodeId, target: tgtNodeId, syms: [] });
          }
          edgeMap.get(key).syms.push(sym);
        }
      }
    }

    let ei = 0;
    for (const { source, target, syms } of edgeMap.values()) {
      const sorted = [...new Set(syms)].sort();
      edges.push({
        data: {
          id: `nfa_e_${ei++}`,
          source,
          target,
          label: sorted.join(', '),
          symbols: sorted,
        },
      });
    }

    const startId = `s${automaton.startState}`;
    nodes.push({ data: { id: '__start_anchor', label: '', isStartAnchor: true } });
    edges.push({
      data: {
        id: '__start_edge',
        source: '__start_anchor',
        target: startId,
        label: 'start',
        isStartEdge: true,
      },
    });
  } else if (phase === 'dfa' || phase === 'mindfa') {
    const edgeMap = new Map();

    for (const [id, st] of automaton.states) {
      nodes.push({
        data: {
          id,
          label: id,
          isStart: st.isStart,
          isAccept: st.isAccept,
        },
      });

      for (const [sym, tgtId] of Object.entries(st.trans)) {
        const key = `${id}|${tgtId}`;
        if (!edgeMap.has(key)) {
          edgeMap.set(key, { source: id, target: tgtId, syms: [] });
        }
        edgeMap.get(key).syms.push(sym);
      }
    }

    let ei = 0;
    for (const { source, target, syms } of edgeMap.values()) {
      const sorted = [...new Set(syms)].sort();
      edges.push({
        data: {
          id: `${phase}_e_${ei++}`,
          source,
          target,
          label: sorted.join(', '),
          symbols: sorted,
        },
      });
    }

    if (automaton.startState) {
      nodes.push({ data: { id: '__start_anchor', label: '', isStartAnchor: true } });
      edges.push({
        data: {
          id: '__start_edge',
          source: '__start_anchor',
          target: automaton.startState,
          label: 'start',
          isStartEdge: true,
        },
      });
    }
  }

  return [...nodes, ...edges];
}

/**
 * Offsets parallel and opposite-direction (bidirectional) edges cleanly,
 * and configures self-loops so labels never collide.
 */
export function applyEdgeCurving(cy) {
  const pairGroups = new Map();
  const directedSet = new Set();

  cy.edges().forEach((e) => {
    if (e.data('isStartEdge')) return;
    const s = e.data('source');
    const t = e.data('target');
    directedSet.add(`${s}->${t}`);

    const sameDirKey = `${s}->${t}`;
    if (!pairGroups.has(sameDirKey)) pairGroups.set(sameDirKey, []);
    pairGroups.get(sameDirKey).push(e);
  });

  for (const [, group] of pairGroups) {
    const first = group[0];
    const s = first.data('source');
    const t = first.data('target');

    if (s === t) {
      // Self-loop(s)
      group.forEach((e, idx) => {
        e.style({
          'curve-style': 'loop',
          'loop-direction': idx === 0 ? '0deg' : `${idx * 45}deg`,
          'loop-sweep': '55deg',
          'control-point-step-size': 46 + idx * 18,
        });
      });
      continue;
    }

    const hasReverse = directedSet.has(`${t}->${s}`);

    if (group.length > 1) {
      group.forEach((e, idx) => {
        const sign = idx % 2 === 0 ? 1 : -1;
        const mag = Math.ceil((idx + 1) / 2) * 34;
        e.style({
          'curve-style': 'unbundled-bezier',
          'control-point-distances': [sign * mag],
          'control-point-weights': [0.5],
        });
      });
    } else if (hasReverse) {
      // Curve opposite edges apart cleanly
      first.style({
        'curve-style': 'unbundled-bezier',
        'control-point-distances': [32],
        'control-point-weights': [0.5],
      });
    }
  }
}

export const DAGRE_LAYOUT_OPTS = {
  name: 'dagre',
  rankDir: 'LR',
  nodeSep: 55,
  rankSep: 85,
  edgeSep: 18,
  animate: true,
  animationDuration: 350,
  animationEasing: 'ease-out',
  fit: true,
  padding: 40,
};

export default function CytoscapeGraph({ phase, automaton, cyRef, simState }) {
  const containerRef = useRef(null);
  const localCyRef = useRef(null);

  // Initialize Cytoscape instance once
  useEffect(() => {
    if (!containerRef.current) return;

    const cy = cytoscape({
      container: containerRef.current,
      style: getCytoscapeStyle('dark'),
      layout: { name: 'preset' },
      userZoomingEnabled: true,
      userPanningEnabled: true,
      boxSelectionEnabled: false,
      minZoom: 0.2,
      maxZoom: 3.0,
    });

    localCyRef.current = cy;
    if (cyRef) cyRef.current = cy;

    // Resize observer so graph refits smoothly if panel resizes
    const ro = new ResizeObserver(() => {
      cy.resize();
    });
    ro.observe(containerRef.current);

    return () => {
      ro.disconnect();
      if (cyRef && cyRef.current === cy) cyRef.current = null;
      localCyRef.current = null;
      cy.destroy();
    };
  }, [cyRef]);

  // Rebuild graph when phase or automaton changes
  useEffect(() => {
    const cy = localCyRef.current;
    if (!cy) return;

    cy.elements().remove();
    if (!automaton) return;

    const elements = buildCytoscapeElements(phase, automaton);
    cy.add(elements);
    applyEdgeCurving(cy);

    const layout = cy.layout(DAGRE_LAYOUT_OPTS);
    layout.run();
  }, [phase, automaton]);

  // Apply simulation highlighting (active states, active edges, visited, dead)
  useEffect(() => {
    const cy = localCyRef.current;
    if (!cy) return;

    cy.elements().removeClass('hl visited dead');

    if (!simState || !simState.on) return;

    // 1. Mark visited states
    for (const stId of simState.visitedStates || []) {
      const node = cy.getElementById(stId);
      if (node.nonempty()) node.addClass('visited');
    }

    // 2. Mark visited edges
    for (const ve of simState.visitedEdges || []) {
      cy.edges().forEach((e) => {
        if (e.data('source') === ve.source && e.data('target') === ve.target) {
          const syms = e.data('symbols') || [];
          if (!ve.label || syms.includes(ve.label)) {
            e.addClass('visited');
          }
        }
      });
    }

    // 3. Mark currently active state(s)
    for (const stId of simState.activeStates || []) {
      const node = cy.getElementById(stId);
      if (node.nonempty()) {
        node.removeClass('visited');
        node.addClass(simState.dead ? 'dead' : 'hl');
      }
    }

    // 4. Mark dead state if simulation died with no active states (e.g. NFA dead)
    if (simState.dead && (!simState.activeStates || simState.activeStates.length === 0)) {
      for (const stId of simState.visitedStates || []) {
        const node = cy.getElementById(stId);
        if (node.nonempty()) node.addClass('dead');
      }
    }

    // 5. Mark active transition edge(s) just traversed
    for (const ae of simState.activeEdges || []) {
      cy.edges().forEach((e) => {
        if (e.data('source') === ae.source && e.data('target') === ae.target) {
          const syms = e.data('symbols') || [];
          if (!ae.label || syms.includes(ae.label)) {
            e.removeClass('visited');
            e.addClass('hl');
          }
        }
      });
    }
  }, [simState, phase, automaton]);

  return <div ref={containerRef} className="cy-container" />;
}
