import { NextResponse } from "next/server";
import { isGeminiApiConfigured } from "@/lib/gemini/insights";

export async function GET() {
  return NextResponse.json({
    status: "ok",
    service: "spendwise-ai",
    aiConfigured: isGeminiApiConfigured(),
  });
}
