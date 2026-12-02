import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

function extractAvoidTerms(glossaryMarkdown: string): string[] {
  const terms: string[] = [];
  for (const line of glossaryMarkdown.split(/\r?\n/)) {
    const match = /^_Avoid_:\s*(.+)$/.exec(line.trim());
    if (!match) continue;
    const cleaned = match[1].replace(/（[^）]*）/g, "");
    for (const part of cleaned.split(/[、,]/)) {
      const term = part.trim();
      if (term.length > 0) terms.push(term);
    }
  }
  return terms;
}

describe("glossary _Avoid_ terms", () => {
  it("does not appear in index.html or user-facing component copy", () => {
    const glossary = readFileSync("CONTEXT.md", "utf8");
    const avoidTerms = extractAvoidTerms(glossary);
    expect(avoidTerms.length).toBeGreaterThan(0);

    const filesToCheck = [
      "index.html",
      ...readdirSync("src/components")
        .filter((name) => name.endsWith(".tsx") && !name.endsWith(".test.tsx"))
        .map((name) => join("src/components", name)),
    ];

    const violations: string[] = [];
    for (const filePath of filesToCheck) {
      const content = readFileSync(filePath, "utf8");
      for (const term of avoidTerms) {
        if (content.includes(term)) {
          violations.push(`${filePath}: "${term}"`);
        }
      }
    }

    expect(violations).toEqual([]);
  });
});
