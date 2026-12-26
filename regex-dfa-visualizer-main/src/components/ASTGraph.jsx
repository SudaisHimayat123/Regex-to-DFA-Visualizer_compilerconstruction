import { useEffect, useRef } from 'react';
import cytoscape from 'cytoscape';
import dagre from 'cytoscape-dagre';

cytoscape.use(dagre);

function buildAstElements(root) {
  if (!root) return [];
  const nodes = [];
  const edges = [];

  const visit = (node) => {
    let label = node.type;
    let kind = 'op';

    if (node.type === 'Literal') {
      label = `'${node.value}'`;
      kind = 'literal';
    } else if (node.type === 'Epsilon') {
      label = 'ε';
      kind = 'epsilon';
    } else if (node.type === 'Union') {
      label = 'Union (|)';
      kind = 'union';
    } else if (node.type === 'Concat') {
      label = 'Concat (·)';
      kind = 'concat';
    } else if (node.type === 'Star' || node.type === 'Plus' || node.type === 'Optional') {
      label = `${node.type} (${node.operator})`;
      kind = 'quant';
    }

    nodes.push({
      data: {
        id: node.id,
        label,
        kind,
        pos: node.position,
      },
    });

    if (node.operand) {
      edges.push({
        data: {
          id: `${node.id}->${node.operand.id}`,
          source: node.id,
          target: node.operand.id,
          edgeLabel: '',
        },
      });
      visit(node.operand);
    }

    if (node.left) {
      edges.push({
        data: {
          id: `${node.id}->${node.left.id}`,
          source: node.id,
          target: node.left.id,
          edgeLabel: 'L',
        },
      });
      visit(node.left);
    }

    if (node.right) {
      edges.push({
        data: {
          id: `${node.id}->${node.right.id}`,
          source: node.id,
          target: node.right.id,
          edgeLabel: 'R',
        },
      });
      visit(node.right);
    }
  };

  visit(root);
  return [...nodes, ...edges];
}

const AST_STYLE = [
  {
    selector: 'node',
    style: {
      shape: 'round-rectangle',
      width: 'label',
      height: '32px',
      padding: '10px',
      'background-color': '#18224a',
      'border-width': 2,
      'border-color': '#6366f1',
      label: 'data(label)',
      color: '#f8fafc',
      'text-valign': 'center',
      'text-halign': 'center',
      'font-family': 'JetBrains Mono, monospace',
      'font-size': '12px',
      'font-weight': '600',
    },
  },
  {
    selector: 'node[kind="union"]',
    style: {
      'background-color': '#2c194d',
      'border-color': '#a78bfa',
      color: '#ede9fe',
    },
  },
  {
    selector: 'node[kind="concat"]',
    style: {
      'background-color': '#162a4f',
      'border-color': '#38bdf8',
      color: '#e0f2fe',
    },
  },
  {
    selector: 'node[kind="quant"]',
    style: {
      'background-color': '#3b1c3b',
      'border-color': '#f472b6',
      color: '#fce7f3',
    },
  },
  {
    selector: 'node[kind="literal"]',
    style: {
      shape: 'ellipse',
      width: '38px',
      height: '38px',
      padding: '0px',
      'background-color': '#0d2e2b',
      'border-color': '#34d399',
      color: '#d1fae5',
    },
  },
  {
    selector: 'node[kind="epsilon"]',
    style: {
      shape: 'ellipse',
      width: '38px',
      height: '38px',
      padding: '0px',
      'background-color': '#2e2412',
      'border-color': '#fbbf24',
      color: '#fef3c7',
    },
  },
  {
    selector: 'edge',
    style: {
      width: 2,
      'line-color': '#64748b',
      'target-arrow-color': '#64748b',
      'target-arrow-shape': 'triangle',
      'arrow-scale': 0.9,
      'curve-style': 'bezier',
      label: 'data(edgeLabel)',
      'font-family': 'JetBrains Mono, monospace',
      'font-size': '10px',
      'font-weight': '700',
      color: '#94a3b8',
      'text-background-color': '#090e22',
      'text-background-opacity': 0.9,
      'text-background-padding': '2px',
    },
  },
];

export default function ASTGraph({ ast, astCyRef }) {
  const containerRef = useRef(null);
  const localCyRef = useRef(null);

  useEffect(() => {
    if (!containerRef.current) return;

    const cy = cytoscape({
      container: containerRef.current,
      style: AST_STYLE,
      layout: { name: 'preset' },
      userZoomingEnabled: true,
      userPanningEnabled: true,
      boxSelectionEnabled: false,
      minZoom: 0.25,
      maxZoom: 2.5,
    });

    localCyRef.current = cy;
    if (astCyRef) astCyRef.current = cy;

    const ro = new ResizeObserver(() => {
      cy.resize();
    });
    ro.observe(containerRef.current);

    return () => {
      ro.disconnect();
      if (astCyRef && astCyRef.current === cy) astCyRef.current = null;
      localCyRef.current = null;
      cy.destroy();
    };
  }, [astCyRef]);

  useEffect(() => {
    const cy = localCyRef.current;
    if (!cy) return;

    cy.elements().remove();
    if (!ast) return;

    const elements = buildAstElements(ast);
    cy.add(elements);

    cy.layout({
      name: 'dagre',
      rankDir: 'TB',
      nodeSep: 36,
      rankSep: 48,
      animate: true,
      animationDuration: 260,
      fit: true,
      padding: 26,
    }).run();
  }, [ast]);

  return <div ref={containerRef} className="ast-cy-container" />;
}
