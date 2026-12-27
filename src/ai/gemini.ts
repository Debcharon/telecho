import { FinishReason, GoogleGenAI, ThinkingLevel } from "@google/genai";
import { config } from "../config.js";
import { normalizeHistory, type AIProvider, type GenerateInput, type GenerateResult } from "./types.js";

const LEVELS = { low: ThinkingLevel.LOW, medium: ThinkingLevel.MEDIUM, high: ThinkingLevel.HIGH };

export class GeminiProvider implements AIProvider {
  readonly name = "gemini";
  private ai: GoogleGenAI;

  constructor(apiKey: string, private model: string) {
    if (!apiKey) throw new Error("GEMINI_API_KEY is missing");
    this.ai = new GoogleGenAI({ apiKey });
  }

  async generate({ system, history, maxTokens, search, signal }: GenerateInput): Promise<GenerateResult> {
    const res = await this.ai.models.generateContent({
      model: this.model,
      contents: normalizeHistory(history).map((t) => ({
        role: t.role === "assistant" ? "model" : "user",
        parts: [{ text: t.text }],
      })),
      config: {
        abortSignal: signal,
        systemInstruction: system,
        maxOutputTokens: maxTokens,
        thinkingConfig: config.thinkingLevel && { thinkingLevel: LEVELS[config.thinkingLevel] },
        tools: search ? [{ googleSearch: {} }] : undefined,
      },
    });
    const grounding = res.candidates?.[0]?.groundingMetadata;
    // 网页链接是 Google 的跳转地址，域名在 title 里
    const pages = (grounding?.groundingChunks ?? []).flatMap(({ web }) =>
      web?.uri ? [{ title: web.title || "Web", url: web.uri }] : [],
    );
    // Google 要求展示搜索结果时一并给出搜索建议
    const suggestions = (grounding?.webSearchQueries ?? []).map((q) => ({
      title: `Google: ${q}`,
      url: `https://www.google.com/search?q=${encodeURIComponent(q)}`,
    }));
    return {
      text: (res.text ?? "").trim(),
      sources: [...pages, ...suggestions],
      ...(res.candidates?.[0]?.finishReason === FinishReason.MAX_TOKENS && { truncated: true }),
    };
  }
}
