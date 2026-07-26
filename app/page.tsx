"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CodeViewer } from "@/components/CodeViewer";
import { DropZone } from "@/components/DropZone";
import { FileTree } from "@/components/FileTree";
import { GitHubImport } from "@/components/GitHubImport";
import { HistoryDrawer } from "@/components/HistoryDrawer";
import { ResultsPanel } from "@/components/ResultsPanel";
import { SampleLoader } from "@/components/SampleLoader";
import { TaskToggles } from "@/components/TaskToggles";
import { analyzeCode } from "@/lib/api-client";
import { appendHistory, clearHistory, loadHistory } from "@/lib/history";
import { SAMPLES } from "@/lib/samples";
import type {
  AnalysisResult,
  CodeFile,
  HistoryEntry,
  TaskId,
  TaskPanelState,
  UploadNotice,
} from "@/lib/types";
import { processUploadedFiles, selectRepoFiles } from "@/lib/upload";

const DEFAULT_TASKS: Record<TaskId, boolean> = {
  explain: true,
  fixBugs: true,
  generateTests: true,
  suggestImprovements: true,
};

const EMPTY_PANELS: Record<TaskId, TaskPanelState> = {
  explain: { status: "idle" },
  fixBugs: { status: "idle" },
  generateTests: { status: "idle" },
  suggestImprovements: { status: "idle" },
};

