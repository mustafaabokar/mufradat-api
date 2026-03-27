const express = require("express");
const cors = require("cors");
const fs = require("fs");
const path = require("path");
const { translate } = require("google-translate-api-x");

const app = express();
app.use(cors());

// Cache for translations to avoid repeated API calls
const translationCache = {};

let data;
try {
  const dataPath = path.join(__dirname, "data", "mufradat.json");
  const rawData = fs.readFileSync(dataPath, "utf-8");
  data = JSON.parse(rawData);
  console.log(`Loaded ${Object.keys(data).length} entries from mufradat.json`);
} catch (error) {
  console.error("Error loading data file:", error.message);
  process.exit(1);
}

app.use(express.json());

function normalizeRoot(root) {
  return root
    .replace(/[\u064B-\u065F]/g, "")
    .replace(/[-\s]/g, "")
    .trim();
}

function toPresentation(str) {
  const keys = Object.keys(data);
  const normalized = str.normalize("NFKC").replace(/[\u064B-\u065F]/g, "").replace(/[-\s]/g, "").trim();
  const found = keys.find(k => {
    const keyNorm = k.normalize("NFKC").replace(/[\u064B-\u065F]/g, "").replace(/[-\s]/g, "").trim();
    return keyNorm === normalized;
  });
  return found || normalized;
}

// Translate Arabic text to English with caching
async function translateToEnglish(arabicText) {
  if (!arabicText) return "";
  
  // Check cache first
  if (translationCache[arabicText]) {
    return translationCache[arabicText];
  }
  
  try {
    const result = await translate(arabicText, { to: "en" });
    const englishText = result.text;
    // Cache the translation
    translationCache[arabicText] = englishText;
    return englishText;
  } catch (error) {
    console.error("Translation error:", error.message);
    return ""; // Return empty string if translation fails
  }
}

// Lookup endpoint - supports both GET and POST
app.get("/api/lookup", async (req, res) => {
  const root = normalizeRoot(req.query.root || "");
  if (!root) return res.json({ error: "No root provided" });
  
  const rawEntry = data[toPresentation(root)];
  if (!rawEntry) return res.json({ error: "Root not found" });
  
  // Translate the definition to English
  const englishDefinition = await translateToEnglish(rawEntry.definition);
  
  // Return entry with English translation
  const entry = {
    ...rawEntry,
    english_meaning: englishDefinition,
  };
  
  res.json(entry);
});

app.post("/api/lookup", async (req, res) => {
  const root = normalizeRoot(req.body.root || "");
  if (!root) return res.status(400).json({ error: "No root provided" });
  
  const rawEntry = data[toPresentation(root)];
  if (!rawEntry) return res.status(404).json({ error: "Root not found" });
  
  // Translate the definition to English
  const englishDefinition = await translateToEnglish(rawEntry.definition);
  
  // Return entry with English translation
  const entry = {
    ...rawEntry,
    english_meaning: englishDefinition,
  };
  
  res.json(entry);
});

app.get("/api/roots", (req, res) => {
  res.json(Object.keys(data));
});

app.get("/api/search", async (req, res) => {
  const query = req.query.q || "";
  const results = Object.values(data).filter(entry => entry.meaning?.includes(query));
  
  // Add English translations to search results
  const enrichedResults = await Promise.all(
    results.map(async (entry) => ({
      ...entry,
      english_meaning: await translateToEnglish(entry.definition),
    }))
  );
  
  res.json(enrichedResults);
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, "0.0.0.0", () => {
  console.log(`Server running on http://0.0.0.0:${PORT}`);
});