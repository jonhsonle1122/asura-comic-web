"use client";

import {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState,
  type ReactNode,
} from "react";
import type { Session } from "@supabase/supabase-js";
import { getSupabase, hasSupabase } from "./supabase";
import type { ReaderProfile } from "./premium";

/**
 * Phiên đăng nhập độc giả (Supabase Auth phía client, anon key).
 * Hồ sơ + số dư xu + chương đã mở lấy từ /api/me (server xác thực token),
 * client không tự ghi role/balance. Chưa cấu hình Supabase (chạy seed
 * local) thì auth tắt: user luôn null, giao diện dẫn đăng nhập vẫn hiện
 * nhưng báo chưa nối Supabase.
 */
interface AuthApi {
  ready: boolean; // đã kiểm tra phiên xong
  session: Session | null;
  profile: ReaderProfile | null;
  unlockedChapterIds: string[];
  accessToken: string | null;
  refreshMe: () => Promise<void>;
  signOut: () => Promise<void>;
}

const Ctx = createContext<AuthApi | null>(null);

export function useAuth(): AuthApi {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useAuth phải dùng trong AuthProvider");
  return ctx;
}

/** fetch kèm Bearer access token, lỗi throw thông điệp thật từ server. */
export async function authApi<T = Record<string, unknown>>(
  path: string,
  token: string | null,
  init?: RequestInit,
): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init?.headers ?? {}),
    },
  });
  const j = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const err = new Error(
      typeof j.error === "string" ? j.error : `Lỗi ${res.status}`,
    ) as Error & { status?: number; data?: Record<string, unknown> };
    err.status = res.status;
    err.data = j;
    throw err;
  }
  return j as T;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<ReaderProfile | null>(null);
  const [unlockedChapterIds, setUnlockedChapterIds] = useState<string[]>([]);
  const tokenRef = useRef<string | null>(null);
  tokenRef.current = session?.access_token ?? null;

  const refreshMe = useCallback(async () => {
    const token = tokenRef.current;
    if (!token) {
      setProfile(null);
      setUnlockedChapterIds([]);
      return;
    }
    try {
      const j = await authApi<{
        profile: ReaderProfile;
        unlockedChapterIds: string[];
      }>("/api/me", token);
      setProfile(j.profile);
      setUnlockedChapterIds(j.unlockedChapterIds ?? []);
    } catch {
      // Token hết hạn/lỗi mạng: giữ phiên Supabase, hồ sơ nạp lại lần sau.
    }
  }, []);

  useEffect(() => {
    if (!hasSupabase) { setReady(true); return; }
    const sb = getSupabase();
    if (!sb) { setReady(true); return; }
    let cancelled = false;
    (async () => {
      const { data } = await sb.auth.getSession();
      if (cancelled) return;
      setSession(data.session);
      tokenRef.current = data.session?.access_token ?? null;
      if (data.session) {
        // Lần đầu đăng nhập: server tạo dòng profiles nếu chưa có.
        await authApi("/api/me/bootstrap", data.session.access_token, {
          method: "POST",
        }).catch(() => {});
        await refreshMe();
      }
      if (!cancelled) setReady(true);
    })();
    const { data: sub } = sb.auth.onAuthStateChange(async (_event, next) => {
      setSession(next);
      tokenRef.current = next?.access_token ?? null;
      if (next) {
        await authApi("/api/me/bootstrap", next.access_token, {
          method: "POST",
        }).catch(() => {});
        await refreshMe();
      } else {
        setProfile(null);
        setUnlockedChapterIds([]);
      }
      setReady(true);
    });
    return () => { cancelled = true; sub.subscription.unsubscribe(); };
  }, [refreshMe]);

  const signOut = useCallback(async () => {
    const sb = getSupabase();
    await sb?.auth.signOut().catch(() => {});
    setSession(null);
    setProfile(null);
    setUnlockedChapterIds([]);
  }, []);

  const api = useMemo<AuthApi>(
    () => ({
      ready,
      session,
      profile,
      unlockedChapterIds,
      accessToken: session?.access_token ?? null,
      refreshMe,
      signOut,
    }),
    [ready, session, profile, unlockedChapterIds, refreshMe, signOut],
  );

  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}
