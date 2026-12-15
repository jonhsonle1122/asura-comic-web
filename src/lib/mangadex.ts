/**
 * Client MangaDex API v5 (https://api.mangadex.org) — chỉ dùng phía server.
 * Quy định MangaDex: mọi request phải có User-Agent riêng, không giả trình duyệt.
 * URL ảnh từ /at-home/server hết hạn sau ~15 phút nên KHÔNG lưu vào DB;
 * chỉ lưu chapterId MangaDex rồi lấy ảnh tươi lúc đọc.
 */

const API = "https://api.mangadex.org";
const UA = "AsuraComicWeb/1.0 (personal comic reader; https://asura-comic-web.vercel.app)";

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function mdFetch<T>(path: string): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    headers: { "User-Agent": UA, Accept: "application/json" },
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`MangaDex trả lỗi ${res.status} khi gọi ${path.split("?")[0]}`);
  }
  return (await res.json()) as T;
}

/* ---------- Kiểu dữ liệu MangaDex (rút gọn phần dùng) ---------- */

export interface MdRelationship {
  id: string;
  type: string;
  attributes?: Record<string, unknown>;
}

export interface MdManga {
  id: string;
  attributes: {
    title: Record<string, string>;
    altTitles?: Record<string, string>[];
    description?: Record<string, string>;
    status?: string; // ongoing | completed | hiatus | cancelled
    year?: number | null;
    tags?: { id: string; attributes: { name: Record<string, string>; group: string } }[];
  };
  relationships: MdRelationship[];
}

export interface MdChapter {
  id: string;
  attributes: {
    chapter: string | null;
    title: string | null;
    translatedLanguage: string;
    pages: number;
    externalUrl: string | null;
    publishAt: string;
  };
}

interface MdList<T> {
  data: T[];
  total: number;
  limit: number;
  offset: number;
}

/* ---------- Helpers ---------- */

export function pickTitle(m: MdManga): string {
  const t = m.attributes.title;
  if (t.vi) return t.vi;
  if (t.en) return t.en;
  const altVi = m.attributes.altTitles?.find((a) => a.vi)?.vi;
  if (altVi) return altVi;
  return Object.values(t)[0] ?? "Không tên";
}

export function pickDescription(m: MdManga): string {
  const d = m.attributes.description ?? {};
  const raw = d.vi || d.en || Object.values(d)[0] || "";
  // Bỏ markdown cơ bản của MangaDex
  return raw.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/[*_#>`]/g, "").trim();
}

export function coverUrlOf(m: MdManga): string | null {
  const cover = m.relationships.find((r) => r.type === "cover_art");
  const fileName = cover?.attributes?.fileName as string | undefined;
  if (!fileName) return null;
  return `https://uploads.mangadex.org/covers/${m.id}/${fileName}.512.jpg`;
}

export function authorOf(m: MdManga): { id: string; name: string } | null {
  const a = m.relationships.find((r) => r.type === "author" && r.attributes?.name);
  if (!a) return null;
  return { id: a.id, name: String(a.attributes!.name) };
}

/** Slug tiếng Việt không dấu, an toàn cho URL. */
export function slugify(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

/* ---------- API calls ---------- */

export async function searchManga(keyword: string): Promise<MdManga[]> {
  const q = new URLSearchParams({ title: keyword, limit: "12" });
  q.append("availableTranslatedLanguage[]", "vi");
  q.append("includes[]", "cover_art");
  q.append("includes[]", "author");
  q.append("order[relevance]", "desc");
  const j = await mdFetch<MdList<MdManga>>(`/manga?${q}`);
  return j.data ?? [];
}

export async function getManga(id: string): Promise<MdManga> {
  const q = new URLSearchParams();
  q.append("includes[]", "cover_art");
  q.append("includes[]", "author");
  const j = await mdFetch<{ data: MdManga }>(`/manga/${id}?${q}`);
  return j.data;
}

/**
 * Lấy toàn bộ chapter tiếng Việt (phân trang 100/lần), sắp xếp tăng dần.
 * Trả cả tổng số để báo cáo; caller tự cắt theo maxChapters.
 */
export async function getViChapters(mangaId: string): Promise<MdChapter[]> {
  const all: MdChapter[] = [];
  let offset = 0;
  for (;;) {
    const q = new URLSearchParams({ limit: "100", offset: String(offset) });
    q.append("translatedLanguage[]", "vi");
    q.append("order[chapter]", "asc");
    q.append("contentRating[]", "safe");
    q.append("contentRating[]", "suggestive");
    q.append("contentRating[]", "erotica");
    const j = await mdFetch<MdList<MdChapter>>(`/manga/${mangaId}/feed?${q}`);
    all.push(...(j.data ?? []));
    offset += j.data?.length ?? 0;
    if (!j.data?.length || offset >= (j.total ?? 0) || offset >= 500) break;
    await sleep(250);
  }
  return all;
}

export interface AtHomeResult {
  baseUrl: string;
  hash: string;
  pages: string[]; // URL ảnh đầy đủ, hết hạn ~15 phút
}

export async function getChapterPages(chapterId: string): Promise<AtHomeResult> {
  const j = await mdFetch<{
    baseUrl: string;
    chapter: { hash: string; data: string[] };
  }>(`/at-home/server/${chapterId}`);
  const pages = (j.chapter.data ?? []).map(
    (f) => `${j.baseUrl}/data/${j.chapter.hash}/${f}`,
  );
  return { baseUrl: j.baseUrl, hash: j.chapter.hash, pages };
}
