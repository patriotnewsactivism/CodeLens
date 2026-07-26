"use client";

import type { CodeFile } from "@/lib/types";
import { CodeBlock } from "./CodeBlock";

interface CodeViewerProps {
  file: CodeFile | null;
  multiFileCount?: number;
}

export function CodeViewer({ file, multiFileCount = 0 }: CodeViewerProps) {
  if (!file) {
    return (
      <div className="code-viewer empty">
        <div className="pane-empty">
          {multiFileCount > 0 ? (
            <>
              <p>Whole codebase selected</p>
              <span>
                {multiFileCount} file{multiFileCount === 1 ? "" : "s"} will be
                sent together on Analyze. Pick a file to preview its source.
              </span>
            </>
          ) : (
            <>
              <p>No file selected</p>
              <span>Load a sample or drop source files to begin</span>
            </>
          )}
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
