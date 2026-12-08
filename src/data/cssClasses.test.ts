import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const STRUCTURAL_CLASSES = new Set(["song-search-wrap", "setlist-ledger-count"]);

describe("TSX className definitions", () => {
  it("ensures static className tokens in src/components/*.tsx exist in src/index.css", () => {
    const css = readFileSync("src/index.css", "utf8");
    const files = readdirSync("src/components")
      .filter((name) => name.endsWith(".tsx") && !name.endsWith(".test.tsx"))
      .map((name) => join("src/components", name));

    const missing: string[] = [];
    const attrPattern = /className="([^"]+)"/g;

    for (const filePath of files) {
      const content = readFileSync(filePath, "utf8");
      for (const match of content.matchAll(attrPattern)) {
        for (const cls of match[1].split(/\s+/).filter(Boolean)) {
          if (!STRUCTURAL_CLASSES.has(cls) && !css.includes(`.${cls}`)) {
            missing.push(`${filePath}: .${cls}`);
          }
        }
      }
    }

    expect(missing).toEqual([]);
  });
});
