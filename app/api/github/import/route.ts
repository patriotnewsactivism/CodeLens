import { NextRequest, NextResponse } from "next/server";
import { detectLanguage, isLikelyTextFile, looksBinary } from "@/lib/language";
import { shouldSkipPath } from "@/lib/upload";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_FILES = 100;
const MAX_FILE_BYTES = 200_000;
const MAX_TOTAL_BYTES = 2_000_000;

interface GhTreeItem {
  path: string;
  type: string;
  size?: number;
  url?: string;
  sha?: string;
}

function parseGithubUrl(input: string): {
  owner: string;
  repo: string;
  ref?: string;
  pathPrefix?: string;
} | null {
  const trimmed = input.trim().replace(/\.git$/, "");
  // https://github.com/owner/repo[/tree/ref/path]
  const m = trimmed.match(
    /^https?:\/\/github\.com\/([^/]+)\/([^/]+)(?:\/(?:tree|blob)\/([^/]+)(?:\/(.*))?)?$/i
  );
  if (m) {
    return {
      owner: m[1],
      repo: m[2],
      ref: m[3],
      pathPrefix: m[4] ? m[4].replace(/\/$/, "") : undefined,
    };
  }
  // owner/repo
  const short = trimmed.match(/^([^/\s]+)\/([^/\s]+)$/);
  if (short) {
    return { owner: short[1], repo: short[2] };
  }
  return null;
}

function authHeaders(): HeadersInit {
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "User-Agent": "Code-Lens",
    "X-GitHub-Api-Version": "2022-11-28",
  };
  const token = process.env.GITHUB_TOKEN?.trim();
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

export async function POST(req: NextRequest) {
  let body: { url?: string; pathPrefix?: string; ref?: string };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json(
      { ok: false, error: { code: "bad_request", message: "Invalid JSON body." } },
      { status: 400 }
    );
  }

  const parsed = typeof body.url === "string" ? parseGithubUrl(body.url) : null;
  if (!parsed) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "bad_request",
          message:
            "Provide a public GitHub URL like https://github.com/owner/repo or owner/repo.",
        },
      },
      { status: 400 }
    );
  }

  const pathPrefix = (body.pathPrefix || parsed.pathPrefix || "")
    .replace(/^\/+/, "")
    .replace(/\/$/, "");
  const ref = body.ref || parsed.ref;

  try {
    // Resolve default branch if needed
    let treeRef = ref;
    if (!treeRef) {
      const repoRes = await fetch(
        `https://api.github.com/repos/${parsed.owner}/${parsed.repo}`,
        { headers: authHeaders() }
      );
      if (repoRes.status === 404) {
        return NextResponse.json(
          {
            ok: false,
            error: {
              code: "not_found",
              message:
                "Repository not found. Private repos require GITHUB_TOKEN on the server.",
            },
          },
          { status: 404 }
        );
      }
      if (repoRes.status === 403 || repoRes.status === 429) {
        return NextResponse.json(
          {
            ok: false,
            error: {
              code: "rate_limited",
              message:
                "GitHub rate limit hit. Set GITHUB_TOKEN on the server and retry.",
            },
          },
          { status: 429 }
        );
      }
      if (!repoRes.ok) {
        return NextResponse.json(
          {
            ok: false,
            error: {
              code: "upstream_http",
              message: `GitHub API error (HTTP ${repoRes.status}).`,
            },
          },
          { status: 502 }
        );
      }
      const repoJson = (await repoRes.json()) as { default_branch?: string };
      treeRef = repoJson.default_branch || "main";
    }

    const treeRes = await fetch(
      `https://api.github.com/repos/${parsed.owner}/${parsed.repo}/git/trees/${encodeURIComponent(treeRef)}?recursive=1`,
      { headers: authHeaders() }
    );

    if (treeRes.status === 404) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "not_found",
            message: `Tree not found for ref “${treeRef}”.`,
          },
        },
        { status: 404 }
      );
    }
    if (treeRes.status === 403 || treeRes.status === 429) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "rate_limited",
            message:
              "GitHub rate limit hit. Set GITHUB_TOKEN on the server and retry.",
          },
        },
        { status: 429 }
      );
    }
    if (!treeRes.ok) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "upstream_http",
            message: `GitHub tree API error (HTTP ${treeRes.status}).`,
          },
        },
        { status: 502 }
      );
    }

    const treeJson = (await treeRes.json()) as {
      tree?: GhTreeItem[];
      truncated?: boolean;
    };
    const tree = Array.isArray(treeJson.tree) ? treeJson.tree : [];

    let candidates = tree.filter(
      (item) =>
        item.type === "blob" &&
        typeof item.path === "string" &&
        isLikelyTextFile(item.path) &&
        !shouldSkipPath(item.path) &&
        (item.size == null || item.size <= MAX_FILE_BYTES * 4)
    );

    if (pathPrefix) {
      candidates = candidates.filter(
        (item) =>
          item.path === pathPrefix || item.path.startsWith(`${pathPrefix}/`)
      );
    }

    // Prefer smaller files first to fit more under total cap
    candidates.sort((a, b) => (a.size || 0) - (b.size || 0));

    const files: Array<{
      id: string;
      name: string;
      path: string;
      content: string;
      language: string;
      size: number;
    }> = [];
    let totalBytes = 0;
    let skipped = 0;

    for (const item of candidates) {
      if (files.length >= MAX_FILES) {
        skipped += 1;
        continue;
      }
      if ((item.size || 0) > MAX_FILE_BYTES) {
        skipped += 1;
        continue;
      }

      const rawUrl = `https://raw.githubusercontent.com/${parsed.owner}/${parsed.repo}/${encodeURIComponent(treeRef!)}/${item.path
        .split("/")
        .map(encodeURIComponent)
        .join("/")}`;

      let text: string;
      try {
        const contentRes = await fetch(rawUrl, {
          headers: { "User-Agent": "Code-Lens" },
        });
        if (!contentRes.ok) {
          skipped += 1;
          continue;
        }
        text = await contentRes.text();
      } catch {
        skipped += 1;
        continue;
      }

      if (looksBinary(text) || !text.trim()) {
        skipped += 1;
        continue;
      }

      if (text.length > MAX_FILE_BYTES) {
        text = text.slice(0, MAX_FILE_BYTES);
      }
      if (totalBytes + text.length > MAX_TOTAL_BYTES) {
        skipped += 1;
        continue;
      }

      totalBytes += text.length;
      const name = item.path.split("/").pop() || item.path;
      files.push({
        id: `gh-${item.sha || item.path}`,
        name,
        path: item.path,
        content: text,
        language: detectLanguage(name),
        size: text.length,
      });
    }

    if (files.length === 0) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "empty",
            message:
              "No source files matched filters under the given path. Try a different prefix.",
          },
        },
        { status: 400 }
      );
    }

    return NextResponse.json({
      ok: true,
      repo: `${parsed.owner}/${parsed.repo}`,
      ref: treeRef,
      pathPrefix: pathPrefix || null,
      truncated: Boolean(treeJson.truncated) || skipped > 0,
      skipped,
      files,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "GitHub import failed";
    return NextResponse.json(
      {
        ok: false,
        error: { code: "unknown", message: msg.slice(0, 300) },
      },
      { status: 500 }
    );
  }
}
