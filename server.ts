import express from "express";
import http from "http";
import path from "path";
import dotenv from "dotenv";
import { GoogleGenAI } from "@google/genai";

dotenv.config();

const app = express();
const httpServer = http.createServer(app);
const PORT = Number(process.env.PORT) || 3000;
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-3.6-flash";

// Lazy initialized Gemini client for absolute safety during app boot
let aiClient: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI | null {
  if (aiClient) return aiClient;
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key || key === "MY_GEMINI_API_KEY") {
    return null;
  }
  aiClient = new GoogleGenAI({
    apiKey: key,
    httpOptions: {
      headers: {
        "User-Agent": "music-song-studio",
      },
    },
  });
  return aiClient;
}

app.use(express.json({ limit: "1mb" }));

// Health and capability status endpoint
app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    aiConfigured: Boolean(getGeminiClient()),
    model: GEMINI_MODEL,
  });
});

// API route for lyrics generation using server-side Gemini Flash
app.post("/api/lyrics/generate", async (req, res) => {
  try {
    const { songTitle, language, mood, instruments } = req.body ?? {};
    const safeTitle = typeof songTitle === "string" ? songTitle.slice(0, 120) : "Untitled Melody";
    const safeLanguage = typeof language === "string" ? language.slice(0, 80) : "English";
    const safeMood = typeof mood === "string" ? mood.slice(0, 80) : "Ethereal & Melodic";
    const safeInstruments = Array.isArray(instruments)
      ? instruments.filter((i): i is string => typeof i === "string").slice(0, 16)
      : [];

    const client = getGeminiClient();
    if (!client) {
      res.status(503).json({
        code: "MISSING_API_KEY",
        error:
          "GEMINI_API_KEY is not configured on the server. Add it to .env or use the built-in Lyric Template Composer.",
      });
      return;
    }

    const response = await client.models.generateContent({
      model: GEMINI_MODEL,
      contents: `Write professional, creative, and evocative song lyrics for a song that the user is currently finalizing in their digital music studio based on these parameters:
- Song Title: "${safeTitle}"
- Language & Aesthetic: ${safeLanguage}
- Lyric Vibe/Mood: ${safeMood}
- Arranged Instruments: ${safeInstruments.length > 0 ? safeInstruments.join(", ") : "Acoustic & Classical Ensemble"}

Please structure the output cleanly as standard lyric stanzas with bracketed labels:
[Intro]
[Verse 1]
[Chorus]
[Verse 2]
[Chorus]
[Bridge]
[Outro]

Provide ONLY the raw lyrical text directly without any extra assistant preambles, introductory thoughts, conversational notes, or markdown backtick code blocks.`,
    });

    const generatedText = (response.text || "").trim();
    if (!generatedText) {
      res.status(502).json({ error: "Gemini returned an empty response. Please try again." });
      return;
    }

    res.json({ lyrics: generatedText });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to generate lyrics.";
    console.error("Lyrics generation failure:", error);
    res.status(500).json({ error: message });
  }
});

// Setup Vite middleware or static serving
async function setupServer() {
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === "true" ? false : { server: httpServer },
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(
      `Music & Song Studio running at http://localhost:${PORT} in ${process.env.NODE_ENV || "development"} mode`
    );
  });
}

setupServer();
