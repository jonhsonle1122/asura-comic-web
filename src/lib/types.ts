export type ComicStatus = "ongoing" | "completed" | "pending" | "rejected" | "hidden";

export interface Author {
  id: string;
  name: string;
  bio?: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
}

export interface Chapter {
  id: string;
  comicId: string;
  number: number;
  title: string;
  isPremium: boolean;
  views: number;
  createdAt: string; // ISO date
  pageCount: number;
  sourceUrl?: string; // 'mangadex:{chapterId}' nếu chương cào từ MangaDex
}

export interface Comic {
  id: string;
  slug: string;
  title: string;
  authorId: string;
  categoryIds: string[];
  synopsis: string;
  status: ComicStatus;
  rating: number; // 0-10
  ratingCount: number;
  views: number;
  hue: number; // màu bìa tự vẽ (gradient)
  coverUrl?: string; // bìa thật (vd MangaDex) — có thì ưu tiên hiển thị
  updatedAt: string;
  submittedBy?: string;
}

export interface AppUser {
  id: string;
  name: string;
  email: string;
  role: "reader" | "author" | "admin";
  locked: boolean;
  balance: number; // xu
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  createdAt: string;
}

export interface Transaction {
  id: string;
  userName: string;
  comicTitle: string;
  amount: number; // VND
  amountXu?: number; // xu nạp/trừ (flow Premium)
  transferCode?: string; // nội dung chuyển khoản NAPXU-… (payments.gateway_ref)
  type: "unlock" | "topup" | "withdraw";
  status: "done" | "pending" | "rejected";
  createdAt: string;
}

export interface CommentItem {
  id: string;
  chapterKey: string; // `${comicSlug}:${chapterNumber}`
  userName: string;
  body: string;
  likes: number;
  createdAt: string;
  replies: { id: string; userName: string; body: string }[];
}

export interface MailLog {
  id: string;
  subject: string;
  audience: string;
  sentCount: number;
  createdAt: string;
}
