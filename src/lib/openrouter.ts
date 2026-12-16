import { getServiceClient } from "./supabase-admin";

/**
 * OpenRouter phía server (KHÔNG bao giờ lộ khóa ra client).
 * Một khóa gọi được nhiều model (GPT, Claude, Gemini, DeepSeek, Llama...);
 * dùng cho tính năng AI chữ sau này (tóm tắt, gắn thẻ, chatbot...).
 * Phần embedding tìm kiếm vẫn dùng Gemini (miễn phí hào phóng hơn).
 *
 * Nguồn khóa, theo thứ tự ưu tiên (cùng mẫu Gemini):
 * 1. Database: settings.openrouter_api_key — admin dán tại
 *    Admin → Cài đặt AI, đổi khóa có hiệu lực ngay không cần deploy lại.
 *    Policy settings_public_read chỉ cho anon đọc 2 key công khai
 *    (revenue_split, premium_chapter_price_vnd) nên khóa này anon
 *    không đọc được; chỉ API server (service role) đọc/ghi.
 * 2. Biến môi trường OPENROUTER_API_KEY trên Vercel (dự phòng).
 *
 * Model đang chọn lưu ở settings.openrouter_model; chưa chọn thì
 * mặc định động: model :free đầu tiên ưu tiên google/gemma...:free
 * trong danh sách tải thật từ OpenRouter.
 */
export const OPENROUTER_KEY_SETTING = "openrouter_api_key";
export const OPENROUTER_MODEL_SETTING = "openrouter_model";
const API_BASE = "https://openrouter.ai/api/v1";

export const MISSING_OPENROUTER_KEY_MSG =
  "Chưa có khóa OpenRouter: vào Admin → Cài đặt AI, dán khóa lấy tại " +
  "openrouter.ai/keys rồi bấm Lưu khóa. Gói free dùng được các model " +
  ":free, giới hạn 50 lượt/ngày.";

export type OpenRouterKeySource = "database" | "env" | "none";

export interface ResolvedOpenRouterKey {
  key: string | null;
  source: OpenRouterKeySource;
}

export interface OpenRouterModel {
  id: string;
  name: string;
  contextLength: number | null;
  /** USD cho mỗi 1M token; null nếu OpenRouter không công bố. */
  promptPricePer1M: number | null;
  completionPricePer1M: number | null;
  free: boolean;
}

// Cache ngắn cho khóa/model để đổi trong admin có hiệu lực nhanh.
const CONFIG_CACHE_MS = 60_000;
let keyCache: { at: number; value: ResolvedOpenRouterKey } | null = null;
let modelCache: { at: number; value: string | null } | null = null;
// Danh sách model công khai, cache 1 giờ.
const MODELS_CACHE_MS = 60 * 60_000;
let modelsCache: { at: number; value: OpenRouterModel[] } | null = null;

export function invalidateOpenRouterCache(): void {
  keyCache = null;
  modelCache = null;
}

function extractString(value: unknown): string | null {
  if (typeof value === "string" && value.trim()) return value.trim();
  if (value && typeof value === "object") {
    const v = (value as { apiKey?: unknown; model?: unknown }).apiKey ??
      (value as { model?: unknown }).model;
    if (typeof v === "string" && v.trim()) return v.trim();
  }
  return null;
}

async function readSetting(key: string): Promise<string | null> {
  const sb = getServiceClient();
  if (!sb) return null;
  const { data } = await sb
    .from("settings")
    .select("value")
    .eq("key", key)
    .maybeSingle();
  return extractString(data?.value);
}

/** Khóa đang hiệu lực: settings.openrouter_api_key → env OPENROUTER_API_KEY. */
export async function resolveOpenRouterKey(
  forceFresh = false,
): Promise<ResolvedOpenRouterKey> {
  if (!forceFresh && keyCache && Date.now() - keyCache.at < CONFIG_CACHE_MS) {
    return keyCache.value;
  }
  let value: ResolvedOpenRouterKey = { key: null, source: "none" };
  const dbKey = await readSetting(OPENROUTER_KEY_SETTING);
  if (dbKey) value = { key: dbKey, source: "database" };
  if (!value.key && process.env.OPENROUTER_API_KEY) {
    value = { key: process.env.OPENROUTER_API_KEY, source: "env" };
  }
  keyCache = { at: Date.now(), value };
  return value;
}

/** Model admin đã chọn (settings.openrouter_model), null nếu chưa chọn. */
export async function getSelectedOpenRouterModel(
  forceFresh = false,
): Promise<string | null> {
  if (!forceFresh && modelCache && Date.now() - modelCache.at < CONFIG_CACHE_MS) {
    return modelCache.value;
  }
  const value = await readSetting(OPENROUTER_MODEL_SETTING);
  modelCache = { at: Date.now(), value };
  return value;
}

/** Mặc định động từ danh sách thật: ưu tiên google/gemma...:free. */
export function pickDefaultFreeModel(models: OpenRouterModel[]): string | null {
  const free = models.filter((m) => m.free);
  const gemma = free.find((m) => m.id.startsWith("google/gemma"));
  return (gemma ?? free[0])?.id ?? null;
}

/**
 * Model sẽ dùng: model admin đã chọn, chưa chọn thì mặc định :free
 * (cần tải danh sách model; lỗi mạng thì trả null kèm isDefault).
 */
export async function resolveOpenRouterModel(): Promise<{
  model: string | null;
  isDefault: boolean;
}> {
  const selected = await getSelectedOpenRouterModel();
  if (selected) return { model: selected, isDefault: false };
  try {
    const models = await fetchOpenRouterModels();
    return { model: pickDefaultFreeModel(models), isDefault: true };
  } catch {
    return { model: null, isDefault: true };
  }
}

