"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { sb } from "@/lib/supabase";

type Stage = "loading" | "signin" | "enroll" | "verify" | "recovery" | "ready";

/**
 * Everything behind this gate needs a session at assurance level aal2
 * (password + authenticator code). The database enforces the same rule,
 * so this gate is for usability; the security lives in the database.
 */
export default function AuthGate({ children }: { children: ReactNode }) {
  const [stage, setStage] = useState<Stage>("loading");

  const evaluate = useCallback(async () => {
    const { data: s } = await sb().auth.getSession();
    if (!s.session) return setStage("signin");
    const { data: aal } = await sb().auth.mfa.getAuthenticatorAssuranceLevel();
    if (aal?.currentLevel === "aal2") return setStage("ready");
    const { data: f } = await sb().auth.mfa.listFactors();
    const verified = (f?.totp ?? []).filter((x) => x.status === "verified");
    setStage(verified.length ? "verify" : "enroll");
  }, []);

  useEffect(() => {
    // Defer the first check so setState runs outside the effect body.
    const t = setTimeout(evaluate, 0);
    const { data: sub } = sb().auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") setStage("recovery");
      else if (event === "SIGNED_OUT") setStage("signin");
      else if (event === "SIGNED_IN" || event === "MFA_CHALLENGE_VERIFIED") setTimeout(evaluate, 0);
    });
    return () => {
      clearTimeout(t);
      sub.subscription.unsubscribe();
    };
  }, [evaluate]);

  if (stage === "ready") return <>{children}</>;
  return (
    <div className="min-h-dvh flex items-center justify-center p-6">
      <div className="w-full max-w-sm card p-6">
        <div className="mb-5">
          <div className="text-accent font-bold text-2xl tracking-tight">Logbook</div>
          <div className="text-muted text-sm">Private. Owner only.</div>
        </div>
        {stage === "loading" && <p className="text-muted">Checking session…</p>}
        {stage === "signin" && <SignIn />}
        {stage === "enroll" && <Enroll onDone={evaluate} />}
        {stage === "verify" && <Verify onDone={evaluate} />}
        {stage === "recovery" && <NewPassword onDone={evaluate} />}
        {(stage === "enroll" || stage === "verify") && (
          <button className="btn-ghost mt-4 w-full" onClick={() => sb().auth.signOut()}>
            Sign out
          </button>
        )}
      </div>
    </div>
  );
}

function Err({ msg }: { msg: string }) {
  return msg ? <p className="text-sm text-red-600 dark:text-red-400 mt-2">{msg}</p> : null;
}

function SignIn() {
  const [mode, setMode] = useState<"in" | "up" | "reset">("in");
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [msg, setMsg] = useState("");
  const [info, setInfo] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    setInfo("");
    setBusy(true);
    try {
      if (mode === "in") {
        const { error } = await sb().auth.signInWithPassword({ email, password: pw });
        if (error) throw error;
      } else if (mode === "up") {
        if (pw.length < 12) throw new Error("Use at least 12 characters.");
        const { data, error } = await sb().auth.signUp({
          email,
          password: pw,
          options: { emailRedirectTo: window.location.origin },
        });
        if (error) throw new Error(error.message.includes("Database error") ? "Sign-ups are closed." : error.message);
        if (!data.session) setInfo("Check your email and open the confirmation link, then sign in here.");
      } else {
        const { error } = await sb().auth.resetPasswordForEmail(email, { redirectTo: window.location.origin });
        if (error) throw error;
        setInfo("If that email has an account, a reset link is on its way.");
      }
    } catch (err) {
      setMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <input className="field" type="email" autoComplete="username" placeholder="Email" value={email}
        onChange={(e) => setEmail(e.target.value)} required />
      {mode !== "reset" && (
        <input className="field" type="password" placeholder="Password" value={pw}
          autoComplete={mode === "up" ? "new-password" : "current-password"}
          onChange={(e) => setPw(e.target.value)} required />
      )}
      <button className="btn w-full" disabled={busy}>
        {mode === "in" ? "Sign in" : mode === "up" ? "Create the owner account" : "Send reset link"}
      </button>
      <Err msg={msg} />
      {info && <p className="text-sm text-muted">{info}</p>}
      <div className="flex justify-between text-sm pt-1">
        {mode !== "in" ? (
          <button type="button" className="link" onClick={() => setMode("in")}>Back to sign in</button>
        ) : (
          <button type="button" className="link" onClick={() => setMode("reset")}>Forgot password</button>
        )}
        {mode === "in" && (
          <button type="button" className="link" onClick={() => setMode("up")}>First time setup</button>
        )}
      </div>
    </form>
  );
}

