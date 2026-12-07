"use client";

import { displayModel } from "@/lib/models";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

interface KeyRow {
  id: string;
  prefix: string;
  name: string;
  createdAt: string;
  lastUsedAt?: string;
  revokedAt?: string;
  usage?: { requests: number; promptTokens: number; completionTokens: number; lastUsedAt?: string };
}

interface MyUsageDay {
  date: string;
  requests: number;
  promptTokens: number;
  completionTokens: number;
}

interface MyUsageKey {
  keyId: string;
  keyName: string;
  revoked: boolean;
  requests: number;
  promptTokens: number;
  completionTokens: number;
  lastUsedAt: string | null;
}

interface MySession {
  keyId: string;
  keyName: string;
  userId: string;
  start: string;
  end: string;
  calls: number;
  pt: number;
  ct: number;
  models: string[];
}

interface MyCall {
  ts: string;
  keyName: string;
  model: string | null;
  pt: number;
  ct: number;
  ca: number;
  ms: number | null;
  stream: boolean;
  requests: number;
  backfilled: boolean;
}

interface MyUsage {
  days: number;
  logSince: string | null;
  totals: { requests: number; promptTokens: number; completionTokens: number };
  sessions: MySession[];
  calls: MyCall[];
  perDay: MyUsageDay[];
  byKey: MyUsageKey[];
}

