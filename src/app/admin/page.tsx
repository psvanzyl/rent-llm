"use client";

import { displayModel } from "@/lib/models";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

interface DayRow {
  date: string;
  requests: number;
  promptTokens: number;
  completionTokens: number;
  users: Record<string, { requests: number; tokens: number }>;
}

interface UserRow {
  id: string;
  email: string;
  name?: string;
  tier: string | null;
  subscriptionUntil: string | null;
  createdAt: string;
  lastLoginAt: string | null;
  keys: { id: string; name: string; createdAt: string; revokedAt: string | null }[];
  allTime: { requests: number; promptTokens: number; completionTokens: number; lastUsedAt: string | null };
  window: {
    requests: number;
    promptTokens: number;
    completionTokens: number;
    firstAt: string | null;
    lastAt: string | null;
    activeDays: { date: string; requests: number; pt: number; ct: number }[];
    byKey: { keyId: string; keyName: string; requests: number; pt: number; ct: number; firstAt: string; lastAt: string }[];
  };
}

interface SessionRow {
  keyId: string;
  keyName: string;
  userId: string;
  userEmail: string;
  start: string;
  end: string;
  calls: number;
  pt: number;
  ct: number;
  models: string[];
}

interface CallRow {
  ts: string;
  userId: string;
  userEmail: string;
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

interface Report {
  generatedAt: string;
  days: number;
  logSince: string | null;
  totals: {
    requests: number;
    promptTokens: number;
    completionTokens: number;
    activeUsers: number;
    totalUsers: number;
    payingUsers: number;
  };
  perDay: DayRow[];
  sessions: SessionRow[];
  calls: CallRow[];
  users: UserRow[];
}

function fmt(n: number): string {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + "M";
  if (n >= 1_000) return (n / 1_000).toFixed(1) + "k";
  return String(n);
}

function dt(iso: string | null): string {
  if (!iso) return "—";
  // Drop the year — the Days table and page subtitle carry the date context.
  return iso.slice(5, 16).replace("T", " ");
}

/** Value with a proportional bar behind it — the house filter-row style. */
function Bar({ value, max, label }: { value: number; max: number; label: string }) {
  const pct = value > 0 && max > 0 ? Math.max(2, Math.round((value / max) * 100)) : 0;
  return (
    <div className="relative w-full min-w-16 rounded bg-slate-100">
      <div className="absolute inset-y-0 left-0 rounded bg-amber-200" style={{ width: `${pct}%` }} />
      <div className="relative px-2 py-1 text-right text-sm text-amber-700">{label}</div>
    </div>
  );
}

function fmtMs(ms: number | null): string {
  if (ms == null) return "—";
  if (ms < 1000) return `${ms} ms`;
  return `${(ms / 1000).toFixed(1)} s`;
}

function Tag({ text, tone }: { text: string; tone: "muted" | "amber" }) {
  return (
    <span className={`ml-1.5 rounded px-1.5 py-0.5 text-[0.65rem] font-medium ${tone === "amber" ? "bg-amber-100 text-amber-600" : "bg-slate-100 text-slate-600"}`}>
      {text}
    </span>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-slate-100 px-4 py-3">
      <div className="text-xs uppercase tracking-wide text-slate-600">{label}</div>
      <div className="mt-1 text-xl font-bold text-amber-600">{value}</div>
    </div>
  );
}

export default function AdminPage() {
  const router = useRouter();
  const [days, setDays] = useState(30);
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetch(`/api/admin/usage?days=${days}`)
      .then(async (res) => {
        if (res.status === 401) { router.push("/login"); return; }
        if (res.status === 403) { setError("This account is not an administrator."); setReport(null); return; }
        const data = await res.json();
        if (!cancelled) { setReport(data); setError(null); }
      })
      .catch(() => { if (!cancelled) setError("Could not load usage data."); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [days, router]);

  if (loading && !report) return <div className="mx-auto max-w-5xl px-4 py-20 text-slate-600">Loading…</div>;

  const maxDayTokens = report ? Math.max(1, ...report.perDay.map((d) => d.promptTokens + d.completionTokens)) : 1;
  const maxUserTokens = report ? Math.max(1, ...report.users.map((u) => u.window.promptTokens + u.window.completionTokens)) : 1;

  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Usage — administrator</h1>
          <p className="text-sm text-slate-600">
            Who uses the server, when, and how many tokens.
            {report?.logSince ? ` Per-day history starts ${report.logSince.slice(0, 10)}.` : ""}
          </p>
        </div>
        <div className="flex gap-1">
          {[7, 30, 90].map((d) => (
            <button
              key={d}
              onClick={() => setDays(d)}
              className={`rounded px-3 py-1 text-sm ${days === d ? "bg-amber-500 text-black" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}`}
            >
              {d}d
            </button>
          ))}
        </div>
      </div>

      {error && <div className="mt-6 rounded border border-red-200 bg-red-50 px-4 py-3 text-red-600">{error}</div>}

      {report && (
        <>
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-5">
            <Stat label="Users (all)" value={String(report.totals.totalUsers)} />
            <Stat label="Paying now" value={String(report.totals.payingUsers)} />
            <Stat label={`Active in ${report.days}d`} value={String(report.totals.activeUsers)} />
            <Stat label={`Requests in ${report.days}d`} value={fmt(report.totals.requests)} />
            <Stat
              label={`Tokens in ${report.days}d`}
              value={fmt(report.totals.promptTokens + report.totals.completionTokens)}
            />
          </div>

          <h2 className="mt-10 text-lg font-semibold">Users</h2>
          <p className="text-sm text-slate-600">Tokens per user in the selected window. All-time totals include history before the log existed.</p>
          <div className="mt-3 overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full text-sm">
              <thead className="bg-slate-100 text-left text-xs uppercase text-slate-600">
                <tr>
                  <th className="px-3 py-2">User</th>
                  <th className="px-3 py-2">Plan</th>
                  <th className="px-3 py-2">Reqs</th>
                  <th className="px-3 py-2 w-32 text-right">Prompt</th>
                  <th className="px-3 py-2 w-32 text-right">Completion</th>
                  <th className="px-3 py-2">First used</th>
                  <th className="px-3 py-2">Last used</th>
                  <th className="px-3 py-2 whitespace-nowrap">All-time tokens</th>
                </tr>
              </thead>
              <tbody>
                {report.users.map((u) => (
                  <tr key={u.id} className="border-t border-slate-200 align-top">
                    <td className="px-3 py-2">
                      <div className="font-medium text-slate-900">{u.name || u.email}</div>
                      {u.name && <div className="text-xs text-slate-600">{u.email}</div>}
                      <div className="text-xs text-slate-500">
                        keys: {u.keys.map((k) => k.name + (k.revokedAt ? " (revoked)" : "")).join(", ") || "none"}
                      </div>
                    </td>
                    <td className="px-3 py-2">
                      <span className={`rounded px-2 py-0.5 text-xs ${u.tier === "pro" ? "bg-purple-100 text-purple-600" : u.tier ? "bg-sky-100 text-sky-600" : "bg-slate-100 text-slate-600"}`}>
                        {u.tier || "free"}
                      </span>
                      {u.subscriptionUntil && (
                        <div className="mt-1 whitespace-nowrap text-xs text-slate-500">until {u.subscriptionUntil.slice(0, 10)}</div>
                      )}
                    </td>
                    <td className="px-3 py-2 text-slate-800">{fmt(u.window.requests)}</td>
                    <td className="px-3 py-2"><Bar value={u.window.promptTokens} max={maxUserTokens} label={fmt(u.window.promptTokens)} /></td>
                    <td className="px-3 py-2"><Bar value={u.window.completionTokens} max={maxUserTokens} label={fmt(u.window.completionTokens)} /></td>
                    <td className="px-3 py-2 whitespace-nowrap text-slate-600">{dt(u.window.firstAt)}</td>
                    <td className="px-3 py-2 whitespace-nowrap text-slate-600">{dt(u.window.lastAt || u.allTime.lastUsedAt)}</td>
                    <td className="px-3 py-2 text-slate-700">{fmt(u.allTime.promptTokens + u.allTime.completionTokens)}</td>
                  </tr>
                ))}
                {report.users.length === 0 && (
                  <tr><td colSpan={8} className="px-3 py-6 text-center text-slate-500">No usage recorded in this window.</td></tr>
                )}
              </tbody>
            </table>
          </div>

          <h2 className="mt-10 text-lg font-semibold">Days</h2>
          <p className="text-sm text-slate-600">Platform totals per day, active users included.</p>
          <div className="mt-3 overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full text-sm">
              <thead className="bg-slate-100 text-left text-xs uppercase text-slate-600">
                <tr>
                  <th className="px-3 py-2">Date</th>
                  <th className="px-3 py-2">Active users</th>
                  <th className="px-3 py-2">Requests</th>
                  <th className="px-3 py-2 w-56 text-right">Tokens</th>
                  <th className="px-3 py-2">Per user (tokens)</th>
                </tr>
              </thead>
              <tbody>
                {[...report.perDay].reverse().map((d) => (
                  <tr key={d.date} className="border-t border-slate-200">
                    <td className="px-3 py-2 text-slate-900">{d.date}</td>
                    <td className="px-3 py-2 text-slate-800">{Object.keys(d.users).length}</td>
                    <td className="px-3 py-2 text-slate-800">{fmt(d.requests)}</td>
                    <td className="px-3 py-2">
                      <Bar value={d.promptTokens + d.completionTokens} max={maxDayTokens} label={fmt(d.promptTokens + d.completionTokens)} />
                    </td>
                    <td className="px-3 py-2 text-xs text-slate-600">
                      {Object.entries(d.users)
                        .map(([uid, v]) => {
                          const u = report.users.find((x) => x.id === uid);
                          return `${u ? u.name || u.email : uid.slice(0, 8)}: ${fmt(v.tokens)}`;
                        })
                        .join(" · ")}
                    </td>
                  </tr>
                ))}
                {report.perDay.length === 0 && (
                  <tr><td colSpan={5} className="px-3 py-6 text-center text-slate-500">No activity in this window.</td></tr>
                )}
              </tbody>
            </table>
          </div>

          <h2 className="mt-10 text-lg font-semibold">Sessions</h2>
          <p className="text-sm text-slate-600">Activity per key: calls less than 30 minutes apart form one session. Aggregated history rows are excluded.</p>
          <div className="mt-3 overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full text-sm">
              <thead className="bg-slate-100 text-left text-xs uppercase text-slate-600">
                <tr>
                  <th className="px-3 py-2 whitespace-nowrap">Start</th>
                  <th className="px-3 py-2 whitespace-nowrap">End</th>
                  <th className="px-3 py-2">User</th>
                  <th className="px-3 py-2">Key</th>
                  <th className="px-3 py-2">Model</th>
                  <th className="px-3 py-2">Calls</th>
                  <th className="px-3 py-2 text-right">Input</th>
                  <th className="px-3 py-2 text-right">Output</th>
                </tr>
              </thead>
              <tbody>
                {report.sessions.map((s, i) => (
                  <tr key={s.keyId + s.start + i} className="border-t border-slate-200">
                    <td className="px-3 py-2 whitespace-nowrap tabular-nums text-slate-600">{dt(s.start)}</td>
                    <td className="px-3 py-2 whitespace-nowrap tabular-nums text-slate-600">{dt(s.end)}</td>
                    <td className="px-3 py-2 text-slate-800">{s.userEmail}</td>
                    <td className="px-3 py-2 text-slate-700">{s.keyName}</td>
                    <td className="px-3 py-2 font-mono text-xs text-slate-600">{s.models.map(displayModel).join(", ") || "—"}</td>
                    <td className="px-3 py-2 tabular-nums text-slate-800">{s.calls}</td>
                    <td className="px-3 py-2 text-right tabular-nums font-mono text-slate-800">{fmt(s.pt)}</td>
                    <td className="px-3 py-2 text-right tabular-nums font-mono text-slate-800">{fmt(s.ct)}</td>
                  </tr>
                ))}
                {report.sessions.length === 0 && (
                  <tr><td colSpan={8} className="px-3 py-6 text-center text-slate-500">No per-call sessions yet — sessions start with per-call logging.</td></tr>
                )}
              </tbody>
            </table>
          </div>

          <h2 className="mt-10 text-lg font-semibold">Request log</h2>
          <p className="text-sm text-slate-600">
            Newest calls in the window (max 200). "Input" shows cache reads underneath when present.
          </p>
          <div className="mt-3 overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full text-sm">
              <thead className="bg-slate-100 text-left text-xs uppercase text-slate-600">
                <tr>
                  <th className="px-3 py-2 whitespace-nowrap">Time</th>
                  <th className="px-3 py-2">User</th>
                  <th className="px-3 py-2">Key</th>
                  <th className="px-3 py-2">Model</th>
                  <th className="px-3 py-2 text-right">Input</th>
                  <th className="px-3 py-2 text-right">Output</th>
                  <th className="px-3 py-2 text-right">Duration</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.calls.map((c, i) => (
                  <tr key={c.ts + c.userEmail + i}>
                    <td className="px-3 py-2 whitespace-nowrap tabular-nums text-slate-600">{dt(c.ts)}</td>
                    <td className="px-3 py-2 text-slate-800">{c.userEmail}</td>
                    <td className="px-3 py-2 text-slate-700">
                      <span className="inline-flex flex-wrap items-center gap-1">
                        <span className="whitespace-nowrap">{c.keyName}</span>
                        {c.stream && <Tag text="stream" tone="muted" />}
                        {c.backfilled && <Tag text="aggregated" tone="amber" />}
                      </span>
                    </td>
                    <td className="px-3 py-2 font-mono text-xs text-slate-600">{displayModel(c.model)}</td>
                    <td className="px-3 py-2 text-right tabular-nums font-mono text-slate-800">
                      {fmt(c.pt)}
                      {c.ca > 0 && <div className="whitespace-nowrap text-[0.65rem] text-slate-500">{fmt(c.ca)} cache read</div>}
                      {c.requests > 1 && <div className="text-[0.65rem] text-slate-500">{c.requests} calls</div>}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums font-mono text-slate-800">{fmt(c.ct)}</td>
                    <td className="px-3 py-2 text-right tabular-nums text-slate-600">{fmtMs(c.ms)}</td>
                  </tr>
                ))}
                {report.calls.length === 0 && (
                  <tr><td colSpan={7} className="px-3 py-6 text-center text-slate-500">No calls recorded in this window.</td></tr>
                )}
              </tbody>
            </table>
          </div>

          <p className="mt-6 text-xs text-slate-500">Generated {dt(report.generatedAt)} UTC. Times are UTC.</p>
        </>
      )}
    </div>
  );
}
