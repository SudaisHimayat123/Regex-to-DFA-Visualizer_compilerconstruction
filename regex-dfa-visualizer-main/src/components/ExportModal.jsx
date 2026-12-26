import { useState, useEffect } from 'react';
import cytoscape from 'cytoscape';
import dagre from 'cytoscape-dagre';
import { Download, X, Image as ImageIcon } from 'lucide-react';
import {
  buildCytoscapeElements,
  getCytoscapeStyle,
  applyEdgeCurving,
} from './CytoscapeGraph';

cytoscape.use(dagre);

const DEFAULT_FILENAMES = {
  nfa: 'nfa.png',
  dfa: 'dfa.png',
  mindfa: 'min-dfa.png',
};

export default function ExportModal({ isOpen, onClose, activePhase, automata }) {
  const [selectedGraph, setSelectedGraph] = useState(activePhase || 'nfa');
  const [scale, setScale] = useState(2.5);
  const [background, setBackground] = useState('dark'); // 'dark' | 'white' | 'transparent'
  const [filename, setFilename] = useState(DEFAULT_FILENAMES[activePhase || 'nfa']);
  const [exportError, setExportError] = useState(null);
  const [exporting, setExporting] = useState(false);

  // Sync default graph selection when modal opens
  useEffect(() => {
    if (!isOpen) return;
    setExportError(null);
    const available = ['mindfa', 'dfa', 'nfa'].find((k) => Boolean(automata[k]));
    const preferred = automata[activePhase] ? activePhase : available || 'nfa';
    setSelectedGraph(preferred);
    setFilename(DEFAULT_FILENAMES[preferred]);
  }, [isOpen, activePhase, automata]);

  if (!isOpen) return null;

  const handleSelectGraph = (g) => {
    if (!automata[g]) return;
    setSelectedGraph(g);
    setFilename(DEFAULT_FILENAMES[g]);
    setExportError(null);
  };

  const handleDownload = () => {
    const targetAutomaton = automata[selectedGraph];
    if (!targetAutomaton) {
      setExportError('Selected automaton has not been generated yet.');
      return;
    }

    setExporting(true);
    setExportError(null);

    // Render into a temporary offscreen container so any generated phase exports cleanly
    // with the exact chosen background theme (Dark, White, or Transparent)
    const tempDiv = document.createElement('div');
    tempDiv.style.position = 'fixed';
    tempDiv.style.left = '-99999px';
    tempDiv.style.top = '-99999px';
    tempDiv.style.width = '1200px';
    tempDiv.style.height = '720px';
    document.body.appendChild(tempDiv);

    let tempCy = null;
    try {
      const styleTheme = background === 'white' ? 'light' : 'dark';
      tempCy = cytoscape({
        container: tempDiv,
        elements: buildCytoscapeElements(selectedGraph, targetAutomaton),
        style: getCytoscapeStyle(styleTheme),
        layout: { name: 'preset' },
      });

      applyEdgeCurving(tempCy);
      tempCy
        .layout({
          name: 'dagre',
          rankDir: 'LR',
          nodeSep: 55,
          rankSep: 85,
          edgeSep: 18,
          animate: false,
          fit: true,
          padding: 40,
        })
        .run();

      const pngOpts = {
        output: 'blob',
        full: true,
        scale,
      };
      if (background === 'dark') pngOpts.bg = '#0b1026';
      else if (background === 'white') pngOpts.bg = '#ffffff';
      // For transparent, omit bg so Cytoscape outputs transparent PNG

      const blob = tempCy.png(pngOpts);
      const url = URL.createObjectURL(blob);

      const safeName = (filename.trim() || DEFAULT_FILENAMES[selectedGraph]).replace(/\.png$/i, '') + '.png';
      const a = document.createElement('a');
      a.href = url;
      a.download = safeName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);

      onClose();
    } catch (err) {
      setExportError(`PNG export failed: ${err.message}`);
    } finally {
      if (tempCy) tempCy.destroy();
      if (tempDiv.parentNode) tempDiv.parentNode.removeChild(tempDiv);
      setExporting(false);
    }
  };

  const hasAny = Boolean(automata.nfa || automata.dfa || automata.mindfa);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card glass-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title">
            <ImageIcon size={18} />
            <h3>Export as PNG</h3>
          </div>
          <button className="icon-close-btn" onClick={onClose} aria-label="Close export dialog">
            <X size={16} />
          </button>
        </div>

        <div className="modal-body">
          {/* Graph Selection */}
          <div className="modal-row">
            <label className="modal-label">GRAPH</label>
            <div className="pill-group">
              {[
                { key: 'nfa', label: 'NFA' },
                { key: 'dfa', label: 'DFA' },
                { key: 'mindfa', label: 'Min-DFA' },
              ].map((opt) => {
                const disabled = !automata[opt.key];
                return (
                  <button
                    key={opt.key}
                    type="button"
                    disabled={disabled}
                    className={`option-pill ${selectedGraph === opt.key && !disabled ? 'active' : ''}`}
                    onClick={() => handleSelectGraph(opt.key)}
                    title={disabled ? `Generate ${opt.label} first` : `Export ${opt.label} graph`}
                  >
                    <span className="radio-dot" />
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Resolution */}
          <div className="modal-row">
            <label className="modal-label">RESOLUTION</label>
            <div className="pill-group">
              {[1, 2.5, 4].map((val) => (
                <button
                  key={val}
                  type="button"
                  className={`option-pill ${scale === val ? 'active' : ''}`}
                  onClick={() => setScale(val)}
                >
                  {val}×
                </button>
              ))}
            </div>
          </div>

          {/* Background */}
          <div className="modal-row">
            <label className="modal-label">BACKGROUND</label>
            <div className="pill-group">
              {[
                { key: 'dark', label: 'Dark' },
                { key: 'white', label: 'White' },
                { key: 'transparent', label: 'Transparent' },
              ].map((bg) => (
                <button
                  key={bg.key}
                  type="button"
                  className={`option-pill ${background === bg.key ? 'active' : ''}`}
                  onClick={() => setBackground(bg.key)}
                >
                  <span className="radio-dot" />
                  {bg.label}
                </button>
              ))}
            </div>
          </div>

          {/* Filename */}
          <div className="modal-row">
            <label className="modal-label" htmlFor="export-filename-input">
              FILE
            </label>
            <input
              id="export-filename-input"
              type="text"
              className="modal-input"
              value={filename}
              onChange={(e) => setFilename(e.target.value)}
              placeholder="min-dfa.png"
              spellCheck="false"
            />
          </div>

          {!hasAny && (
            <div className="modal-alert">
              Generate at least one automaton (NFA, DFA, or Min-DFA) before exporting.
            </div>
          )}
          {exportError && <div className="modal-alert">{exportError}</div>}
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary-action"
            disabled={!hasAny || !automata[selectedGraph] || exporting}
            onClick={handleDownload}
          >
            <Download size={15} />
            {exporting ? 'Exporting…' : 'Download'}
          </button>
        </div>
      </div>
    </div>
  );
}