export default function HomePage() {
  const [files, setFiles] = useState<CodeFile[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [notices, setNotices] = useState<UploadNotice[]>([]);
  const [tasks, setTasks] = useState(DEFAULT_TASKS);
  const [repoMode, setRepoMode] = useState(false);
  const [includedIds, setIncludedIds] = useState<Set<string>>(new Set());

  const [panels, setPanels] =
    useState<Record<TaskId, TaskPanelState>>(EMPTY_PANELS);
  const [requestedTasks, setRequestedTasks] = useState<TaskId[]>([]);
  const [missingTasks, setMissingTasks] = useState<TaskId[]>([]);
  const [legacyLoading, setLegacyLoading] = useState(false);
  const [legacyError, setLegacyError] = useState<string | null>(null);
  const [legacyRaw, setLegacyRaw] = useState<string | null>(null);
  const [legacyParseError, setLegacyParseError] = useState(false);
  const [legacyResult, setLegacyResult] = useState<AnalysisResult | null>(null);
  const [repoSummary, setRepoSummary] = useState<string | null>(null);
  const [repoLoading, setRepoLoading] = useState(false);

  const [historyOpen, setHistoryOpen] = useState(false);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [selectionHint, setSelectionHint] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const runIdRef = useRef(0);

  useEffect(() => {
    setHistory(loadHistory());
  }, []);

  const selectedFile = useMemo(
    () => files.find((f) => f.id === selectedId) ?? null,
    [files, selectedId]
  );

  const enabledTasks = useMemo(
    () => (Object.keys(tasks) as TaskId[]).filter((id) => tasks[id]),
    [tasks]
  );

  const anyPanelLoading = useMemo(
    () =>
      requestedTasks.some((t) => panels[t]?.status === "loading") ||
      legacyLoading ||
      repoLoading,
    [panels, requestedTasks, legacyLoading, repoLoading]
  );

  const canAnalyze =
    !anyPanelLoading &&
    enabledTasks.length > 0 &&
    (repoMode ? files.length > 0 : selectedFile != null);

  const clearResults = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    runIdRef.current += 1;
    setPanels(EMPTY_PANELS);
    setRequestedTasks([]);
    setMissingTasks([]);
    setLegacyLoading(false);
    setLegacyError(null);
    setLegacyRaw(null);
    setLegacyParseError(false);
    setLegacyResult(null);
    setRepoSummary(null);
    setRepoLoading(false);
    setSelectionHint(null);
  }, []);

  const handleFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const { files: next, notices: n } = await processUploadedFiles(fileList);
      setFiles(next);
      setNotices(n);
      setSelectedId(next[0]?.id ?? null);
      setIncludedIds(new Set(next.map((f) => f.id)));
      clearResults();
    },
    [clearResults]
  );

  const loadSample = useCallback(
    (sampleId: string) => {
      const sample = SAMPLES.find((s) => s.id === sampleId);
      if (!sample) return;
      const file: CodeFile = {
        ...sample.file,
        id: `sample-${sample.id}-${Date.now()}`,
      };
      setFiles([file]);
      setSelectedId(file.id);
      setIncludedIds(new Set([file.id]));
      setRepoMode(false);
      setNotices([
        {
          type: "info",
          message: `Loaded sample “${sample.title}” (${sample.file.language}).`,
        },
      ]);
      clearResults();
    },
    [clearResults]
  );

  const saveRun = useCallback(
    async (opts: {
      filename: string;
      language: string;
      code: string;
      tasks: TaskId[];
      result?: AnalysisResult;
      error?: string;
      repoMode?: boolean;
    }) => {
      const next = await appendHistory(opts);
      setHistory(next);
    },
    []
  );

  const runAnalyze = useCallback(async () => {
    if (enabledTasks.length === 0) {
      setLegacyError("Enable at least one analysis task.");
      return;
    }

    if (!repoMode && !selectedFile) {
      setSelectionHint("Select a file to analyze");
      setLegacyError("Select a file to analyze");
      return;
    }

    setSelectionHint(null);
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const runId = runIdRef.current + 1;
    runIdRef.current = runId;

    setPanels(EMPTY_PANELS);
    setMissingTasks([]);
    setLegacyError(null);
    setLegacyRaw(null);
    setLegacyParseError(false);
    setLegacyResult(null);
    setRepoSummary(null);
    setRequestedTasks(enabledTasks);

    if (repoMode) {
      setRepoLoading(true);
      setLegacyLoading(true);
      const pool =
        includedIds.size > 0
          ? files.filter((f) => includedIds.has(f.id))
          : files;
      const { selected, total, capped } = selectRepoFiles(pool);
      if (capped) {
        setNotices((n) => [
          ...n.filter((x) => !x.message.startsWith("Analyzing ")),
          {
            type: "info",
            message: `Analyzing ${selected.length} of ${total} files (repo size cap).`,
          },
        ]);
      }
      if (selected.length === 0) {
        setLegacyError("No files available for repo analysis.");
        setRepoLoading(false);
        setLegacyLoading(false);
        return;
      }

      const res = await analyzeCode({
        code: "",
        language: "multi",
        filename: "codebase",
        tasks: enabledTasks,
        files: selected.map((f) => ({
          path: f.path,
          language: f.language,
          content: f.content,
        })),
        repoMode: true,
        signal: controller.signal,
      });

      if (runId !== runIdRef.current) return;
      setRepoLoading(false);
      setLegacyLoading(false);

      if (!res.ok) {
        setLegacyError(res.error.message);
        setLegacyParseError(res.error.code === "parse_error");
        setLegacyRaw(res.error.rawText ?? null);
        await saveRun({
          filename: "codebase",
          language: "multi",
          code: selected
            .map((f) => f.content)
            .join("\n")
            .slice(0, 50_000),
          tasks: enabledTasks,
          error: res.error.message,
          repoMode: true,
        });
        return;
      }

      setLegacyResult(res.result);
      setRepoSummary(res.result.repo_summary || null);
      setMissingTasks(res.missingTasks);
      const nextPanels: Record<TaskId, TaskPanelState> = { ...EMPTY_PANELS };
      for (const t of enabledTasks) {
        nextPanels[t] = { status: "success", result: res.result };
      }
      setPanels(nextPanels);
      await saveRun({
        filename: "codebase",
        language: "multi",
        code: selected
          .map((f) => `// ${f.path}\n${f.content}`)
          .join("\n\n")
          .slice(0, 90_000),
        tasks: enabledTasks,
        result: res.result,
        repoMode: true,
      });
      return;
    }

    const file = selectedFile!;
    const collected: AnalysisResult = {};
    let firstError: string | undefined;
    let anySuccess = false;

    const loadingPanels: Record<TaskId, TaskPanelState> = { ...EMPTY_PANELS };
    for (const task of enabledTasks) {
      loadingPanels[task] = { status: "loading" };
    }
    setPanels(loadingPanels);

    await Promise.all(
      enabledTasks.map(async (task) => {
        const res = await analyzeCode({
          code: file.content,
          language: file.language,
          filename: file.path,
          tasks: [task],
          signal: controller.signal,
        });
        if (runId !== runIdRef.current) return;

        if (!res.ok) {
          if (!firstError) firstError = res.error.message;
          setPanels((prev) => ({
            ...prev,
            [task]: {
              status: "error",
              error: res.error.message,
              rawText: res.error.rawText,
              parseError: res.error.code === "parse_error",
            },
          }));
          return;
        }

        anySuccess = true;
        if (task === "explain" && res.result.explanation) {
          collected.explanation = res.result.explanation;
        }
        if (task === "fixBugs" && res.result.bug_fixes) {
          collected.bug_fixes = res.result.bug_fixes;
        }
        if (task === "generateTests" && res.result.tests) {
          collected.tests = res.result.tests;
        }
        if (task === "suggestImprovements" && res.result.improvements) {
          collected.improvements = res.result.improvements;
        }
        if (res.missingTasks.includes(task)) {
          setMissingTasks((prev) =>
            prev.includes(task) ? prev : [...prev, task]
          );
        }
        setPanels((prev) => ({
          ...prev,
          [task]: { status: "success", result: res.result },
        }));
      })
    );

    if (runId !== runIdRef.current) return;

    await saveRun({
      filename: file.path,
      language: file.language,
      code: file.content,
      tasks: enabledTasks,
      result: anySuccess ? collected : undefined,
      error: anySuccess ? undefined : firstError,
    });
  }, [enabledTasks, files, includedIds, repoMode, saveRun, selectedFile]);

  const retryTask = useCallback(
    async (task: TaskId) => {
      if (!selectedFile || repoMode) {
        await runAnalyze();
        return;
      }
      const controller = abortRef.current ?? new AbortController();
      abortRef.current = controller;
      const runId = runIdRef.current;
      setPanels((prev) => ({ ...prev, [task]: { status: "loading" } }));
      const res = await analyzeCode({
        code: selectedFile.content,
        language: selectedFile.language,
        filename: selectedFile.path,
        tasks: [task],
        signal: controller.signal,
      });
      if (runId !== runIdRef.current) return;
      if (!res.ok) {
        setPanels((prev) => ({
          ...prev,
          [task]: {
            status: "error",
            error: res.error.message,
            rawText: res.error.rawText,
            parseError: res.error.code === "parse_error",
          },
        }));
        return;
      }
      setPanels((prev) => ({
        ...prev,
        [task]: { status: "success", result: res.result },
      }));
    },
    [repoMode, runAnalyze, selectedFile]
  );

  function openHistoryEntry(entry: HistoryEntry) {
    setHistoryOpen(false);
    clearResults();
    setRequestedTasks(entry.tasks);
    if (entry.code) {
      const file: CodeFile = {
        id: `history-${entry.id}`,
        name: entry.filename.split("/").pop() || entry.filename,
        path: entry.filename,
        content: entry.code,
        language: entry.language,
        size: entry.code.length,
      };
      setFiles([file]);
      setSelectedId(file.id);
      setIncludedIds(new Set([file.id]));
    }
    if (entry.result) {
      setLegacyResult(entry.result);
      setRepoSummary(entry.result.repo_summary || null);
      const next: Record<TaskId, TaskPanelState> = { ...EMPTY_PANELS };
      for (const t of entry.tasks) {
        next[t] = { status: "success", result: entry.result };
      }
      setPanels(next);
    } else if (entry.error) {
      setLegacyError(entry.error);
    }
    setRepoMode(Boolean(entry.repoMode));
    setNotices([
      {
        type: "info",
        message: `Opened history entry from ${new Date(entry.timestamp).toLocaleString()}.`,
      },
    ]);
  }

  const rerunHistoryEntry = useCallback(
    async (entry: HistoryEntry) => {
      if (!entry.code) return;
      setHistoryOpen(false);
      const file: CodeFile = {
        id: `history-rerun-${entry.id}`,
        name: entry.filename.split("/").pop() || entry.filename,
        path: entry.filename,
        content: entry.code,
        language: entry.language,
        size: entry.code.length,
      };
      const entryTasks = entry.tasks.length
        ? entry.tasks
        : (Object.keys(DEFAULT_TASKS) as TaskId[]);
      const nextTasks = { ...DEFAULT_TASKS };
      (Object.keys(nextTasks) as TaskId[]).forEach((t) => {
        nextTasks[t] = entryTasks.includes(t);
      });

      setFiles([file]);
      setSelectedId(file.id);
      setIncludedIds(new Set([file.id]));
      setRepoMode(false);
      setTasks(nextTasks);
      setNotices([
        {
          type: "info",
          message: `Re-running analysis for ${entry.filename}.`,
        },
      ]);

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      const runId = runIdRef.current + 1;
      runIdRef.current = runId;

      setPanels(EMPTY_PANELS);
      setMissingTasks([]);
      setLegacyError(null);
      setLegacyRaw(null);
      setLegacyParseError(false);
      setLegacyResult(null);
      setRepoSummary(null);
      setRequestedTasks(entryTasks);

      const collected: AnalysisResult = {};
      let firstError: string | undefined;
      let anySuccess = false;

      await Promise.all(
        entryTasks.map(async (task) => {
          setPanels((prev) => ({ ...prev, [task]: { status: "loading" } }));
          const res = await analyzeCode({
            code: file.content,
            language: file.language,
            filename: file.path,
            tasks: [task],
            signal: controller.signal,
          });
          if (runId !== runIdRef.current) return;
          if (!res.ok) {
            if (!firstError) firstError = res.error.message;
            setPanels((prev) => ({
              ...prev,
              [task]: {
                status: "error",
                error: res.error.message,
                rawText: res.error.rawText,
                parseError: res.error.code === "parse_error",
              },
            }));
            return;
          }
          anySuccess = true;
          if (task === "explain" && res.result.explanation) {
            collected.explanation = res.result.explanation;
          }
          if (task === "fixBugs" && res.result.bug_fixes) {
            collected.bug_fixes = res.result.bug_fixes;
          }
          if (task === "generateTests" && res.result.tests) {
            collected.tests = res.result.tests;
          }
          if (task === "suggestImprovements" && res.result.improvements) {
            collected.improvements = res.result.improvements;
          }
          setPanels((prev) => ({
            ...prev,
            [task]: { status: "success", result: res.result },
          }));
        })
      );

      if (runId !== runIdRef.current) return;
      await saveRun({
        filename: file.path,
        language: file.language,
        code: file.content,
        tasks: entryTasks,
        result: anySuccess ? collected : undefined,
        error: anySuccess ? undefined : firstError,
      });
    },
    [saveRun]
  );

  const statusLabel = anyPanelLoading
    ? "Calling grok-4.5…"
    : legacyError
      ? "Error"
      : requestedTasks.length > 0
        ? "Analysis complete"
        : files.length
          ? `${files.length} file${files.length === 1 ? "" : "s"} ready`
          : "Waiting for code";

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="brand">
          <div className="brand-mark">CL</div>
          <div className="brand-text">
            <h1>Code Lens</h1>
            <p>Analyze code with grok-4.5 — explain, fix, test, improve</p>
          </div>
        </div>
        <div className="header-actions">
          <label
            className={`repo-toggle ${repoMode ? "on" : ""}`}
            title="Analyze multiple files together"
          >
            <input
              type="checkbox"
              checked={repoMode}
              disabled={anyPanelLoading}
              onChange={(e) => {
                setRepoMode(e.target.checked);
                clearResults();
              }}
            />
            <span>Repo mode</span>
          </label>
          <TaskToggles
            enabled={tasks}
            disabled={anyPanelLoading}
            onChange={(id, value) =>
              setTasks((prev) => ({ ...prev, [id]: value }))
            }
          />
          <button
            type="button"
            className="btn-ghost"
            disabled={anyPanelLoading}
            onClick={() => setHistoryOpen(true)}
          >
            History
          </button>
          <button
            type="button"
            className="btn-primary"
            disabled={!canAnalyze}
            onClick={() => void runAnalyze()}
            title={
              !repoMode && !selectedFile
                ? "Select a file to analyze"
                : enabledTasks.length === 0
                  ? "Enable at least one task"
                  : "Analyze with grok-4.5"
            }
          >
            {anyPanelLoading ? "Analyzing…" : "Analyze"}
          </button>
        </div>
      </header>

      {selectionHint && (
        <div className="banner warn selection-hint">{selectionHint}</div>
      )}

      <main className="app-main">
        <section className="pane left-pane" aria-label="Files">
          <div className="pane-header">
            <h2>Files</h2>
            {files.length > 0 && (
              <button
                type="button"
                className="btn-ghost"
                disabled={anyPanelLoading}
                onClick={() => {
                  setFiles([]);
                  setSelectedId(null);
                  setIncludedIds(new Set());
                  setNotices([]);
                  clearResults();
                }}
              >
                Clear
              </button>
            )}
          </div>
          <div className="pane-body">
            <DropZone onFiles={handleFiles} disabled={anyPanelLoading} />
            <GitHubImport
              disabled={anyPanelLoading}
              onImported={(imported, message) => {
                setFiles(imported);
                setSelectedId(imported[0]?.id ?? null);
                setIncludedIds(new Set(imported.map((f) => f.id)));
                setNotices([{ type: "info", message }]);
                clearResults();
              }}
            />
            {notices.length > 0 && (
              <div className="notices">
                {notices.map((n, i) => (
                  <div key={i} className={`notice ${n.type}`}>
                    <span>{n.message}</span>
                    <button
                      type="button"
                      className="notice-dismiss"
                      aria-label="Dismiss"
                      onClick={() =>
                        setNotices((prev) => prev.filter((_, j) => j !== i))
                      }
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}
            <FileTree
              files={files}
              selectedId={selectedId}
              onSelect={setSelectedId}
              repoMode={repoMode}
              includedIds={repoMode ? includedIds : null}
              onToggleInclude={(id) => {
                setIncludedIds((prev) => {
                  const next = new Set(prev);
                  if (next.has(id)) next.delete(id);
                  else next.add(id);
                  return next;
                });
              }}
            />
            <SampleLoader onLoad={loadSample} disabled={anyPanelLoading} />
          </div>
        </section>

        <section className="pane" aria-label="Code">
          <div className="pane-header">
            <h2>Code</h2>
          </div>
          <div className="pane-body">
            <CodeViewer file={selectedFile} />
          </div>
        </section>

        <section className="pane" aria-label="Analysis results">
          <div className="pane-header">
            <h2>Results</h2>
          </div>
          <div className="pane-body">
            <ResultsPanel
              loading={legacyLoading && repoMode}
              error={legacyError}
              rawText={legacyRaw}
              parseError={legacyParseError}
              result={legacyResult}
              requestedTasks={
                requestedTasks.length ? requestedTasks : enabledTasks
              }
              missingTasks={missingTasks}
              codeLanguage={selectedFile?.language ?? "javascript"}
              sourceCode={selectedFile?.content ?? ""}
              sourceFilename={selectedFile?.name ?? "code.txt"}
              panels={repoMode ? undefined : panels}
              repoSummary={repoSummary}
              repoLoading={repoLoading}
              onRetry={() => void runAnalyze()}
              onRetryTask={(t) => void retryTask(t)}
            />
          </div>
        </section>
      </main>

      <footer className="status-bar">
        <span>
          <span
            className={`status-dot ${anyPanelLoading ? "busy" : legacyError ? "err" : ""}`}
          />
          {statusLabel}
        </span>
        <span>
          xAI Responses API · model <code>grok-4.5</code> · key stays server-side
        </span>
      </footer>

      <HistoryDrawer
        open={historyOpen}
        entries={history}
        onClose={() => setHistoryOpen(false)}
        onOpen={openHistoryEntry}
        onRerun={rerunHistoryEntry}
        onClear={() => {
          clearHistory();
          setHistory([]);
        }}
      />
    </div>
  );
}
