"use client";

import { WifiOff } from "lucide-react";
import { useEffect, useState } from "react";

export function OfflineNotice() {
  const [isOnline, setIsOnline] = useState(true);

  useEffect(() => {
    const updateStatus = () => setIsOnline(navigator.onLine);

    updateStatus();
    window.addEventListener("online", updateStatus);
    window.addEventListener("offline", updateStatus);

    return () => {
      window.removeEventListener("online", updateStatus);
      window.removeEventListener("offline", updateStatus);
    };
  }, []);

  if (isOnline) {
    return null;
  }

  return (
    <div className="fixed inset-x-4 top-20 z-50 mx-auto flex max-w-md items-center gap-2 rounded-[8px] bg-slate-900 px-4 py-3 text-sm font-bold text-white shadow-xl">
      <WifiOff className="h-4 w-4" aria-hidden />
      ネットワークが切断されています。接続を確認してください。
    </div>
  );
}
