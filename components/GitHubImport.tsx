"use client";

import { useState } from "react";
import type { CodeFile } from "@/lib/types";

interface GitHubImportProps {
  disabled?: boolean;
  onImported: (files: CodeFile[], notice: string) => void;
}

export function GitHubImport({ disabled, onImported }: GitHubImportProps) {
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState("");
  const [pathPrefix, setPathPrefix] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleImport() {
    if (!url.trim()) {
      setError("Enter a public GitHub repo URL.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/github/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: url.trim(),
          pathPrefix: pathPrefix.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!data.ok) {
        setError(data.error?.message || `Import failed (HTTP ${res.status})`);
        return;
      }
      const files = (data.files as CodeFile[]).map((f) => ({
        ...f,
        id: f.id || `gh-${f.path}`,
      }));
      const notice = `Imported ${files.length} file${files.length === 1 ? "" : "s"} from ${data.repo}@${data.ref}${
        data.skipped ? ` (skipped ${data.skipped})` : ""
      }.`;
      onImported(files, notice);
      setOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Import failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="github-import">
      {!open ? (
        <button
          type="button"
          className="btn-secondary github-toggle"
          disabled={disabled}
          onClick={() => setOpen(true)}
        >
          Import from GitHub
        </button>
      ) : (
        <div className="github-form">
          <label className="github-field">
            <span>Public repo URL</span>
            <input
              type="text"
              value={url}
              disabled={loading || disabled}
              placeholder="https://github.com/owner/repo"
              onChange={(e) => setUrl(e.target.value)}
            />
          </label>
          <label className="github-field">
            <span>Path prefix (optional)</span>
            <input
              type="text"
              value={pathPrefix}
              disabled={loading || disabled}
              placeholder="src"
              onChange={(e) => setPathPrefix(e.target.value)}
            />
          </label>
          {error && <div className="notice skipped">{error}</div>}
          <div className="github-actions">
            <button
              type="button"
              className="btn-primary"
              disabled={loading || disabled}
              onClick={handleImport}
            >
              {loading ? "Importing…" : "Import"}
            </button>
            <button
              type="button"
              className="btn-ghost"
              disabled={loading}
              onClick={() => {
                setOpen(false);
                setError(null);
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
