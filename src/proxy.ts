import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export function proxy(request: NextRequest) {
  // MAINTENANCE_MODE=true のときだけメンテナンス画面に切り替える
  if (process.env.MAINTENANCE_MODE !== "true") {
    return NextResponse.next();
  }

  const { pathname } = request.nextUrl;

  // メンテナンス画面そのものは素通し（無限ループ防止）
  if (pathname === "/maintenance") {
    return NextResponse.next();
  }

  // APIは503 JSONで返す（チャットやTTSを止める）
  if (pathname.startsWith("/api/")) {
    return NextResponse.json(
      { error: "Service is under maintenance." },
      { status: 503, headers: { "Retry-After": "3600" } },
    );
  }

  // それ以外のページはメンテナンス画面を表示（URLは保ったまま503で返す）
  return NextResponse.rewrite(new URL("/maintenance", request.url), {
    status: 503,
    headers: { "Retry-After": "3600" },
  });
}

export const config = {
  // 静的アセットとメタデータファイルは除外
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|apple-icon.png|apple-touch-icon.png|avatar/).*)",
  ],
};
