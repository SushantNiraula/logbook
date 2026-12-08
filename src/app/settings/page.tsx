"use client";

import { useEffect, useState } from "react";
import { sb } from "@/lib/supabase";
import { exportAll } from "@/lib/data";
import { Section } from "@/components/ui";

type Factor = { id: string; friendly_name?: string; status: string; created_at: string };

export default function SettingsPage() {
  const [email, setEmail] = useState("");
  const [factors, setFactors] = useState<Factor[]>([]);
  const [msg, setMsg] = useState("");
  const [n, setN] = useState(0);

  useEffect(() => {
    let live = true;
    (async () => {
      const { data: u } = await sb().auth.getUser();
      const { data: f } = await sb().auth.mfa.listFactors();
      if (!live) return;
      setEmail(u.user?.email ?? "");
      setFactors(((f?.totp ?? []) as Factor[]).filter((x) => x.status === "verified"));
    })();
    return () => {
      live = false;
    };
  }, [n]);

  async function backup() {
    setMsg("Preparing backup…");
    try {
      const blob = await exportAll();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `logbook-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(a.href);
      setMsg("Backup downloaded. Keep it somewhere other than this device.");
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    }
  }

  async function addAuthenticator() {
    // Start a second enrolment: sign the second device up as a spare authenticator.
    setMsg("");
    const { data, error } = await sb().auth.mfa.enroll({ factorType: "totp", friendlyName: `Spare ${Date.now()}` });
    if (error) return setMsg(error.message);
    const code = prompt(
      `Scan this key in the second authenticator app, then type its 6-digit code:\n\n${data.totp.secret}`,
    );
    if (!code) {
      await sb().auth.mfa.unenroll({ factorId: data.id });
      return;
    }
    const { error: e2 } = await sb().auth.mfa.challengeAndVerify({ factorId: data.id, code: code.trim() });
    if (e2) {
      await sb().auth.mfa.unenroll({ factorId: data.id });
      return setMsg(e2.message);
    }
    setMsg("Spare authenticator added.");
    setN((x) => x + 1);
  }

  async function signOut(scope: "local" | "global") {
    await sb().auth.signOut({ scope });
  }

  return (
    <div className="space-y-4">
      <h1 className="h1">Settings</h1>

      <Section title="Account">
        <p>Signed in as <b>{email}</b>.</p>
        <div className="flex flex-wrap gap-2 mt-3">
          <button className="btn-ghost" onClick={() => signOut("local")}>Sign out on this device</button>
          <button className="btn-ghost" onClick={() => confirm("Sign out on every device?") && signOut("global")}>
            Sign out everywhere
          </button>
        </div>
      </Section>

      <Section title="Two-factor login">
        <p className="text-sm mb-2">
          Authenticators: <b>{factors.length}</b>. Add a spare on a second device so losing your phone does not lock you out.
        </p>
        <ul className="text-sm text-muted list-disc pl-5 mb-3">
          {factors.map((f) => (
            <li key={f.id}>{f.friendly_name || "Authenticator"} · added {f.created_at.slice(0, 10)}</li>
          ))}
        </ul>
        <button className="btn-ghost" onClick={addAuthenticator}>+ Add spare authenticator</button>
      </Section>

      <Section title="Backup" hint="weekly, at the Saturday review">
        <p className="text-sm mb-3">
          Downloads all your text, plans, ideas and handwriting as one JSON file. Images stay in storage and are listed by path.
        </p>
        <button className="btn" onClick={backup}>Download backup</button>
      </Section>

      {msg && <p className="text-sm">{msg}</p>}
    </div>
  );
}
