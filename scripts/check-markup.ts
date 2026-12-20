import fs from "node:fs";
import path from "node:path";

const VIEWS_DIR = path.resolve(process.cwd(), "src/views");
const REQUIRED_VIEWS = [
  "full.liquid",
  "half_horizontal.liquid",
  "half_vertical.liquid",
  "quadrant.liquid",
];
const ALL_FILES = ["shared.liquid", ...REQUIRED_VIEWS];

// Matches common Unicode emoji ranges
const EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

interface CheckFailure {
  file: string;
  rule: string;
  detail: string;
}

function stripLiquidComments(src: string): string {
  return src.replace(/\{%-?\s*comment\s*-?%\}[\s\S]*?\{%-?\s*endcomment\s*-?%\}/g, "");
}

function checkFile(filename: string): CheckFailure[] {
  const fullPath = path.join(VIEWS_DIR, filename);
  const failures: CheckFailure[] = [];

  if (!fs.existsSync(fullPath)) {
    return [{ file: filename, rule: "required-file", detail: "Missing required view file" }];
  }

  const raw = fs.readFileSync(fullPath, "utf-8");
  const stripped = stripLiquidComments(raw);

  if (stripped.trim().length === 0) {
    failures.push({ file: filename, rule: "non-empty", detail: "Template is empty" });
    return failures;
  }

  if (/<style[\s>]/i.test(stripped)) {
    failures.push({
      file: filename,
      rule: "no-custom-css",
      detail: "Found <style> tag; TRMNL Framework 3.4 forbids custom CSS blocks",
    });
  }

  // Allow style="width: ...%" ONLY on .fill inside progress_bar
  const styleMatches = [...stripped.matchAll(/<[^>]*\sstyle\s*=\s*["']([^"']*)["'][^>]*>/gi)];
  for (const m of styleMatches) {
    const tag = m[0];
    const styleVal = m[1] ?? "";
    const isProgressFill = /class\s*=\s*["'][^"']*\bfill\b/i.test(tag) && /^\s*width\s*:/i.test(styleVal);
    if (!isProgressFill) {
      failures.push({
        file: filename,
        rule: "no-inline-style",
        detail: `Disallowed inline style attribute: ${tag.slice(0, 80)}`,
      });
    }
  }

  if (EMOJI_RE.test(stripped)) {
    failures.push({
      file: filename,
      rule: "no-emojis",
      detail: "Found emoji character; emojis render as tofu boxes on e-ink hardware",
    });
  }

  if (/\btrmnl\.(user|device|plugin_settings|system)\b/.test(stripped)) {
    failures.push({
      file: filename,
      rule: "no-trmnl-globals-in-3p",
      detail:
        "Found `trmnl.*` global reference; in Third Party plugins ONLY `merge_variables` is available in Liquid",
    });
  }

  if (/\bcustom_fields_values\b/.test(stripped)) {
    failures.push({
      file: filename,
      rule: "no-recipe-custom-fields",
      detail: "Found `custom_fields_values`; pass user preferences from your server via `merge_variables`",
    });
  }

  if (REQUIRED_VIEWS.includes(filename)) {
    if (/<div\s+[^>]*class=["'][^"']*\bview\b/i.test(stripped)) {
      failures.push({
        file: filename,
        rule: "no-view-wrapper",
        detail: "Do not wrap view markup in <div class=\"view\">; TRMNL provides .screen and .view automatically",
      });
    }
    if (!stripped.trimStart().startsWith('<div class="layout')) {
      failures.push({
        file: filename,
        rule: "starts-with-layout",
        detail: "View template should start directly with <div class=\"layout ...\">",
      });
    }
  }

  return failures;
}

const allFailures: CheckFailure[] = [];
for (const file of ALL_FILES) {
  allFailures.push(...checkFile(file));
}

if (allFailures.length > 0) {
  console.error(`\nMarkup check failed with ${allFailures.length} issue(s):\n`);
  for (const f of allFailures) {
    console.error(`  [${f.rule}] src/views/${f.file}: ${f.detail}`);
  }
  console.error("");
  process.exit(1);
}

console.log(`Markup check passed: ${ALL_FILES.length} templates verified (all 4 required 3P layouts + shared.liquid).`);
