import express from "express";
import http from "http";
import path from "path";
import dotenv from "dotenv";
import { GoogleGenAI } from "@google/genai";

dotenv.config();

const app = express();
const httpServer = http.createServer(app);
const PORT = 3000;

// Lazy initialized Gemini client for absolute safety during app boot
let aiClient: any = null;

function getGeminiClient() {
  if (!aiClient) {
    const key = process.env.GEMINI_API_KEY;
    if (!key) {
      throw new Error("GEMINI_API_KEY is missing. Please add it to your environment secrets.");
    }
    aiClient = new GoogleGenAI({
      apiKey: key,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return aiClient;
}

app.use(express.json());

// API route for lyrics generation using server-side Gemini 3.5 Flash
app.post("/api/lyrics/generate", async (req, res) => {
  try {
    const { songTitle, language, mood, instruments } = req.body;
    
    const client = getGeminiClient();
    const response = await client.models.generateContent({
      model: "gemini-3.5-flash",
      contents: `Write professional, creative, and evocative song lyrics for a song that the user is currently finalizing in their digital music studio based on these parameters:
- Song Title: "${songTitle || "Untitled Melody"}"
- Language & Aesthetic: ${language || "English"}
- Lyric Vibe/Mood: ${mood || "Ethereal & Melodic"}
- Arranged Instruments: ${instruments && instruments.length > 0 ? instruments.join(", ") : "Indian Classical Instruments like Sitar, Bansuri, and Tabla"}

Please structure the output beautifully as standard lyric stanzas with bracketed labels:
[Intro]
[Verse 1]
[Chorus]
[Verse 2]
[Chorus]
[Bridge]
[Outro]

Provide ONLY the raw lyrical text directly without any extra assistant preambles, introductory thoughts, conversational notes, or markdown backtick code blocks (like \`\`\` or similar).`,
    });

    const generatedText = response.text || "";
    res.json({ lyrics: generatedText.trim() });
  } catch (error: any) {
    console.error("Lyrics generation failure:", error);
    res.status(500).json({ error: error.message || "Failed to generate lyrics." });
  }
});

// Setup Vite middleware or static serving
async function setupServer() {
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: {
          server: httpServer,
        },
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running at http://0.0.0.0:${PORT} in ${process.env.NODE_ENV || "development"} mode`);
  });
}

setupServer();
