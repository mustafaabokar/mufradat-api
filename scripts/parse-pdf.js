const fs = require("fs");
const path = require("path");

const args = process.argv.slice(2);
const getArg = (flag) => {
  const i = args.indexOf(flag);
  return i !== -1 ? args[i + 1] : null;
};

const INPUT_PDF = getArg("--input") || "./mufradat.pdf";
const OUTPUT_JSON = getArg("--output") || path.join(__dirname, "../data/mufradat.json");

const ARABIC_LETTERS = "\u0600-\u06FF\u064B-\u065F\uFB50-\uFDFF\uFE70-\uFEFF";
const ROOT_LINE_RE = new RegExp(`^[\\s]*[${ARABIC_LETTERS}]{2,10}[\\s]*$`);
const ROOT_COLON_RE = new RegExp(`^([${ARABIC_LETTERS}]{2,10})[\\s]*:`);

function stripDiacritics(str) {
  return str.replace(/[\u064B-\u065F]/g, "").trim();
}

async function main() {
  const { PDFParse } = require("pdf-parse");

  if (!fs.existsSync(INPUT_PDF)) {
    console.error(`❌ PDF not found at: ${INPUT_PDF}`);
    process.exit(1);
  }

  console.log(`📖 Reading: ${INPUT_PDF}`);
  const buffer = fs.readFileSync(INPUT_PDF);

const parser = new PDFParse({ data: buffer, verbosity: 0 });
const result = await parser.getText();
  const lines = result.text.split("\n");
  const index = {};

  let currentRoot = null;
  let currentLines = [];

  function flushEntry() {
    if (!currentRoot) return;
    const key = stripDiacritics(currentRoot);
    const rawText = currentLines.join(" ").replace(/\s+/g, " ").trim();
    const definition = rawText.split(/[.؟!]/)[0].slice(0, 300).trim();
    index[key] = { root: currentRoot, definition, rawText };
  }

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    const isBareRoot = ROOT_LINE_RE.test(trimmed);
    const colonMatch = ROOT_COLON_RE.exec(trimmed);

    if (isBareRoot) {
      flushEntry();
      currentRoot = trimmed.trim();
      currentLines = [];
    } else if (colonMatch) {
      flushEntry();
      currentRoot = colonMatch[1];
      const rest = trimmed.slice(colonMatch[0].length).trim();
      currentLines = rest ? [rest] : [];
    } else {
      currentLines.push(trimmed);
    }
  }

  flushEntry();

  const count = Object.keys(index).length;
  console.log(`✅ Parsed ${count} root entries`);

  fs.mkdirSync(path.dirname(OUTPUT_JSON), { recursive: true });
  fs.writeFileSync(OUTPUT_JSON, JSON.stringify(index, null, 2), "utf-8");
  console.log(`💾 Index saved to: ${OUTPUT_JSON}`);

  if (count === 0) {
    console.warn("⚠️  Zero entries extracted. Your PDF may use a different layout.");
  }
}

main().catch((err) => {
  console.error("Fatal error:", err.message);
  process.exit(1);
});