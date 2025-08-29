// llm.js
import { GoogleGenAI } from "@google/genai";
import fetch from "node-fetch"; // Ensure node-fetch is installed

// --- Gemini client ---
const geminiClient = new GoogleGenAI({ apiKey: process.env.GOOGLE_API_KEY});

// embedding call - gemini
export const getEmbeddings = async (input, outputDim = 3072) => {
  const contents = Array.isArray(input) ? input : [input];

  try {
    const response = await geminiClient.models.embedContent({
      model: "gemini-embedding-001",
      contents,
      outputDimensionality: outputDim,
    });

    // Returns array of embeddings [{ values: [...] }]
    return response.embeddings;
  } catch (error) {
    console.error("Error fetching embeddings:", error);
    throw new Error("Failed to fetch embeddings");
  }
};

// --- OpenRouter streaming LLM call : Model LLama 3.1B ---
export const callLLMStream = async (prompt, onData) => {
  const OR_API_KEY = process.env.OPENROUTER_API_KEY;
  const OR_MODEL = "meta-llama/Llama-3.1-405B-Instruct";

  try {
    const res = await fetch(`https://api.openrouter.ai/v1/engines/${OR_MODEL}/completions`, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${OR_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        prompt,
        max_tokens: 1024,
        temperature: 0.7,
        stream: true,
      }),
    });

    if (!res.ok) {
      throw new Error(`OpenRouter API error: ${res.status} ${res.statusText}`);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder("utf-8");

    let done = false;
    while (!done) {
      const { value, done: doneReading } = await reader.read();
      done = doneReading;
      if (value) {
        const chunk = decoder.decode(value);
        onData(chunk);
      }
    }
  } catch (error) {
    console.error("Error calling LLM stream:", error);
    throw new Error("Failed to fetch LLM stream");
  }
};

// --- Optional simple non-stream LLM call ---
export const callLLM = async (prompt) => {
  let output = "";
  await callLLMStream(prompt, (chunk) => {
    output += chunk;
  });
  return output;
};