export default function Dashboard() {
  const router = useRouter();
  const [user, setUser] = useState<{ email: string; name?: string; isAdmin?: boolean } | null>(null);
  const [keys, setKeys] = useState<KeyRow[]>([]);
  const [newKeyName, setNewKeyName] = useState("");
  const [createdKey, setCreatedKey] = useState<string | null>(null);
  const [keyError, setKeyError] = useState<string | null>(null);
  const [payMethod, setPayMethod] = useState<"ideal" | "paypal">("ideal");
  const [loading, setLoading] = useState(true);
  const [billing, setBilling] = useState<{ active: boolean; tier: string | null; until: string | null } | null>(null);
  const [myUsage, setMyUsage] = useState<MyUsage | null>(null);

  async function load() {
    const me = await fetch("/api/auth/me");
    if (!me.ok) { router.push("/login"); return; }
    const meData = await me.json();
    setUser(meData.user);
    const kr = await fetch("/api/keys");
    const kd = await kr.json();
    setKeys(kd.keys || []);
    try {
      const br = await fetch("/api/billing");
      if (br.ok) setBilling(await br.json());
    } catch {}
    try {
      const ur = await fetch("/api/usage?days=30");
      if (ur.ok) setMyUsage(await ur.json());
    } catch {}
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  async function createKey() {
    setKeyError(null);
    const res = await fetch("/api/keys", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: newKeyName || "default" }),
    });
    const data = await res.json();
    if (res.ok) {
      setCreatedKey(data.key);
      setNewKeyName("");
      load();
    } else {
      setKeyError(data?.message || data?.error || "Could not create key.");
    }
  }

  async function revokeKey(id: string) {
    if (!confirm("Revoke this key?")) return;
    await fetch(`/api/keys?id=${id}`, { method: "DELETE" });
    load();
  }

  async function subscribe(plan: string) {
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan, method: payMethod }),
      });
      const data = await res.json();
      if (res.ok && data?.url) {
        window.location.href = data.url;
      } else {
        alert(data?.message || data?.error || "Checkout failed");
      }
    } catch {
      alert("Network error");
    }
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/");
  }

  if (loading) return <div className="mx-auto max-w-4xl px-4 py-20 text-slate-600">Loading…</div>;

  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Dashboard</h1>
          <p className="text-sm text-slate-600">{user?.email}</p>
        </div>
        <div className="flex items-center gap-4">
          <a href="/account" className="rounded-md border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100">
            Account
          </a>
          {user?.isAdmin && (
            <a href="/admin" className="rounded-md border border-amber-500 px-3 py-1.5 text-sm font-medium text-amber-600 hover:bg-amber-500/10">
              Admin usage
            </a>
          )}
          <button onClick={logout} className="text-sm text-slate-600 hover:text-slate-800">Sign out</button>
        </div>
      </div>

      {createdKey && (
        <div className="mt-6 rounded-lg border border-green-200 bg-green-50 p-4">
          <p className="text-sm font-medium text-green-600">New API key created. Copy it now — it won&apos;t be shown again.</p>
          <code className="mt-2 block break-all rounded bg-[#0f172a] p-2 text-sm text-green-300">{createdKey}</code>
          <button onClick={() => setCreatedKey(null)} className="mt-2 text-xs text-slate-600 hover:text-slate-800">Dismiss</button>
        </div>
      )}

      <section className="mt-8 rounded-lg border border-slate-200 bg-white p-4">
        <h2 className="text-lg font-semibold">Subscription</h2>
        {billing ? (
          <div className="mt-2 text-sm text-slate-700">
            <p>Status: {billing.active ? "Active" : "Inactive"}</p>
            <p>Tier: {billing.tier || "none"}</p>
            {billing.until && <p>Access until: {new Date(billing.until).toLocaleDateString()}</p>}
          </div>
        ) : (
          <p className="mt-2 text-sm text-slate-600">Loading billing…</p>
        )}
        {billing?.active && (
          <button
            onClick={() => subscribe("pro")}
            className="mt-4 rounded-md border border-amber-500 px-4 py-2 text-sm font-medium text-amber-600 hover:bg-amber-500/10"
          >
            {billing.tier === "pro"
              ? "Extend pro — €40 for 31 more days"
              : "Switch to Pro — €40"}
          </button>
        )}
        {billing && !billing.active && (
          <div className="mt-3 flex items-center gap-4 text-sm text-slate-700">
            <span>Payment method:</span>
            <label className="flex items-center gap-1.5">
              <input type="radio" checked={payMethod === "ideal"} onChange={() => setPayMethod("ideal")} />
              iDEAL
            </label>
            <label className="flex items-center gap-1.5">
              <input type="radio" checked={payMethod === "paypal"} onChange={() => setPayMethod("paypal")} />
              PayPal
            </label>
          </div>
        )}
        {billing && !billing.active && (
          <>
            <div className="mt-4 flex gap-2">
              <button onClick={() => subscribe("basic")} className="rounded-md bg-amber-500 px-4 py-2 text-sm font-medium text-black hover:bg-amber-400">
                Subscribe Basic (€20/mo)
              </button>
              <button onClick={() => subscribe("pro")} className="rounded-md bg-amber-600 px-4 py-2 text-sm font-medium text-black hover:bg-amber-500">
                Subscribe Pro (€40/mo)
              </button>
            </div>
            <p className="mt-2 text-xs text-slate-500">Payment via Mollie. You will be redirected to the hosted checkout.</p>
          </>
        )}
      </section>

      <section className="mt-8 rounded-lg border border-slate-200 bg-white p-4">
        <h2 className="text-lg font-semibold">Transcription</h2>
        {billing?.active && billing.tier === "pro" ? (
          <>
            <p className="mt-2 text-sm text-slate-700">
              Unlimited speech-to-text (WhisperX), included with Pro. Sign in with your
              Broomy account — your Speakr account is created automatically on first sign-in.
            </p>
            <a
              href="https://speakr.laserraptor.eu"
              className="mt-3 inline-block rounded-md bg-amber-500 px-4 py-2 text-sm font-medium text-black hover:bg-amber-400"
            >
              Open Speakr
            </a>
          </>
        ) : (
          <p className="mt-2 text-sm text-slate-600">
            Speech-to-text transcription is part of Broomy — included with the Pro plan.
          </p>
        )}
      </section>
      <section className="mt-8">
        <h2 className="text-lg font-semibold">Create API key</h2>
        {billing?.active ? (
          <>
            <div className="mt-3 flex gap-2">
              <input
                value={newKeyName}
                onChange={(e) => setNewKeyName(e.target.value)}
                placeholder="Key name (optional)"
                className="flex-1 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm"
              />
              <button onClick={createKey} className="rounded-md bg-amber-500 px-4 py-2 text-sm font-medium text-black hover:bg-amber-400">
                Create
              </button>
            </div>
            {keyError && <p className="mt-2 text-sm text-red-600">{keyError}</p>}
          </>
        ) : (
          <p className="mt-2 text-sm text-slate-600">
            An active subscription is required to create API keys. Pick a plan above to continue.
          </p>
        )}
      </section>

      <section className="mt-8">
        <h2 className="text-lg font-semibold">Your API keys</h2>
        {keys.length === 0 && <p className="mt-3 text-sm text-slate-600">No keys yet.</p>}
        <div className="mt-3 space-y-3">
          {keys.map((k) => (
            <div key={k.id} className="rounded-lg border border-slate-200 bg-white p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-mono text-sm">{k.prefix}…</p>
                  <p className="text-xs text-slate-500">{k.name} · created {new Date(k.createdAt).toLocaleDateString()}</p>
                </div>
                {!k.revokedAt && (
                  <button onClick={() => revokeKey(k.id)} className="text-xs text-red-600 hover:text-red-700">Revoke</button>
                )}
                {k.revokedAt && <span className="text-xs text-slate-500">revoked</span>}
              </div>
              {k.usage && (
                <p className="mt-2 text-xs text-slate-600">
                  {k.usage.requests} requests · {k.usage.promptTokens} prompt tokens · {k.usage.completionTokens} completion tokens
                </p>
              )}
            </div>
          ))}
        </div>
      </section>

      {billing?.active && (
        <section className="mt-8">
          <h2 className="text-lg font-semibold">Usage</h2>
          <p className="mt-2 text-sm text-slate-600">
            Base URL: <code className="text-amber-600">https://broomy.laserraptor.eu/api/v1</code>
          </p>
          <p className="text-sm text-slate-600">
            Models: <code className="text-amber-600">sensei</code> (qwen4-35b, 262k ctx · $0.10 in / $0.20 out per 1M)
          </p>
          {myUsage && (
            <div className="mt-4">
              <p className="text-sm text-slate-700">
                Your API calls, last {myUsage.days} days: <span className="text-amber-600">{myUsage.totals.requests}</span> requests ·{" "}
                <span className="text-amber-600">{myUsage.totals.promptTokens}</span> prompt tokens ·{" "}
                <span className="text-amber-600">{myUsage.totals.completionTokens}</span> completion tokens
              </p>
              {myUsage.logSince && (
                <p className="mt-1 text-xs text-slate-500">Per-call history starts {myUsage.logSince.slice(0, 10)}. Older totals appear on each key above.</p>
              )}
              {myUsage.sessions.length > 0 && (
                <div className="mt-3 overflow-x-auto rounded-lg border border-slate-200">
                  <table className="w-full text-sm">
                    <thead className="bg-slate-100 text-left text-xs uppercase text-slate-600">
                      <tr>
                        <th className="px-3 py-2 whitespace-nowrap">Session start</th>
                        <th className="px-3 py-2 whitespace-nowrap">End</th>
                        <th className="px-3 py-2">Key</th>
                        <th className="px-3 py-2">Calls</th>
                        <th className="px-3 py-2 text-right">Input</th>
                        <th className="px-3 py-2 text-right">Output</th>
                      </tr>
                    </thead>
                    <tbody>
                      {myUsage.sessions.map((s, i) => (
                        <tr key={s.keyId + s.start + i} className="border-t border-slate-200">
                          <td className="px-3 py-2 whitespace-nowrap tabular-nums text-slate-600">{s.start.slice(5, 16).replace("T", " ")}</td>
                          <td className="px-3 py-2 whitespace-nowrap tabular-nums text-slate-600">{s.end.slice(5, 16).replace("T", " ")}</td>
                          <td className="px-3 py-2 text-slate-800">{s.keyName}</td>
                          <td className="px-3 py-2 tabular-nums text-slate-800">{s.calls}</td>
                          <td className="px-3 py-2 text-right tabular-nums font-mono text-slate-800">{s.pt.toLocaleString()}</td>
                          <td className="px-3 py-2 text-right tabular-nums font-mono text-slate-800">{s.ct.toLocaleString()}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {myUsage.calls.length > 0 && (
                <div className="mt-3 overflow-x-auto rounded-lg border border-slate-200">
                  <table className="w-full text-sm">
                    <thead className="bg-slate-100 text-left text-xs uppercase text-slate-600">
                      <tr>
                        <th className="px-3 py-2 whitespace-nowrap">Time</th>
                        <th className="px-3 py-2">Key</th>
                        <th className="px-3 py-2">Model</th>
                        <th className="px-3 py-2 text-right">Input</th>
                        <th className="px-3 py-2 text-right">Output</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {myUsage.calls.slice(0, 50).map((c, i) => (
                        <tr key={c.ts + i}>
                          <td className="px-3 py-2 whitespace-nowrap tabular-nums text-slate-600">{c.ts.slice(5, 16).replace("T", " ")}</td>
                          <td className="px-3 py-2 text-slate-800">
                            {c.keyName}
                            {c.backfilled && <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[0.65rem] font-medium text-amber-600">aggregated</span>}
                          </td>
                          <td className="px-3 py-2 font-mono text-xs text-slate-600">{displayModel(c.model)}</td>
                          <td className="px-3 py-2 text-right tabular-nums font-mono text-slate-800">
                            {c.pt.toLocaleString()}
                            {c.requests > 1 && <div className="text-[0.65rem] text-slate-500">{c.requests} calls</div>}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums font-mono text-slate-800">{c.ct.toLocaleString()}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {myUsage.byKey.length > 0 && (
                <div className="mt-3 overflow-x-auto rounded-lg border border-slate-200">
                  <table className="w-full text-sm">
                    <thead className="bg-slate-100 text-left text-xs uppercase text-slate-600">
                      <tr>
                        <th className="px-3 py-2">Key</th>
                        <th className="px-3 py-2">Requests</th>
                        <th className="px-3 py-2">Prompt tokens</th>
                        <th className="px-3 py-2">Completion tokens</th>
                        <th className="px-3 py-2 whitespace-nowrap">Last used</th>
                      </tr>
                    </thead>
                    <tbody>
                      {myUsage.byKey.map((k) => (
                        <tr key={k.keyId} className="border-t border-slate-200">
                          <td className="px-3 py-2 text-slate-800">{k.keyName}{k.revoked ? " (revoked)" : ""}</td>
                          <td className="px-3 py-2 text-slate-800">{k.requests}</td>
                          <td className="px-3 py-2 text-slate-800">{k.promptTokens}</td>
                          <td className="px-3 py-2 text-slate-800">{k.completionTokens}</td>
                          <td className="px-3 py-2 whitespace-nowrap text-slate-600">{k.lastUsedAt ? k.lastUsedAt.slice(5, 16).replace("T", " ") : "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {myUsage.perDay.length > 0 && (
                <div className="mt-3 overflow-x-auto rounded-lg border border-slate-200">
                  <table className="w-full text-sm">
                    <thead className="bg-slate-100 text-left text-xs uppercase text-slate-600">
                      <tr>
                        <th className="px-3 py-2">Day</th>
                        <th className="px-3 py-2">Requests</th>
                        <th className="px-3 py-2">Prompt tokens</th>
                        <th className="px-3 py-2">Completion tokens</th>
                      </tr>
                    </thead>
                    <tbody>
                      {myUsage.perDay.map((d) => (
                        <tr key={d.date} className="border-t border-slate-200">
                          <td className="px-3 py-2 text-slate-800">{d.date}</td>
                          <td className="px-3 py-2 text-slate-800">{d.requests}</td>
                          <td className="px-3 py-2 text-slate-800">{d.promptTokens}</td>
                          <td className="px-3 py-2 text-slate-800">{d.completionTokens}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
