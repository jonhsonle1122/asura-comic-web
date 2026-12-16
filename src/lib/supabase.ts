import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Supabase là tùy chọn: khi chưa set NEXT_PUBLIC_SUPABASE_URL /
 * NEXT_PUBLIC_SUPABASE_ANON_KEY, app tự chạy bằng dữ liệu seed trong code
 * (xem src/lib/seed.ts và src/lib/store.tsx). Khi có env, store đọc
 * comics/chapters/categories/authors từ Supabase bằng anon (chỉ đọc);
 * mọi thao tác ghi đi qua API server + service role (src/lib/admin-api.ts).
 */
export const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
export const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
export const hasSupabase = Boolean(supabaseUrl && supabaseAnonKey);

let client: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient | null {
  if (!hasSupabase) return null;
  if (!client) client = createClient(supabaseUrl!, supabaseAnonKey!);
  return client;
}
