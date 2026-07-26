"use client";

import { useState } from "react";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import { oneDark } from "react-syntax-highlighter/dist/esm/styles/prism";
import { highlighterLanguage } from "@/lib/language";

interface CodeBlockProps {
  code: string;
  language: string;
  showLineNumbers?: boolean;
  maxHeight?: string | number;
  className?: string;
}

export function CodeBlock({
  code,
  language,
  showLineNumbers = true,
  maxHeight,
  className = "",
}: CodeBlockProps) {
  const [copied, setCopied] = useState(false);
  const lang = highlighterLanguage(language);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Fallback for older browsers / denied clipboard
      const ta = document.createElement("textarea");
      ta.value = code;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    }
  }

  return (
    <div className={`code-block ${className}`.trim()}>
      <div className="code-block-toolbar">
        <span className="code-lang-badge">{lang}</span>
        <button type="button" className="btn-ghost copy-btn" onClick={handleCopy}>
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <div className="code-block-body" style={maxHeight ? { maxHeight } : undefined}>
        <SyntaxHighlighter
          language={lang}
          style={oneDark}
          showLineNumbers={showLineNumbers}
          customStyle={{
            margin: 0,
            padding: "1rem 0.75rem",
            background: "transparent",
            fontSize: "0.8125rem",
            lineHeight: 1.55,
          }}
          lineNumberStyle={{
            minWidth: "2.5em",
            paddingRight: "1em",
            color: "#4a5568",
            userSelect: "none",
          }}
          codeTagProps={{
            style: {
              fontFamily:
                "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
            },
          }}
        >
          {code || " "}
        </SyntaxHighlighter>
      </div>
    </div>
  );
}
