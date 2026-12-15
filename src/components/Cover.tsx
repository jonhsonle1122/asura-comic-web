"use client";

/**
 * Bìa truyện: có coverUrl thật (vd cào từ MangaDex) thì hiện ảnh thật,
 * không có thì bìa tự vẽ gradient + chữ như cũ.
 * Dùng thẻ img thường + referrerPolicy no-referrer để tránh cấu hình
 * remotePatterns và tránh bị CDN chặn hotlink theo referrer.
 */
export default function Cover({
  title, hue, coverUrl, className = "",
}: { title: string; hue: number; coverUrl?: string; className?: string }) {
  if (coverUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={coverUrl.includes("uploads.mangadex.org") ? `/api/img?url=${encodeURIComponent(coverUrl)}` : coverUrl}
        alt={title}
        loading="lazy"
        referrerPolicy="no-referrer"
        className={`aspect-[3/4] w-full rounded-lg object-cover ${className}`}
      />
    );
  }
  const initials = title.split(" ").slice(0, 2).map((w) => w[0]).join("");
  return (
    <div
      className={`relative flex aspect-[3/4] w-full flex-col justify-between overflow-hidden rounded-lg p-3 ${className}`}
      style={{
        background: `linear-gradient(150deg, hsl(${hue} 70% 32%), hsl(${(hue + 60) % 360} 75% 16%) 70%)`,
      }}
    >
      <div
        className="absolute -right-6 -top-6 h-28 w-28 rounded-full opacity-30"
        style={{ background: `radial-gradient(circle, hsl(${hue} 90% 70%), transparent 70%)` }}
      />
      <div className="relative text-4xl font-black text-white/25">{initials}</div>
      <div className="relative">
        <div className="text-sm font-bold leading-snug text-white drop-shadow">{title}</div>
        <div className="mt-1 h-1 w-10 rounded bg-white/60" />
      </div>
    </div>
  );
}
