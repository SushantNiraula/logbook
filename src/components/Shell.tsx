"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import AuthGate from "./AuthGate";
import { subscribeSaving } from "@/lib/saving";

// `key` is the one-letter keyboard shortcut. `primary` items go in the phone bottom bar.
const NAV = [
  { href: "/today", label: "Today", icon: "◉", key: "t", primary: true, match: ["/today", "/day"] },
  { href: "/week", label: "Week", icon: "▦", key: "w", primary: true, match: ["/week"] },
  { href: "/calendar", label: "Calendar", icon: "▤", key: "c", primary: true, match: ["/calendar"] },
  { href: "/ideas", label: "Ideas", icon: "✦", key: "i", primary: true, match: ["/ideas"] },
  { href: "/sketches", label: "Sketches", icon: "✎", key: "s", primary: false, match: ["/sketches"] },
  { href: "/history", label: "History", icon: "◷", key: "h", primary: false, match: ["/history"] },
  { href: "/search", label: "Search", icon: "⌕", key: "/", primary: true, match: ["/search"] },
];

const isOn = (path: string, match: string[]) => match.some((m) => path === m || path.startsWith(m + "/"));

function SaveStatus() {
  const [s, setS] = useState({ pending: 0, error: "" });
  useEffect(() => subscribeSaving(setS), []);
  return (
    <span role="status" aria-live="polite" className="text-xs">
      {s.error ? (
        <span className="text-red-600" title={s.error}>Not saved: {s.error.slice(0, 40)}</span>
      ) : s.pending ? (
        <span className="text-muted">Saving…</span>
      ) : (
        <span className="text-muted" title="Everything saves automatically as you type and draw">✓ Saved</span>
      )}
    </span>
  );
}

function isTyping(t: EventTarget | null): boolean {
  const el = t as HTMLElement | null;
  if (!el) return false;
  return el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName);
}

/** Keyboard shortcuts, off while typing in a field. */
function useShortcuts(onHelp: () => void) {
  const router = useRouter();
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target)) return;
      if (e.key === "?") {
        e.preventDefault();
        onHelp();
        return;
      }
      if (e.key === "[" || e.key === "]") {
        const el = document.querySelector<HTMLElement>(`[data-nav="${e.key === "[" ? "prev" : "next"}"]`);
        if (el) {
          e.preventDefault();
          el.click();
        }
        return;
      }
      const n = NAV.find((x) => x.key === e.key.toLowerCase());
      if (n) {
        e.preventDefault();
        router.push(n.href);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router, onHelp]);
}

function HelpDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      aria-labelledby="kb-title"
      className="card p-5 w-[min(92vw,26rem)] m-auto backdrop:bg-black/40 text-fg"
    >
      <h2 id="kb-title" className="h2 mb-3">Keyboard shortcuts</h2>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
        {NAV.map((n) => (
          <div key={n.key} className="contents">
            <dt><kbd className="kbd">{n.key}</kbd></dt>
            <dd>{n.label}</dd>
          </div>
        ))}
        <dt><kbd className="kbd">[</kbd> <kbd className="kbd">]</kbd></dt>
        <dd>Previous / next day, week or month</dd>
        <dt><kbd className="kbd">?</kbd></dt>
        <dd>This help</dd>
        <dt><kbd className="kbd">Tab</kbd></dt>
        <dd>Move between fields — everything saves on its own</dd>
      </dl>
      <form method="dialog" className="mt-4 text-right">
        <button className="btn">Close</button>
      </form>
    </dialog>
  );
}

export default function Shell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const [help, setHelp] = useState(false);
  useShortcuts(() => setHelp(true));

  return (
    <AuthGate>
      <a href="#main" className="skip-link">Skip to content</a>
      <header className="sticky top-0 z-20 bg-bg/90 backdrop-blur border-b border-line">
        <div className="mx-auto max-w-5xl flex items-center gap-1 px-3 h-12">
          <Link href="/today" className="font-bold text-accent mr-2 tracking-tight">Logbook</Link>
          <nav aria-label="Main" className="flex items-center gap-0.5 overflow-x-auto">
            {NAV.map((n) => {
              const on = isOn(path, n.match);
              return (
                <Link
                  key={n.href}
                  href={n.href}
                  aria-current={on ? "page" : undefined}
                  aria-keyshortcuts={n.key}
                  className={`navlink ${on ? "navlink-on" : ""} ${n.primary ? "hidden sm:inline-flex" : "inline-flex"}`}
                >
                  {n.label}
                </Link>
              );
            })}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <SaveStatus />
            <button
              type="button"
              className="navlink hidden sm:inline-flex"
              onClick={() => setHelp(true)}
              aria-label="Keyboard shortcuts"
              aria-keyshortcuts="?"
              title="Keyboard shortcuts (?)"
            >
              ?
            </button>
            <Link
              href="/settings"
              aria-label="Settings"
              aria-current={path === "/settings" ? "page" : undefined}
              className={`navlink inline-flex ${path === "/settings" ? "navlink-on" : ""}`}
              title="Settings"
            >
              ⚙
            </Link>
          </div>
        </div>
      </header>
      <main
        id="main"
        tabIndex={-1}
        className={`mx-auto w-full px-3 sm:px-4 py-4 pb-28 sm:pb-24 outline-none ${path.startsWith("/sketches/") ? "max-w-[1400px]" : "max-w-5xl"}`}
      >
        {children}
      </main>

      {/* Phone: the five daily pages within thumb reach. */}
      <nav aria-label="Quick" className="tabbar sm:hidden">
        {NAV.filter((n) => n.primary).map((n) => {
          const on = isOn(path, n.match);
          return (
            <Link key={n.href} href={n.href} aria-current={on ? "page" : undefined} className={`tab ${on ? "tab-on" : ""}`}>
              <span aria-hidden="true" className="text-lg leading-none">{n.icon}</span>
              <span>{n.label}</span>
            </Link>
          );
        })}
      </nav>

      <HelpDialog open={help} onClose={() => setHelp(false)} />
    </AuthGate>
  );
}
