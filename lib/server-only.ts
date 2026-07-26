/**
 * Lightweight server-only guard (avoids hard dep when npm registry is unreachable).
 * Import this only from server modules.
 */
if (typeof window !== "undefined") {
  throw new Error(
    "This module is server-only and must not be imported from client components."
  );
}

export {};
