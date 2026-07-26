"use client";

import type { CodeFile } from "@/lib/types";
import { CodeBlock } from "./CodeBlock";

interface CodeViewerProps {
  file: CodeFile | null;
}

export function CodeViewer({ file }: CodeViewerProps) {
  if (!file) {
    return (
      <div className="code-viewer empty">
        <div className="pane-empty">
          <p>Select a file or load a sample</p>
          <span>Drop source files, import from GitHub, or try a built-in sample</span>
        </div>
      </div>
    );
  }

  return (
    <div className="code-viewer">
      <div className="code-viewer-header">
        <div className="code-viewer-path">
          <span className="dot" />
          <span className="path-text">{file.path}</span>
        </div>
        <span className="code-viewer-lang">{file.language}</span>
      </div>
      {file.truncated && (
        <div className="banner warn">
          This file was truncated to the size limit for analysis.
        </div>
      )}
      <CodeBlock
        code={file.content}
        language={file.language}
        showLineNumbers
        className="code-viewer-body"
      />
    </div>
  );
}
