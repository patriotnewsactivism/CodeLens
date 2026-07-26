"use client";

import type { HistoryEntry } from "@/lib/types";

interface HistoryDrawerProps {
  open: boolean;
  entries: HistoryEntry[];
  onClose: () => void;
  onOpen: (entry: HistoryEntry) => void;
  onRerun: (entry: HistoryEntry) => void;
  onClear: () => void;
}

export function HistoryDrawer({
  open,
  entries,
  onClose,
  onOpen,
  onRerun,
  onClear,
}: HistoryDrawerProps) {
  if (!open) return null;

  return (
    <div className="history-overlay" role="dialog" aria-label="Analysis history">
      <button type="button" className="history-backdrop" onClick={onClose} aria-label="Close history" />
      <aside className="history-drawer">
        <header className="history-header">
          <h2>History</h2>
          <div className="history-header-actions">
            {entries.length > 0 && (
              <button type="button" className="btn-ghost" onClick={onClear}>
                Clear
              </button>
            )}
            <button type="button" className="btn-ghost" onClick={onClose}>
              Close
            </button>
          </div>
        </header>
        <div className="history-body">
          {entries.length === 0 ? (
            <div className="pane-empty">
              <p>No history yet</p>
              <span>Completed analyses are stored in this browser (last 20).</span>
            </div>
          ) : (
            <ul className="history-list">
              {entries.map((e) => (
                <li key={e.id} className="history-item">
                  <div className="history-item-main">
                    <span className="history-file">{e.filename}</span>
                    <span className="history-meta">
                      {new Date(e.timestamp).toLocaleString()} · {e.language}
                      {e.repoMode ? " · repo" : ""}
                      {e.error ? " · error" : " · ok"}
                    </span>
                    <span className="history-tasks">
                      {e.tasks.join(", ")}
                    </span>
                  </div>
                  <div className="history-item-actions">
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => onOpen(e)}
                    >
                      Open
                    </button>
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => onRerun(e)}
                      disabled={!e.code}
                      title={e.code ? "Re-run analysis" : "Code not stored for this entry"}
                    >
                      Re-run
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </aside>
    </div>
  );
}
