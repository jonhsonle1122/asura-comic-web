/**
 * Hậu xử lý câu trả lời chatbot gợi ý truyện.
 *
 * Model hay viết sai tên truyện một dấu (vd "Pháp Sư Tháp Cáp" thay vì
 * "Pháp Sư Tháp Cấp") hoặc quên kèm mã [comic:slug], khiến thẻ truyện
 * kèm theo lệch với lời văn. Hàm này đối chiếu câu trả lời với danh
 * sách ứng viên thật:
 * - Tìm tên truyện trong văn bản theo kiểu bỏ dấu (so khớp không dấu),
 *   thay đoạn khớp bằng tên đúng nguyên văn trong kho.
 * - Thu thập truyện được nhắc (qua mã [comic:slug] hoặc qua tên trong
 *   văn) theo đúng thứ tự xuất hiện, để thẻ kèm theo khớp lời văn.
 */

export interface ReplyCandidate {
  slug: string;
  title: string;
}

/** Bỏ dấu tiếng Việt + hạ chữ thường, giữ nguyên độ dài từng ký tự gốc. */
function normalizeChar(ch: string): string {
  if (ch === "đ" || ch === "Đ") return "d";
  const base = ch.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  return (base[0] ?? ch).toLowerCase();
}

function normalizeWithMap(text: string): { norm: string; map: number[] } {
  let norm = "";
  const map: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const n = normalizeChar(text[i]);
    norm += n;
    map.push(i);
  }
  return { norm, map };
}

function normalizePlain(text: string): string {
  return [...text].map(normalizeChar).join("");
}

export function fixChatbotReply(
  rawReply: string,
  candidates: ReplyCandidate[],
): { reply: string; mentionedSlugs: string[] } {
  const bySlug = new Map(candidates.map((c) => [c.slug, c]));
  // Vị trí xuất hiện đầu tiên của mỗi truyện (để xếp thẻ theo lời văn).
  const firstSeen = new Map<string, number>();

  for (const m of rawReply.matchAll(/\[comic:([a-z0-9-]+)\]/gi)) {
    const slug = m[1].toLowerCase();
    if (bySlug.has(slug) && !firstSeen.has(slug)) {
      firstSeen.set(slug, m.index ?? 0);
    }
  }

  // Bỏ mã khỏi văn hiển thị trước khi sửa tên, tránh mã chen giữa tên.
  let reply = rawReply.replace(/\s*\[comic:[a-z0-9-]+\]/gi, "");

  // Sửa tên sai dấu + ghi nhận truyện được nhắc qua tên.
  // Xử lý tên dài trước để tên ngắn không ăn mất đoạn của tên dài.
  const sorted = [...candidates].sort((a, b) => b.title.length - a.title.length);
  for (const cand of sorted) {
    const needle = normalizePlain(cand.title);
    if (needle.length < 3) continue;
    const { norm, map } = normalizeWithMap(reply);
    const at = norm.indexOf(needle);
    if (at === -1) continue;
    const start = map[at];
    const end = map[at + needle.length - 1] + 1;
    if (!firstSeen.has(cand.slug)) firstSeen.set(cand.slug, start);
    if (reply.slice(start, end) !== cand.title) {
      reply = reply.slice(0, start) + cand.title + reply.slice(end);
    }
  }

  reply = reply.replace(/[ \t]{2,}/g, " ").trim();
  const mentionedSlugs = [...firstSeen.entries()]
    .sort((a, b) => a[1] - b[1])
    .map(([slug]) => slug);
  return { reply, mentionedSlugs };
}