function Enroll({ onDone }: { onDone: () => void }) {
  const [qr, setQr] = useState("");
  const [secret, setSecret] = useState("");
  const [factorId, setFactorId] = useState("");
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState("");

  useEffect(() => {
    let live = true;
    (async () => {
      // Remove half-finished enrolments from earlier attempts.
      const { data: f } = await sb().auth.mfa.listFactors();
      for (const x of f?.all ?? []) if (x.status === "unverified") await sb().auth.mfa.unenroll({ factorId: x.id });
      const { data, error } = await sb().auth.mfa.enroll({ factorType: "totp", friendlyName: `Authenticator ${Date.now()}` });
      if (!live) return;
      if (error) return setMsg(error.message);
      setFactorId(data.id);
      setQr(data.totp.qr_code);
      setSecret(data.totp.secret);
    })();
    return () => {
      live = false;
    };
  }, []);

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    const { data: ch, error: e1 } = await sb().auth.mfa.challenge({ factorId });
    if (e1) return setMsg(e1.message);
    const { error } = await sb().auth.mfa.verify({ factorId, challengeId: ch.id, code: code.trim() });
    if (error) return setMsg(error.message);
    onDone();
  }

  return (
    <form onSubmit={verify} className="space-y-3">
      <p className="text-sm">Set up two-factor login. Scan this with an authenticator app (Google Authenticator, Aegis, 2FAS, 1Password…).</p>
      {qr ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={qr} alt="Authenticator QR code" className="w-48 h-48 mx-auto bg-white rounded-lg p-2" />
      ) : (
        <p className="text-muted">Preparing…</p>
      )}
      {secret && <p className="text-xs text-muted break-all">Or enter this key: <span className="font-mono">{secret}</span></p>}
      <input className="field text-center tracking-[0.3em] font-mono" inputMode="numeric" maxLength={6}
        placeholder="123456" value={code} onChange={(e) => setCode(e.target.value)} required />
      <button className="btn w-full" disabled={!factorId}>Turn on 2FA</button>
      <Err msg={msg} />
    </form>
  );
}

function Verify({ onDone }: { onDone: () => void }) {
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    const { data: f } = await sb().auth.mfa.listFactors();
    const factor = (f?.totp ?? []).find((x) => x.status === "verified");
    if (!factor) return setMsg("No authenticator found.");
    const { error } = await sb().auth.mfa.challengeAndVerify({ factorId: factor.id, code: code.trim() });
    if (error) return setMsg(error.message);
    onDone();
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <p className="text-sm">Enter the 6-digit code from your authenticator app.</p>
      <input className="field text-center tracking-[0.3em] font-mono" inputMode="numeric" maxLength={6}
        autoFocus placeholder="123456" value={code} onChange={(e) => setCode(e.target.value)} required />
      <button className="btn w-full">Verify</button>
      <Err msg={msg} />
    </form>
  );
}

function NewPassword({ onDone }: { onDone: () => void }) {
  const [pw, setPw] = useState("");
  const [msg, setMsg] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pw.length < 12) return setMsg("Use at least 12 characters.");
    const { error } = await sb().auth.updateUser({ password: pw });
    if (error) return setMsg(error.message);
    onDone();
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <p className="text-sm">Choose a new password.</p>
      <input className="field" type="password" autoComplete="new-password" value={pw}
        onChange={(e) => setPw(e.target.value)} required />
      <button className="btn w-full">Save password</button>
      <Err msg={msg} />
    </form>
  );
}
