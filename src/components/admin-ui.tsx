"use client";

import type { ReactNode } from "react";

export const inputCls =
  "rounded-lg border border-purple-500/40 bg-black/30 px-3 py-2 text-sm";
export const btnCls =
  "rounded-lg bg-purple-600 px-4 py-2 text-sm font-semibold hover:bg-purple-500";
export const btnGhost =
  "rounded-lg bg-purple-600/25 px-3 py-1.5 text-sm hover:bg-purple-600/50";
export const btnDanger =
  "rounded-lg bg-red-600/25 px-3 py-1.5 text-sm hover:bg-red-600/60";

export function AdminTitle({ children, sub }: { children: ReactNode; sub?: string }) {
  return (
    <div className="mb-4">
      <h1 className="text-2xl font-black">{children}</h1>
      {sub && <p className="text-sm text-purple-200/60">{sub}</p>}
    </div>
  );
}

export function Panel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`rounded-2xl border border-purple-500/25 bg-[#17122b] p-4 ${className}`}>
      {children}
    </div>
  );
}
