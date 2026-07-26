"use client";

import type { CodeFile } from "@/lib/types";
import { formatBytes } from "@/lib/upload";

interface FileTreeProps {
  files: CodeFile[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  includedIds?: Set<string> | null;
  onToggleInclude?: (id: string) => void;
  repoMode?: boolean;
}

export function FileTree({
  files,
  selectedId,
  onSelect,
  includedIds,
  onToggleInclude,
  repoMode,
}: FileTreeProps) {
  if (files.length === 0) {
    return (
      <div className="pane-empty">
        <p>No files loaded</p>
        <span>Drop a folder, import from GitHub, or pick a sample</span>
      </div>
    );
  }

  return (
    <div className="file-tree">
      <ul className="file-list" role="listbox" aria-label="Uploaded files">
        {files.map((f) => {
          const included = !includedIds || includedIds.has(f.id);
          return (
            <li key={f.id}>
              <div
                className={`file-tree-row ${selectedId === f.id ? "selected" : ""}`}
              >
                {repoMode && onToggleInclude && (
                  <label className="file-include" title="Include in repo analysis">
                    <input
                      type="checkbox"
                      checked={included}
                      onChange={() => onToggleInclude(f.id)}
                      onClick={(e) => e.stopPropagation()}
                    />
                  </label>
                )}
                <button
                  type="button"
                  role="option"
                  aria-selected={selectedId === f.id}
                  className="file-tree-item"
                  onClick={() => onSelect(f.id)}
                  title={f.path}
                >
                  <span className={`file-icon lang-${f.language}`}>
                    {extBadge(f.name)}
                  </span>
                  <span className="file-text">
                    <span className="file-name">{f.name}</span>
                    {f.path !== f.name && (
                      <span className="file-path">{dirname(f.path)}</span>
                    )}
                  </span>
                  <span className="file-meta">
                    {f.truncated ? "…" : ""}
                    {formatBytes(f.size)}
                  </span>
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function dirname(path: string): string {
  const i = path.lastIndexOf("/");
  return i > 0 ? path.slice(0, i) : "";
}

function extBadge(name: string): string {
  const dot = name.lastIndexOf(".");
  if (dot === -1) return "·";
  const ext = name.slice(dot + 1).toLowerCase();
  if (ext.length <= 3) return ext;
  return ext.slice(0, 2);
}
