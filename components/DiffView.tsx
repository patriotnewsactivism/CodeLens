"use client";

import { buildDiffLines } from "@/lib/diff-view";

interface DiffViewProps {
  original: string;
  fixed: string;
  filename: string;
}

export function DiffView({ original, fixed, filename }: DiffViewProps) {
  const lines = buildDiffLines(original, fixed);

  return (
    <div className="diff-view">
      <div className="diff-view-header">
        <span>Diff vs original</span>
        <span className="diff-filename">{filename}</span>
      </div>
      <pre className="diff-body">
        {lines.map((line, i) => (
          <div key={i} className={`diff-line diff-${line.type}`}>
            <span className="diff-prefix">
              {line.type === "added" ? "+" : line.type === "removed" ? "-" : " "}
            </span>
            <span className="diff-text">{line.value || " "}</span>
          </div>
        ))}
      </pre>
    </div>
  );
}
