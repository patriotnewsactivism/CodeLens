#!/usr/bin/env node
/**
 * Pre-flight check: refuse to start without XAI_API_KEY.
 * Loads .env.local / .env if present (Next.js style), then validates.
 */

const fs = require("fs");
const path = require("path");

function loadEnvFile(filename) {
  const full = path.join(process.cwd(), filename);
  if (!fs.existsSync(full)) return;
  const text = fs.readFileSync(full, "utf8");
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env) || process.env[key] === "") {
      process.env[key] = value;
    }
  }
}

loadEnvFile(".env.local");
loadEnvFile(".env");

const key = process.env.XAI_API_KEY;

if (!key || !String(key).trim() || String(key).includes("your-key-here")) {
  console.error("");
  console.error("╔══════════════════════════════════════════════════════════════╗");
  console.error("║  Code Lens — missing XAI_API_KEY                             ║");
  console.error("╚══════════════════════════════════════════════════════════════╝");
  console.error("");
  console.error("  The server will not start without an xAI API key.");
  console.error("");
  console.error("  1. Generate a key at:  https://console.x.ai");
  console.error("  2. Export it in your shell:");
  console.error("");
  console.error('       export XAI_API_KEY="xai-..."');
  console.error("");
  console.error("     On Windows PowerShell:");
  console.error("");
  console.error('       $env:XAI_API_KEY="xai-..."');
  console.error("");
  console.error("     Or create a .env.local file in the project root:");
  console.error("");
  console.error('       XAI_API_KEY=xai-...');
  console.error("");
  console.error("  Then re-run:  npm run dev");
  console.error("");
  process.exit(1);
}

console.log("✓ XAI_API_KEY is set — starting Code Lens.");
