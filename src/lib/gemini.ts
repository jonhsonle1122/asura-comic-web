/**
 * Gọi Gemini Embedding phía server (KHÔNG bao giờ lộ GEMINI_API_KEY ra
 * client — biến không có tiền tố NEXT_PUBLIC_).
 *
 * Model hiện hành: gemini-embedding-001 (stable), outputDimensionality
 * 768 cho gọn jsonb. Task type RETRIEVAL_DOCUMENT khi nhúng truyện,
 * RETRIEVAL_QUERY khi nhúng câu hỏi tìm kiếm.
 */
export const EMBED_MODEL = "gemini-embedding-001";
export const EMBED_DIMS = 768;

export const MISSING_GEMINI_KEY_MSG =
  "Chưa gắn GEMINI_API_KEY: lấy khóa miễn phí tại https://aistudio.google.com/apikey " +
  "(Create API key), thêm vào Vercel → Settings → Environment Variables với tên " +
  "GEMINI_API_KEY rồi Redeploy. Chưa có khóa thì tìm kiếm vẫn chạy theo từ khóa, " +
  "chỉ thiếu phần hiểu nghĩa bằng AI.";

export function hasGeminiKey(): boolean {
  return Boolean(process.env.GEMINI_API_KEY);
}

/**
 * Nhúng một loạt văn bản. Trả mảng vector cùng thứ tự đầu vào.
 * Ném Error với thông điệp rõ khi Gemini trả lỗi.
 */
export async function embedTexts(
  texts: string[],
  taskType: "RETRIEVAL_DOCUMENT" | "RETRIEVAL_QUERY",
): Promise<number[][]> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error(MISSING_GEMINI_KEY_MSG);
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
