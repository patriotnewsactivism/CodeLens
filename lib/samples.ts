import type { CodeFile } from "./types";

export interface SampleSnippet {
  id: string;
  title: string;
  blurb: string;
  file: CodeFile;
}

/** Three built-in demos — different languages, intentional issues where noted. */
export const SAMPLES: SampleSnippet[] = [
  {
    id: "js-off-by-one",
    title: "JS off-by-one",
    blurb: "Loop bug in a sum helper",
    file: {
      id: "sample-js-sum",
      name: "sumRange.js",
      path: "samples/sumRange.js",
      language: "javascript",
      size: 0,
      content: `/**
 * Sum integers from start to end (inclusive).
 * Demo sample: contains an off-by-one bug in the loop bound.
 */
function sumRange(start, end) {
  let total = 0;
  // Bug: uses < instead of <=, so 'end' is never included
  for (let i = start; i < end; i++) {
    total += i;
  }
  return total;
}

// Expected: sumRange(1, 5) === 15 (1+2+3+4+5)
// Actual with bug: 10 (1+2+3+4)
module.exports = { sumRange };
`,
    },
  },
  {
    id: "py-empty-list",
    title: "Python edge case",
    blurb: "Empty list not handled",
    file: {
      id: "sample-py-avg",
      name: "average.py",
      path: "samples/average.py",
      language: "python",
      size: 0,
      content: `"""Compute the average of a list of numbers.

Demo sample: does not handle an empty-list edge case.
"""


def average(numbers):
    """Return the arithmetic mean of numbers.

    Raises ZeroDivisionError when numbers is empty.
    """
    total = 0
    for n in numbers:
        total += n
    # Bug: no guard for empty list → ZeroDivisionError
    return total / len(numbers)


if __name__ == "__main__":
    print(average([10, 20, 30]))  # 20.0
    print(average([]))            # crashes
`,
    },
  },
  {
    id: "ts-refactor",
    title: "TS utility",
    blurb: "Correct but missing tests",
    file: {
      id: "sample-ts-group",
      name: "groupBy.ts",
      path: "samples/groupBy.ts",
      language: "typescript",
      size: 0,
      content: `/**
 * Group items by a key selector.
 * Demo sample: correct behavior, but verbose and missing unit tests.
 * Good candidate for refactor + test generation.
 */
export function groupBy<T, K extends string | number | symbol>(
  items: T[],
  keyFn: (item: T) => K
): Record<K, T[]> {
  const result = {} as Record<K, T[]>;

  for (let index = 0; index < items.length; index++) {
    const item = items[index];
    const key = keyFn(item);

    if (result[key] === undefined) {
      result[key] = [];
    }

    const bucket = result[key];
    bucket.push(item);
  }

  return result;
}

export function groupByProperty<T extends Record<string, unknown>>(
  items: T[],
  property: keyof T
): Record<string, T[]> {
  return groupBy(items, (item) => String(item[property]));
}
`,
    },
  },
];

// Fill size from content length
for (const sample of SAMPLES) {
  sample.file.size = sample.file.content.length;
}
