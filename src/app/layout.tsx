import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { StoreProvider } from "@/lib/store";
import { AuthProvider } from "@/lib/auth";
import Header from "@/components/Header";
import ChatbotWidget from "@/components/ChatbotWidget";

export const metadata: Metadata = {
  title: "Asura Comic Web — Đọc truyện tranh",
  description: "Web truyện tranh Next.js + Supabase: đọc truyện, bình luận, bookmark, khu quản trị.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="vi">
      <body>
        <StoreProvider>
        <AuthProvider>
          <Header />
          <main className="mx-auto min-h-[70vh] max-w-7xl px-4 py-6">{children}</main>
          <footer className="border-t border-purple-500/20 py-6 text-center text-sm text-purple-200/50">
            Asura Comic Web — web đọc truyện tranh, cập nhật chương mới mỗi ngày. Dựng bằng Next.js + Supabase.
          </footer>
          <ChatbotWidget />
        </AuthProvider>
        </StoreProvider>
      </body>
    </html>
  );
}
