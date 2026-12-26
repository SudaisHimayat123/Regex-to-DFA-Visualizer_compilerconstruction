import { useState, useRef } from 'react';
import {
  ScanText,
  GitFork,
  BookOpen,
  CheckCircle2,
  XCircle,
  Clock,
  Maximize2,
  ZoomIn,
  ZoomOut,
  ChevronDown,
  ChevronUp,
  Loader2,
} from 'lucide-react';
import { CUP_GRAMMAR_RULES } from '../core/RegexEngine';
import ASTGraph from './ASTGraph';

function tokenBadgeClass(type) {
  switch (type) {
    case 'SYMBOL':
      return 'tok-symbol';
    case 'EPSILON':
      return 'tok-epsilon';
    case 'UNION':
      return 'tok-union';
    case 'STAR':
    case 'PLUS':
    case 'OPTIONAL':
      return 'tok-quant';
    case 'LPAREN':
    case 'RPAREN':
      return 'tok-paren';
    default:
      return 'tok-eof';
  }
}

export default function CompilerFrontendPanel({ regexInfo, isCompilingFrontend }) {
  const [activeTab, setActiveTab] = useState('overview'); // 'overview' | 'tokens' | 'ast' | 'grammar'
  const [collapsed, setCollapsed] = useState(false);
  const astCyRef = useRef(null);

  const scanner = regexInfo?.scanner || { ok: false, tokens: [], alphabet: [], error: null };
  const parser = regexInfo?.parser || {
    ok: false,
    status: 'blocked',
    ast: null,
    stats: { nodeCount: 0, leafCount: 0, depth: 0 },
    postfix: '',
    textTree: '',
    error: null,
  };
  const visibleTokens = scanner.tokens || [];
  const nonEofCount = visibleTokens.filter((t) => t.type !== 'EOF').length;
  const engineLabel = regexInfo?.engine || 'JFlex 1.9.1 + Java CUP v0.11b';

  const zoomAst = (factor) => {
    const cy = astCyRef.current;
    if (!cy) return;
    cy.zoom({
      level: cy.zoom() * factor,
      renderedPosition: { x: cy.width() / 2, y: cy.height() / 2 },
    });
  };

  return (
    <section className="frontend-section glass-card">
      <div className="frontend-header">
        <div className="frontend-title-block">
          <div className="section-title-group">
            <ScanText size={16} className="section-icon" />
            <h2>Compiler Frontend: JFlex Scanner &amp; Java CUP Parser</h2>
            <span className="engine-pill">{engineLabel}</span>
          </div>

          {/* Step-by-Step Frontend Processing Status Pills */}
          <div className="fe-status-strip">
            {isCompilingFrontend ? (
              <span className="fe-stage-pill blocked">
                <Loader2 size={13} className="spin" /> Running JFlex &amp; Java CUP…
              </span>
            ) : regexInfo?.errorStage === 'BRIDGE' ? (
              <span className="fe-stage-pill err">
                <XCircle size={13} /> Bridge Error: {regexInfo.error}
              </span>
            ) : (
              <>
                <span className={`fe-stage-pill ${scanner.ok ? 'ok' : 'err'}`}>
                  {scanner.ok ? <CheckCircle2 size={13} /> : <XCircle size={13} />}
                  JFlex Scanner:{' '}
                  {scanner.ok
                    ? `${nonEofCount} token${nonEofCount === 1 ? '' : 's'} + EOF`
                    : `Lexical Error @ L${scanner.error?.line ?? 1}:C${scanner.error?.column ?? 0}`}
                </span>

                <span
                  className={`fe-stage-pill ${
                    parser.ok ? 'ok' : parser.status === 'error' ? 'err' : 'blocked'
                  }`}
                >
                  {parser.ok ? (
                    <CheckCircle2 size={13} />
                  ) : parser.status === 'error' ? (
                    <XCircle size={13} />
                  ) : (
                    <Clock size={13} />
                  )}
                  CUP Parser:{' '}
                  {parser.ok
                    ? `Valid AST (${parser.stats.nodeCount} nodes · depth ${parser.stats.depth})`
                    : parser.status === 'error'
                    ? `Syntax Error @ L${parser.error?.line ?? 1}:C${parser.error?.column ?? 0}`
                    : 'Blocked (fix lexical error first)'}
                </span>
              </>
            )}
          </div>
        </div>

        <div className="frontend-header-right">
          {!collapsed && (
            <div className="fe-tabs" role="tablist" aria-label="Scanner and Parser Views">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'overview'}
                className={`fe-tab ${activeTab === 'overview' ? 'active' : ''}`}
                onClick={() => setActiveTab('overview')}
              >
                Split View
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'tokens'}
                className={`fe-tab ${activeTab === 'tokens' ? 'active' : ''}`}
                onClick={() => setActiveTab('tokens')}
              >
                <ScanText size={13} /> Tokens ({visibleTokens.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'ast'}
                className={`fe-tab ${activeTab === 'ast' ? 'active' : ''}`}
                onClick={() => setActiveTab('ast')}
              >
                <GitFork size={13} /> AST Tree
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'grammar'}
                className={`fe-tab ${activeTab === 'grammar' ? 'active' : ''}`}
                onClick={() => setActiveTab('grammar')}
              >
                <BookOpen size={13} /> CUP Grammar
              </button>
            </div>
          )}

          <button
            type="button"
            className="tool-btn"
            onClick={() => setCollapsed((c) => !c)}
            title={collapsed ? 'Expand JFlex & CUP details' : 'Collapse JFlex & CUP details'}
          >
            {collapsed ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
            {collapsed ? 'Expand' : 'Hide'}
          </button>
        </div>
      </div>

      {!collapsed && (
        <div className="frontend-body">
          {/* Split View (Default): JFlex Tokens Table + Java CUP AST Visualization */}
          {activeTab === 'overview' && (
            <div className="fe-split-grid">
              {/* Left: JFlex Scanner Output */}
              <div className="fe-subcard">
                <div className="fe-subcard-head">
                  <span className="fe-subcard-title">
                    <ScanText size={14} /> 1. JFlex Scanner Output (scanner.jflex)
                  </span>
                  <span className={`fe-mini-badge ${scanner.ok ? 'ok' : 'err'}`}>
                    {scanner.ok ? 'LEXICAL OK' : 'LEXICAL ERROR'}
                  </span>
                </div>

                {!scanner.ok ? (
                  <div className="fe-error-box lexical">
                    <div className="fe-error-head">
                      <XCircle size={16} />
                      <strong>
                        Lexical Error (JFlex) — Line {scanner.error?.line ?? 1}, Col{' '}
                        {scanner.error?.column ?? 0}
                      </strong>
                    </div>
                    <p>{scanner.error?.message || regexInfo?.error}</p>
                    {scanner.error?.lexeme && (
                      <div className="fe-error-meta">
                        Offending character: <code>{JSON.stringify(scanner.error.lexeme)}</code>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="fe-token-table-wrap">
                    <table className="token-table">
                      <thead>
                        <tr>
                          <th>#</th>
                          <th>Token Type</th>
                          <th>Lexeme</th>
                          <th>Line</th>
                          <th>Col</th>
                        </tr>
                      </thead>
                      <tbody>
                        {visibleTokens.map((tok) => (
                          <tr key={tok.id}>
                            <td className="tok-idx">{tok.id}</td>
                            <td>
                              <span className={`tok-badge ${tokenBadgeClass(tok.type)}`}>
                                {tok.type}
                              </span>
                            </td>
                            <td className="tok-lexeme">
                              <code>{tok.lexeme}</code>
                            </td>
                            <td className="tok-pos">{tok.line}</td>
                            <td className="tok-pos">{tok.column}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Right: Java CUP Parser Output & AST Visualization */}
              <div className="fe-subcard">
                <div className="fe-subcard-head">
                  <span className="fe-subcard-title">
                    <GitFork size={14} /> 2. Java CUP Parser &amp; AST (parser.cup)
                  </span>
                  <div className="fe-ast-controls">
                    {parser.ok && (
                      <>
                        <button
                          type="button"
                          className="mini-icon-btn"
                          onClick={() => zoomAst(1.2)}
                          title="Zoom in AST"
                        >
                          <ZoomIn size={12} />
                        </button>
                        <button
                          type="button"
                          className="mini-icon-btn"
                          onClick={() => zoomAst(0.82)}
                          title="Zoom out AST"
                        >
                          <ZoomOut size={12} />
                        </button>
                        <button
                          type="button"
                          className="mini-icon-btn"
                          onClick={() => astCyRef.current?.fit(undefined, 24)}
                          title="Fit AST"
                        >
                          <Maximize2 size={12} />
                        </button>
                      </>
                    )}
                    <span
                      className={`fe-mini-badge ${
                        parser.ok ? 'ok' : parser.status === 'error' ? 'err' : 'blocked'
                      }`}
                    >
                      {parser.ok
                        ? 'SYNTAX OK'
                        : parser.status === 'error'
                        ? 'SYNTAX ERROR'
                        : 'SKIPPED'}
                    </span>
                  </div>
                </div>

                {!scanner.ok ? (
                  <div className="fe-blocked-box">
                    <Clock size={18} />
                    <div>
                      <strong>Java CUP Parser did not run</strong>
                      <p>
                        Resolve the JFlex lexical error first so tokens can be parsed into an AST.
                      </p>
                    </div>
                  </div>
                ) : !parser.ok ? (
                  <div className="fe-error-box syntax">
                    <div className="fe-error-head">
                      <XCircle size={16} />
                      <strong>
                        Syntax Error (Java CUP) — Line {parser.error?.line ?? 1}, Col{' '}
                        {parser.error?.column ?? 0}
                      </strong>
                    </div>
                    <p>{parser.error?.message}</p>
                    {parser.error?.tokenType && (
                      <div className="fe-error-meta">
                        Lookahead token: <code>{parser.error.tokenType}</code> (
                        <code>{parser.error.lexeme}</code>)
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="ast-visual-box">
                    <ASTGraph ast={parser.ast} astCyRef={astCyRef} />
                    <div className="ast-legend">
                      <span><i className="ast-dot union" /> Union</span>
                      <span><i className="ast-dot concat" /> Concat</span>
                      <span><i className="ast-dot quant" /> Quantifier</span>
                      <span><i className="ast-dot lit" /> Literal</span>
                      <span><i className="ast-dot eps" /> Epsilon</span>
                      <span className="ast-meta-right">
                        {parser.stats.nodeCount} nodes · depth {parser.stats.depth}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Full JFlex Token Table View */}
          {activeTab === 'tokens' && (
            <div className="fe-subcard">
              <div className="fe-subcard-head">
                <span className="fe-subcard-title">
                  <ScanText size={14} /> JFlex Lexical Token Stream (RegexScanner.java)
                </span>
                <span className={`fe-mini-badge ${scanner.ok ? 'ok' : 'err'}`}>
                  {scanner.ok ? `${visibleTokens.length} tokens emitted` : 'LEXICAL ERROR'}
                </span>
              </div>

              {!scanner.ok ? (
                <div className="fe-error-box lexical">
                  <div className="fe-error-head">
                    <XCircle size={16} />
                    <strong>
                      Lexical Error (JFlex) — Line {scanner.error?.line ?? 1}, Col{' '}
                      {scanner.error?.column ?? 0}
                    </strong>
                  </div>
                  <p>{scanner.error?.message || regexInfo?.error}</p>
                </div>
              ) : (
                <>
                  <div className="token-ribbon">
                    {visibleTokens.map((tok) => (
                      <span
                        key={tok.id}
                        className={`ribbon-tok ${tokenBadgeClass(tok.type)}`}
                        title={`#${tok.id} ${tok.type} at L${tok.line}:C${tok.column}`}
                      >
                        <small>{tok.type}</small>
                        <code>{tok.lexeme}</code>
                      </span>
                    ))}
                  </div>
                  <div className="fe-token-table-wrap tall">
                    <table className="token-table">
                      <thead>
                        <tr>
                          <th>#</th>
                          <th>Token Type (sym.java)</th>
                          <th>Lexeme</th>
                          <th>Line</th>
                          <th>Column</th>
                          <th>Char Offset</th>
                        </tr>
                      </thead>
                      <tbody>
                        {visibleTokens.map((tok) => (
                          <tr key={tok.id}>
                            <td className="tok-idx">{tok.id}</td>
                            <td>
                              <span className={`tok-badge ${tokenBadgeClass(tok.type)}`}>
                                {tok.type}
                              </span>
                            </td>
                            <td className="tok-lexeme">
                              <code>{tok.lexeme}</code>
                            </td>
                            <td className="tok-pos">{tok.line}</td>
                            <td className="tok-pos">{tok.column}</td>
                            <td className="tok-pos">{tok.position}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          )}

          {/* Full AST Graph + Indented Tree View */}
          {activeTab === 'ast' && (
            <div className="fe-ast-full-grid">
              <div className="fe-subcard">
                <div className="fe-subcard-head">
                  <span className="fe-subcard-title">
                    <GitFork size={14} /> Interactive Abstract Syntax Tree (ASTNode.java)
                  </span>
                  {parser.ok && (
                    <div className="fe-ast-controls">
                      <button type="button" className="mini-icon-btn" onClick={() => zoomAst(1.2)}>
                        <ZoomIn size={12} />
                      </button>
                      <button type="button" className="mini-icon-btn" onClick={() => zoomAst(0.82)}>
                        <ZoomOut size={12} />
                      </button>
                      <button
                        type="button"
                        className="mini-icon-btn"
                        onClick={() => astCyRef.current?.fit(undefined, 26)}
                      >
                        <Maximize2 size={12} />
                      </button>
                    </div>
                  )}
                </div>

                {!scanner.ok ? (
                  <div className="fe-blocked-box">
                    <Clock size={18} />
                    <p>JFlex Scanner reported a lexical error. Fix the input before building an AST.</p>
                  </div>
                ) : !parser.ok ? (
                  <div className="fe-error-box syntax">
                    <div className="fe-error-head">
                      <XCircle size={16} />
                      <strong>
                        Syntax Error (Java CUP) — Line {parser.error?.line ?? 1}, Col{' '}
                        {parser.error?.column ?? 0}
                      </strong>
                    </div>
                    <p>{parser.error?.message}</p>
                  </div>
                ) : (
                  <div className="ast-visual-box tall">
                    <ASTGraph ast={parser.ast} astCyRef={astCyRef} />
                  </div>
                )}
              </div>

              <div className="fe-subcard">
                <div className="fe-subcard-head">
                  <span className="fe-subcard-title">Textual AST &amp; Post-Order Traversal</span>
                  {parser.ok && (
                    <span className="fe-mini-badge ok">
                      {parser.stats.nodeCount} nodes · {parser.stats.leafCount} leaves
                    </span>
                  )}
                </div>
                {parser.ok ? (
                  <div className="ast-text-wrap">
                    <pre className="ast-pre">{parser.textTree}</pre>
                    <div className="ast-postfix-note">
                      <span>Post-order AST traversal (Postfix):</span>
                      <code>{parser.postfix}</code>
                    </div>
                  </div>
                ) : (
                  <div className="fe-blocked-box">
                    <p>No AST available until the expression passes both JFlex and Java CUP.</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Formal Java CUP LALR(1) Grammar View */}
          {activeTab === 'grammar' && (
            <div className="fe-subcard">
              <div className="fe-subcard-head">
                <span className="fe-subcard-title">
                  <BookOpen size={14} /> Java CUP LALR(1) Grammar (parser.cup)
                </span>
                <span className="fe-mini-badge ok">0 Shift/Reduce Conflicts</span>
              </div>

              <div className="grammar-grid">
                <div className="grammar-rules-list">
                  {CUP_GRAMMAR_RULES.map((rule) => (
                    <div key={rule.lhs} className="grammar-rule-row">
                      <div className="grammar-prod">
                        <code className="g-lhs">{rule.lhs}</code>
                        <span className="g-arrow">::=</span>
                        <code className="g-rhs">{rule.rhs}</code>
                      </div>
                      <span className="g-note">{rule.note}</span>
                    </div>
                  ))}
                </div>

                <div className="pipeline-blueprint">
                  <div className="bp-title">JFlex + Java CUP Compilation Dataflow</div>
                  <ol className="bp-steps">
                    <li>
                      <strong>User Regex Input</strong> → sent to <code>POST /api/compile-frontend</code>
                    </li>
                    <li>
                      <strong>JFlex Scanner</strong> (<code>scanner.jflex</code> →{' '}
                      <code>RegexScanner.java</code>) → tokenizes input with line/col tracking
                    </li>
                    <li>
                      <strong>Java CUP Parser</strong> (<code>parser.cup</code> →{' '}
                      <code>RegexParser.java</code>) → LALR(1) parse &amp; builds{' '}
                      <code>ASTNode</code> tree
                    </li>
                    <li>
                      <strong>Thompson Construction</strong> → walks CUP AST directly to build{' '}
                      <strong>NFA</strong>
                    </li>
                    <li>
                      <strong>Subset Construction</strong> → computes ε-closures to build{' '}
                      <strong>DFA</strong>
                    </li>
                    <li>
                      <strong>Hopcroft Minimization</strong> → refines partitions to build{' '}
                      <strong>Min-DFA</strong>
                    </li>
                  </ol>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
