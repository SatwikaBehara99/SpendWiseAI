import { GoogleGenAI } from "@google/genai";

/**
 * Server-only Google Gemini API client factory.
 * Never import or invoke this module from Client Components.
 */
export function getGeminiClient(): GoogleGenAI {
  if (typeof window !== "undefined") {
    throw new Error("getGeminiClient must only be called on the server.");
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("Missing GEMINI_API_KEY environment variable.");
  }

  return new GoogleGenAI({ apiKey });
}

export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
export const GEMINI_MODEL_CANDIDATES = [
  DEFAULT_GEMINI_MODEL,
  "gemini-flash-lite-latest",
] as const;
