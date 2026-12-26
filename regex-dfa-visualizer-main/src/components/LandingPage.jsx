import { ArrowRight, Zap, Eye, RefreshCw, Layers, Cpu } from 'lucide-react';
import './LandingPage.css';

export default function LandingPage({ onSimulate }) {
  return (
    <div className="landing-container">
      <div className="landing-content">
        <header className="landing-header">
          <div className="brand-lockup">
            <div className="brand-sigma">Σ</div>
            <div>
              <div className="brand-name">Regex to DFA Visualizer</div>
              <div className="brand-sub">Compiler Construction · COMSATS University</div>
            </div>
          </div>
          <span className="version-pill">v1.0</span>
        </header>

        <main className="landing-main">
          <div className="hero">
            <div className="hero-badge">Regex → NFA → DFA → Minimized DFA</div>
            <h1 className="hero-title">
              Interactive <span>Compiler Construction</span> Automata Pipeline
            </h1>
            <p className="hero-desc">
              Execute every stage independently — Thompson&apos;s NFA Construction, Subset Construction with
              ε-closures, and Hopcroft&apos;s DFA Minimization — complete with separate transition tables,
              live graph animation, and dedicated simulators for every phase.
            </p>
            <button className="hero-cta" onClick={onSimulate}>
              Launch Visualizer <ArrowRight size={18} />
            </button>
          </div>

          <div className="concepts-grid">
            <div className="concept-card">
              <div className="c-icon">
                <Layers size={22} />
              </div>
              <h3>1. Validation &amp; Postfix</h3>
              <p>
                Single-pass O(n) validation, automatic alphabet Σ detection (excluding ε), explicit
                concatenation insertion, and Dijkstra&apos;s Shunting-Yard conversion.
              </p>
            </div>
            <div className="concept-card">
              <div className="c-icon">
                <RefreshCw size={22} />
              </div>
              <h3>2. Thompson&apos;s NFA</h3>
              <p>
                Constructs an ε-NFA from postfix notation using a fragment stack supporting union (|),
                concatenation, *, +, ?, grouping, and first-class ε literals.
              </p>
            </div>
            <div className="concept-card">
              <div className="c-icon">
                <Zap size={22} />
              </div>
              <h3>3. Subset Construction</h3>
              <p>
                Eliminates ε-transitions and nondeterminism via ε-closure subsets, mapping every DFA
                state directly back to its underlying set of NFA states.
              </p>
            </div>
            <div className="concept-card">
              <div className="c-icon">
                <Eye size={22} />
              </div>
              <h3>4. Hopcroft Minimization</h3>
              <p>
                O(n |Σ| log n) partition refinement merges equivalent states into canonical states
                (q0, q1, …) with full step-by-step partition inspection.
              </p>
            </div>
            <div className="concept-card">
              <div className="c-icon">
                <Cpu size={22} />
              </div>
              <h3>5. Phase-Wise Simulators</h3>
              <p>
                Run, step through, and trace test strings independently on the NFA, DFA, and
                Minimized DFA with synchronized graph highlighting and PNG export.
              </p>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
