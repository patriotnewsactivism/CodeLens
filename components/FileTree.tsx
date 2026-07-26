"use client";

import type { CodeFile } from "@/lib/types";
import { formatBytes } from "@/lib/upload";

interface FileTreeProps {
  files: CodeFile[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
}

export function FileTree({ files, selectedId, onSelect }: FileTreeProps) {
  if (files.length === 0) {
    return (
      <div className="pane-empty">
        <p>No files loaded</p>
        <span>Drop a folder or pick a sample below</span>
      </div>
    );
  }

  return (
    <div className="file-tree">
      <button
        type="button"
        className={`file-tree-item whole-codebase ${selectedId === null ? "selected" : ""}`}
        onClick={() => onSelect(null)}
        title="Analyze all loaded files together"
      >
        <span className="file-icon whole">◉</span>
        <span className="file-name">Entire codebase</span>
        <span className="file-meta">{files.length}</span>
      </button>
      <ul className="file-list" role="listbox" aria-label="Uploaded files">
        {files.map((f) => (
          <li key={f.id}>
            <button
              type="button"
              role="option"
              aria-selected={selectedId === f.id}
              className={`file-tree-item ${selectedId === f.id ? "selected" : ""}`}
              onClick={() => onSelect(f.id)}
              title={f.path}
            >
              <span className={`file-icon lang-${f.language}`}>{extBadge(f.name)}</span>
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
          </li>
        ))}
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
