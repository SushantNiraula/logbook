"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import AuthGate from "./AuthGate";
import { subscribeSaving } from "@/lib/saving";

const NAV = [
  { href: "/today", label: "Today", match: ["/today", "/day"] },
  { href: "/week", label: "Week", match: ["/week"] },
  { href: "/calendar", label: "Calendar", match: ["/calendar"] },
  { href: "/ideas", label: "Ideas", match: ["/ideas"] },
  { href: "/sketches", label: "Sketches", match: ["/sketches"] },
  { href: "/history", label: "History", match: ["/history"] },
  { href: "/search", label: "Search", match: ["/search"] },
];

function SaveStatus() {
  const [s, setS] = useState({ pending: 0, error: "" });
  useEffect(() => subscribeSaving(setS), []);
  if (s.error) return <span className="text-xs text-red-600" title={s.error}>Not saved: {s.error.slice(0, 40)}</span>;
  if (s.pending) return <span className="text-xs text-muted">Saving…</span>;
  return (
    <span className="text-xs text-muted" title="Everything saves automatically as you type and draw">
      ✓ Saved
    </span>
  );
}

export default function Shell({ children }: { children: ReactNode }) {
  const path = usePathname();
  return (
    <AuthGate>
      <header className="sticky top-0 z-20 bg-bg/90 backdrop-blur border-b border-line">
        <div className="mx-auto max-w-5xl flex items-center gap-1 px-3 h-12">
          <Link href="/today" className="font-bold text-accent mr-2 tracking-tight">Logbook</Link>
          <nav className="flex items-center gap-0.5 overflow-x-auto">
            {NAV.map((n) => {
              const on = n.match.some((m) => path === m || path.startsWith(m + "/"));
              return (
                <Link key={n.href} href={n.href} className={`navlink ${on ? "navlink-on" : ""}`}>
                  {n.label}
                </Link>
              );
            })}
          </nav>
          <div className="ml-auto flex items-center gap-3">
            <SaveStatus />
            <Link href="/settings" className={`navlink ${path === "/settings" ? "navlink-on" : ""}`} title="Settings">⚙</Link>
          </div>
        </div>
      </header>
      <main className={`mx-auto w-full px-3 sm:px-4 py-4 pb-24 ${path.startsWith("/sketches/") ? "max-w-[1400px]" : "max-w-5xl"}`}>
        {children}
      </main>
    </AuthGate>
  );
}
