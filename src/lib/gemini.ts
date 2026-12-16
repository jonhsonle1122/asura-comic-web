import { getServiceClient } from "./supabase-admin";

/**
 * Gọi Gemini Embedding phía server (KHÔNG bao giờ lộ khóa ra client).
 *
 * Nguồn khóa, theo thứ tự ưu tiên:
 * 1. Database: bảng settings, key 'gemini_api_key' — admin dán khóa tại
 *    Admin → Cài đặt AI, đổi khóa có hiệu lực ngay không cần deploy lại.
 *    Policy settings_public_read chỉ cho anon đọc 2 key công khai
 *    (revenue_split, premium_chapter_price_vnd) nên khóa này anon
 *    không đọc được; chỉ API server (service role) đọc/ghi.
 * 2. Biến môi trường GEMINI_API_KEY trên Vercel (dự phòng).
 *
 * Model hiện hành: gemini-embedding-001 (stable), outputDimensionality
 * 768 cho gọn jsonb. Task type RETRIEVAL_DOCUMENT khi nhúng truyện,
 * RETRIEVAL_QUERY khi nhúng câu hỏi tìm kiếm.
 */
export const EMBED_MODEL = "gemini-embedding-001";
export const EMBED_DIMS = 768;
export const GEMINI_KEY_SETTING = "gemini_api_key";

export const MISSING_GEMINI_KEY_MSG =
  "Chưa có khóa Gemini API: vào Admin → Cài đặt AI, dán khóa lấy miễn phí tại " +
  "aistudio.google.com/apikey (Create API key) rồi bấm Lưu khóa. " +
  "Chưa có khóa thì tìm kiếm vẫn chạy theo từ khóa, chỉ thiếu phần hiểu nghĩa bằng AI.";

export type GeminiKeySource = "database" | "env" | "none";

export interface ResolvedGeminiKey {
  key: string | null;
  source: GeminiKeySource;
}

// Cache ngắn để đổi khóa trong admin có hiệu lực nhanh mà không
// truy vấn database ở mọi lượt tìm kiếm.
const CACHE_MS = 60_000;
let cache: { at: number; value: ResolvedGeminiKey } | null = null;

export function invalidateGeminiKeyCache(): void {
  cache = null;
}

function extractKey(value: unknown): string | null {
  if (typeof value === "string" && value.trim()) return value.trim();
  if (value && typeof value === "object") {
    const v = (value as { apiKey?: unknown }).apiKey;
    if (typeof v === "string" && v.trim()) return v.trim();
  }
  return null;
}

/** Khóa đang hiệu lực: settings.gemini_api_key → env GEMINI_API_KEY. */
export async function resolveGeminiKey(
  forceFresh = false,
): Promise<ResolvedGeminiKey> {
  if (!forceFresh && cache && Date.now() - cache.at < CACHE_MS) {
    return cache.value;
  }
  let value: ResolvedGeminiKey = { key: null, source: "none" };
  const sb = getServiceClient();
  if (sb) {
    const { data } = await sb
      .from("settings")
      .select("value")
      .eq("key", GEMINI_KEY_SETTING)
      .maybeSingle();
    const dbKey = extractKey(data?.value);
    if (dbKey) value = { key: dbKey, source: "database" };
  }
  if (!value.key && process.env.GEMINI_API_KEY) {
    value = { key: process.env.GEMINI_API_KEY, source: "env" };
  }
  cache = { at: Date.now(), value };
  return value;
}

export async function hasGeminiKey(): Promise<boolean> {
  return Boolean((await resolveGeminiKey()).key);
}

/** Trạng thái an toàn để trả ra client: không bao giờ gồm khóa đầy đủ. */
export async function geminiKeyStatus(): Promise<{
  configured: boolean;
  source: GeminiKeySource;
  masked: string | null;
  model: string;
}> {
  const { key, source } = await resolveGeminiKey(true);
  return {
    configured: Boolean(key),
    source,
    masked: key ? `••••${key.slice(-4)}` : null,
    model: EMBED_MODEL,
  };
}

/**
 * Nhúng một loạt văn bản bằng khóa cho trước.
 * Trả mảng vector cùng thứ tự đầu vào. Ném Error rõ khi Gemini lỗi.
 */
export async function embedTextsWithKey(
  key: string,
  texts: string[],
  taskType: "RETRIEVAL_DOCUMENT" | "RETRIEVAL_QUERY",
): Promise<number[][]> {
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${EMBED_MODEL}:batchEmbedContents`,
    {
      method: "POST",
      headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
      body: JSON.stringify({
        requests: texts.map((text) => ({
          model: `models/${EMBED_MODEL}`,
          content: { parts: [{ text }] },
          taskType,
          outputDimensionality: EMBED_DIMS,
        })),
      }),
    },
  );
  const j = (await res.json().catch(() => ({}))) as {
    embeddings?: { values?: number[] }[];
    error?: { message?: string };
  };
  if (!res.ok) {
    throw new Error(
      `Gemini embedding lỗi ${res.status}: ${j.error?.message ?? "không rõ nguyên nhân"}`,
    );
  }
  const vectors = (j.embeddings ?? []).map((e) => e.values ?? []);
  if (vectors.length !== texts.length || vectors.some((v) => v.length === 0)) {
    throw new Error("Gemini embedding trả thiếu vector, thử lại sau.");
  }
  return vectors;
}

/** Nhúng bằng khóa đang hiệu lực (database → env). */
export async function embedTexts(
  texts: string[],
  taskType: "RETRIEVAL_DOCUMENT" | "RETRIEVAL_QUERY",
): Promise<number[][]> {
  const { key } = await resolveGeminiKey();
  if (!key) throw new Error(MISSING_GEMINI_KEY_MSG);
  return embedTextsWithKey(key, texts, taskType);
}

/** Test một khóa bằng lượt nhúng ngắn; trả thời gian phản hồi ms. */
export async function testGeminiKey(key: string): Promise<number> {
  const start = Date.now();
  await embedTextsWithKey(key, ["kiểm tra kết nối"], "RETRIEVAL_QUERY");
  return Date.now() - start;
}