/** Trạng thái an toàn để trả ra client: không bao giờ gồm khóa đầy đủ. */
export async function openRouterStatus(): Promise<{
  configured: boolean;
  source: OpenRouterKeySource;
  masked: string | null;
  model: string | null;
  modelIsDefault: boolean;
}> {
  const { key, source } = await resolveOpenRouterKey(true);
  const { model, isDefault } = await resolveOpenRouterModel();
  return {
    configured: Boolean(key),
    source,
    masked: key ? `••••${key.slice(-4)}` : null,
    model,
    modelIsDefault: isDefault,
  };
}

function pricePer1M(raw: unknown): number | null {
  const n = typeof raw === "string" ? Number(raw) : typeof raw === "number" ? raw : NaN;
  return Number.isFinite(n) ? n * 1_000_000 : null;
}

/**
 * Danh sách model thật từ OpenRouter (công khai, không cần khóa),
 * cache phía server ~1 giờ. Ném Error rõ khi lỗi mạng.
 */
export async function fetchOpenRouterModels(
  forceFresh = false,
): Promise<OpenRouterModel[]> {
  if (!forceFresh && modelsCache && Date.now() - modelsCache.at < MODELS_CACHE_MS) {
    return modelsCache.value;
  }
  let res: Response;
  try {
    res = await fetch(`${API_BASE}/models`, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new Error("Không tải được danh sách model từ OpenRouter (lỗi mạng), thử lại sau.");
  }
  const j = (await res.json().catch(() => ({}))) as {
    data?: {
      id?: string;
      name?: string;
      context_length?: number;
      pricing?: { prompt?: string; completion?: string };
    }[];
    error?: { message?: string };
  };
  if (!res.ok || !Array.isArray(j.data)) {
    throw new Error(
      `OpenRouter trả lỗi ${res.status} khi tải danh sách model: ${j.error?.message ?? "không rõ nguyên nhân"}`,
    );
  }
  const models = j.data
    .filter((m) => typeof m.id === "string" && m.id)
    .map((m) => {
      const prompt = pricePer1M(m.pricing?.prompt);
      const completion = pricePer1M(m.pricing?.completion);
      return {
        id: m.id as string,
        name: typeof m.name === "string" && m.name ? m.name : (m.id as string),
        contextLength: typeof m.context_length === "number" ? m.context_length : null,
        promptPricePer1M: prompt,
        completionPricePer1M: completion,
        free: (m.id as string).endsWith(":free") || (prompt === 0 && completion === 0),
      };
    })
    .sort((a, b) =>
      a.free === b.free ? a.name.localeCompare(b.name) : a.free ? -1 : 1,
    );
  modelsCache = { at: Date.now(), value: models };
  return models;
}

/** Test một khóa bằng GET /auth/key; trả thời gian phản hồi ms. */
export async function testOpenRouterKey(key: string): Promise<number> {
  const start = Date.now();
  let res: Response;
  try {
    res = await fetch(`${API_BASE}/auth/key`, {
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new Error("Không gọi được OpenRouter (lỗi mạng), thử lại sau.");
  }
  const j = (await res.json().catch(() => ({}))) as {
    error?: { message?: string };
  };
  if (!res.ok) {
    throw new Error(
      `OpenRouter lỗi ${res.status}: ${j.error?.message ?? "khóa không hợp lệ"}`,
    );
  }
  return Date.now() - start;
}

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

/**
 * Gọi chat completion bằng khóa + model đang hiệu lực
 * (hoặc model chỉ định trong opts). Tính năng sau dùng lại hàm này.
 */
export async function chatCompletion(
  messages: ChatMessage[],
  opts: { model?: string; maxTokens?: number; temperature?: number } = {},
): Promise<{ text: string; model: string; ms: number }> {
  const { key } = await resolveOpenRouterKey();
  if (!key) throw new Error(MISSING_OPENROUTER_KEY_MSG);
  const model = opts.model ?? (await resolveOpenRouterModel()).model;
  if (!model) {
    throw new Error(
      "Chưa chọn được model OpenRouter (không tải được danh sách model): vào Admin → Cài đặt AI chọn model thủ công.",
    );
  }
  const start = Date.now();
  let res: Response;
  try {
    res = await fetch(`${API_BASE}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        "HTTP-Referer": "https://asura-comic-web.vercel.app",
        "X-Title": "Asura Comic Web",
      },
      body: JSON.stringify({
        model,
        messages,
        ...(opts.maxTokens ? { max_tokens: opts.maxTokens } : {}),
        ...(opts.temperature !== undefined ? { temperature: opts.temperature } : {}),
      }),
      signal: AbortSignal.timeout(60_000),
    });
  } catch {
    throw new Error("Không gọi được OpenRouter (lỗi mạng), thử lại sau.");
  }
  const j = (await res.json().catch(() => ({}))) as {
    choices?: { message?: { content?: string } }[];
    error?: { message?: string };
  };
  if (res.status === 429) {
    throw new Error(
      "OpenRouter báo hết lượt (429): gói free giới hạn 50 lượt/ngày với model :free " +
        "(nạp từ 10 đô credit lên 1.000 lượt/ngày), hoặc model đang quá tải — thử lại sau.",
    );
  }
  if (!res.ok) {
    throw new Error(
      `OpenRouter lỗi ${res.status}: ${j.error?.message ?? "không rõ nguyên nhân"}`,
    );
  }
  const text = j.choices?.[0]?.message?.content?.trim() ?? "";
  if (!text) throw new Error("OpenRouter không trả nội dung, thử lại sau.");
  return { text, model, ms: Date.now() - start };
}
