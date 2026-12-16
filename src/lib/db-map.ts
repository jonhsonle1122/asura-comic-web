import type {
  Announcement, AppUser, Author, Category, Chapter, Comic, CommentItem,
  MailLog, Transaction,
} from "./types";

/** Map dòng Supabase (snake_case) → shape client (types.ts). Dùng ở API server. */
type Row = Record<string, unknown>;
const s = (v: unknown, d = "") => (v == null ? d : String(v));
const n = (v: unknown, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const date10 = (v: unknown) => s(v).slice(0, 10);

export const mapComic = (r: Row): Comic => ({
  id: s(r.id), slug: s(r.slug), title: s(r.title),
  authorId: s(r.author_id),
  categoryIds: Array.isArray(r.category_ids) ? r.category_ids.map(String) : [],
  synopsis: s(r.synopsis),
  status: (s(r.status, "ongoing") as Comic["status"]),
  rating: n(r.rating), ratingCount: n(r.rating_count), views: n(r.views),
  hue: n(r.hue, 262),
  coverUrl: r.cover_url ? s(r.cover_url) : undefined,
  updatedAt: date10(r.updated_at),
  submittedBy: r.submitted_by ? s(r.submitted_by) : undefined,
});

export const mapChapter = (r: Row): Chapter => ({
  id: s(r.id), comicId: s(r.comic_id), number: n(r.number),
  title: s(r.title, `Chương ${n(r.number)}`),
  isPremium: Boolean(r.is_premium), views: n(r.views),
  createdAt: date10(r.created_at), pageCount: n(r.page_count, 7),
  sourceUrl: r.source_url ? s(r.source_url) : undefined,
});

export const mapAuthor = (r: Row): Author => ({
  id: s(r.id), name: s(r.name), bio: r.bio ? s(r.bio) : undefined,
});

export const mapCategory = (r: Row): Category => ({
  id: s(r.id), name: s(r.name), slug: s(r.slug),
});

export const mapAnnouncement = (r: Row): Announcement => ({
  id: s(r.id), title: s(r.title), body: s(r.body), createdAt: date10(r.created_at),
});

export const mapUser = (r: Row): AppUser => ({
  id: s(r.id), name: s(r.display_name, "Người dùng"), email: s(r.email),
  role: (s(r.role, "reader") as AppUser["role"]),
  locked: Boolean(r.locked), balance: n(r.balance_xu),
});

export const mapTransaction = (r: Row): Transaction => ({
  id: s(r.id), userName: s(r.user_name, "—"), comicTitle: s(r.comic_title, "—"),
  amount: n(r.amount_vnd),
  amountXu: n(r.amount_xu),
  transferCode: r.gateway_ref ? s(r.gateway_ref) : undefined,
  type: (s(r.type, "unlock") as Transaction["type"]),
  status: (s(r.status, "pending") as Transaction["status"]),
  createdAt: date10(r.created_at),
});

export const mapMailLog = (r: Row): MailLog => ({
  id: s(r.id), subject: s(r.subject), audience: s(r.audience, "all"),
  sentCount: n(r.sent_count), createdAt: date10(r.created_at),
});

export const mapComment = (r: Row): CommentItem => ({
  id: s(r.id), chapterKey: s(r.chapter_key), userName: s(r.user_name, "Bạn"),
  body: s(r.body), likes: n(r.likes), createdAt: date10(r.created_at),
  replies: [],
});
