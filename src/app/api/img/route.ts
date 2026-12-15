import { NextRequest, NextResponse } from "next/server";

/** Proxy ảnh bìa MangaDex: CDN của họ chặn hotlink từ một số trình duyệt/mạng,
 * nên tải qua server của mình. Chỉ cho phép domain uploads.mangadex.org. */
export async function GET(req: NextRequest) {
  const url = req.nextUrl.searchParams.get("url") ?? "";
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return NextResponse.json({ error: "url không hợp lệ" }, { status: 400 });
  }
  if (parsed.hostname !== "uploads.mangadex.org") {
    return NextResponse.json({ error: "domain không được phép" }, { status: 403 });
  }
  const res = await fetch(parsed.toString(), {
    headers: { "User-Agent": "AsuraComicWeb/1.0" },
  });
  if (!res.ok || !res.body) {
    return NextResponse.json({ error: "không tải được ảnh" }, { status: 502 });
  }
  return new NextResponse(res.body, {
    headers: {
      "Content-Type": res.headers.get("content-type") ?? "image/jpeg",
      "Cache-Control": "public, max-age=86400, s-maxage=604800",
    },
  });
}
