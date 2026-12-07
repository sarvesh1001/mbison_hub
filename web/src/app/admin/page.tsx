"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { LogOut, MessageCircle, Phone, RefreshCw } from "lucide-react";
import {
  apiFetch,
  cleanDigits,
  type HubInquiry,
  type HubModule,
} from "../../lib/hubApi";

const TOKEN_KEY = "mbison_hub_admin_token";

export default function HubAdminPage() {
  const [token, setToken] = useState<string>("");
  const [ready, setReady] = useState(false);

  // Login form
  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("");
  const [loginErr, setLoginErr] = useState("");

  // Dashboard
  const [tab, setTab] = useState<"inquiries" | "modules">("inquiries");
  const [inquiries, setInquiries] = useState<HubInquiry[]>([]);
  const [modules, setModules] = useState<HubModule[]>([]);
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [notesDraft, setNotesDraft] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => {
    const saved =
      typeof window !== "undefined"
        ? window.localStorage.getItem(TOKEN_KEY) || ""
        : "";
    setToken(saved);
    setReady(true);
  }, []);

  const loadData = useCallback(
    async (tok: string) => {
      if (!tok) return;
      setErr("");
      try {
        const qs = new URLSearchParams();
        if (statusFilter !== "all") qs.set("status", statusFilter);
        if (search.trim()) qs.set("q", search.trim());

        const [inqList, modList] = await Promise.all([
          apiFetch<HubInquiry[]>(`/admin/inquiries?${qs.toString()}`, {
            token: tok,
          }),
          apiFetch<HubModule[]>("/admin/modules", { token: tok }),
        ]);
        setInquiries(inqList);
        setModules(modList);
        const drafts: Record<string, string> = {};
        for (const i of inqList) drafts[i.id] = i.admin_notes || "";
        setNotesDraft(drafts);
      } catch (e: unknown) {
        const m = e instanceof Error ? e.message : "Failed to load";
        if (
          m.toLowerCase().includes("unauthorized") ||
          m.toLowerCase().includes("token") ||
          m.toLowerCase().includes("session")
        ) {
          window.localStorage.removeItem(TOKEN_KEY);
          setToken("");
          return;
        }
        setErr(m);
      }
    },
    [search, statusFilter],
  );

  useEffect(() => {
    if (ready && token) void loadData(token);
  }, [ready, token, loadData]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginErr("");
    try {
      const res = await apiFetch<{ token: string }>("/admin/login", {
        method: "POST",
        body: JSON.stringify({ username: username.trim(), password }),
      });
      window.localStorage.setItem(TOKEN_KEY, res.token);
      setToken(res.token);
      setPassword("");
    } catch (e: unknown) {
      setLoginErr(e instanceof Error ? e.message : "Login failed");
    }
  };

  const updateInquiry = async (
    id: string,
    patch: { status?: HubInquiry["status"]; admin_notes?: string },
  ) => {
    setMsg("");
    setErr("");
    try {
      await apiFetch(`/admin/inquiries/${id}`, {
        method: "PATCH",
        token,
        body: JSON.stringify(patch),
      });
      setMsg("Inquiry updated.");
      await loadData(token);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Update failed");
    }
  };

  const updateModule = async (
    slug: string,
    patch: Partial<Pick<HubModule, "status" | "app_url" | "tagline">>,
  ) => {
    setMsg("");
    setErr("");
    try {
      await apiFetch(`/admin/modules/${slug}`, {
        method: "PATCH",
        token,
        body: JSON.stringify(patch),
      });
      setMsg(`Updated module ${slug}.`);
      await loadData(token);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Module update failed");
    }
  };

  if (!ready) return null;

  if (!token) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950 p-4">
        <form
          onSubmit={handleLogin}
          className="w-full max-w-sm bg-slate-900 text-white rounded-2xl border border-slate-800 p-6 sm:p-7 space-y-4"
        >
          <div className="flex items-center gap-3">
            <img
              src="/icons/logo.png"
              alt="MBison Hub"
              className="w-11 h-11 rounded-xl object-contain shrink-0"
            />
            <div className="min-w-0">
              <h1 className="text-xl font-extrabold">MBison Hub Admin</h1>
              <p className="text-xs text-slate-400">
                Manage customer custom requests, callbacks &amp; module visibility.
              </p>
            </div>
          </div>
          {loginErr && (
            <div className="p-3 rounded-xl bg-red-950 border border-red-800 text-red-200 text-xs font-semibold">
              {loginErr}
            </div>
          )}
          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1">
              Username
            </label>
            <input
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-base sm:text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1">
              Password
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-base sm:text-sm"
            />
          </div>
          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 font-bold text-sm"
          >
            Sign In
          </button>
          <div className="text-center pt-2">
            <Link href="/" className="text-xs text-slate-400 hover:text-white">
              ← Back to Website
            </Link>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-200 px-4 sm:px-6 min-h-16 py-2 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src="/icons/logo.png"
            alt="MBison Hub"
            className="w-8 h-8 rounded-lg object-contain shrink-0"
          />
          <span className="font-extrabold text-slate-900 truncate">
            MBison Hub Admin
          </span>
          <Link
            href="/"
            className="text-xs font-bold text-blue-600 hover:underline shrink-0 whitespace-nowrap"
          >
            <span className="sm:hidden">Site</span>
            <span className="hidden sm:inline">View Public Site</span>
          </Link>
        </div>
        <button
          type="button"
          onClick={async () => {
            try {
              await apiFetch("/admin/logout", { method: "POST", token });
            } catch {
              // ignore network errors on logout
            }
            window.localStorage.removeItem(TOKEN_KEY);
            setToken("");
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-50 text-red-700 text-xs font-bold shrink-0"
        >
          <LogOut className="w-3.5 h-3.5" /> Logout
        </button>
      </header>

      <main className="max-w-6xl mx-auto p-4 sm:p-6 space-y-5">
        {msg && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-semibold">
            {msg}
          </div>
        )}
        {err && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm font-semibold">
            {err}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setTab("inquiries")}
              className={`px-3.5 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-bold ${
                tab === "inquiries"
                  ? "bg-slate-900 text-white"
                  : "bg-white border border-slate-200 text-slate-700"
              }`}
            >
              Customer Requests ({inquiries.length})
            </button>
            <button
              type="button"
              onClick={() => setTab("modules")}
              className={`px-3.5 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-bold ${
                tab === "modules"
                  ? "bg-slate-900 text-white"
                  : "bg-white border border-slate-200 text-slate-700"
              }`}
            >
              Modules ({modules.length})
            </button>
          </div>
          <button
            type="button"
            onClick={() => void loadData(token)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-700"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
        </div>

        {tab === "inquiries" && (
          <div className="space-y-4">
            <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-200 flex flex-wrap gap-3">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full sm:w-auto border rounded-lg px-3 py-1.5 text-base sm:text-sm bg-white"
              >
                <option value="all">All Statuses</option>
                <option value="new">New</option>
                <option value="contacted">Contacted</option>
                <option value="in_progress">In Progress</option>
                <option value="converted">Converted</option>
                <option value="closed">Closed</option>
              </select>
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, phone, company, requirements..."
                className="w-full sm:w-auto sm:flex-1 min-w-0 border rounded-lg px-3 py-1.5 text-base sm:text-sm"
              />
            </div>

            <div className="space-y-3">
              {inquiries.length === 0 ? (
                <div className="bg-white p-8 rounded-2xl border border-slate-200 text-center text-sm text-slate-500">
                  No requests found.
                </div>
              ) : (
                inquiries.map((inq) => {
                  const digits = cleanDigits(inq.phone);
                  return (
                    <div
                      key={inq.id}
                      className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-extrabold text-slate-900 break-words">
                              {inq.name}
                            </span>
                            {inq.company_name && (
                              <span className="text-xs font-semibold text-slate-500 break-words">
                                • {inq.company_name}
                              </span>
                            )}
                            <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 text-xs font-bold">
                              {inq.module_slug}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-xs font-bold uppercase">
                              {inq.request_type.replace("_", " ")}
                            </span>
                          </div>
                          <div className="text-xs text-slate-500 mt-1 break-words">
                            {new Date(inq.created_at).toLocaleString()}
                            {inq.preferred_call_time
                              ? ` • Call time: ${inq.preferred_call_time}`
                              : ""}
                            {inq.email ? ` • ${inq.email}` : ""}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <a
                            href={`tel:${inq.phone}`}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-bold"
                          >
                            <Phone className="w-3.5 h-3.5" /> Call {inq.phone}
                          </a>
                          {digits && (
                            <a
                              href={`https://wa.me/${digits}`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold"
                            >
                              <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
                            </a>
                          )}
                        </div>
                      </div>

                      {inq.requirements && (
                        <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 text-sm text-slate-800 whitespace-pre-wrap break-words">
                          {inq.requirements}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <select
                          value={inq.status}
                          onChange={(e) =>
                            void updateInquiry(inq.id, {
                              status: e.target.value as HubInquiry["status"],
                            })
                          }
                          className="w-full sm:w-auto border rounded-lg px-2.5 py-1.5 text-base sm:text-xs font-bold bg-white"
                        >
                          <option value="new">New</option>
                          <option value="contacted">Contacted</option>
                          <option value="in_progress">In Progress</option>
                          <option value="converted">Converted</option>
                          <option value="closed">Closed</option>
                        </select>
                        <input
                          value={notesDraft[inq.id] ?? ""}
                          onChange={(e) =>
                            setNotesDraft((prev) => ({
                              ...prev,
                              [inq.id]: e.target.value,
                            }))
                          }
                          placeholder="Internal call notes..."
                          className="w-full sm:w-auto sm:flex-1 min-w-0 border rounded-lg px-3 py-1.5 text-base sm:text-xs"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            void updateInquiry(inq.id, {
                              admin_notes: notesDraft[inq.id] ?? "",
                            })
                          }
                          className="w-full sm:w-auto px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold shrink-0"
                        >
                          Save Note
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {tab === "modules" && (
          <div className="space-y-3">
            {modules.map((m) => (
              <div
                key={m.slug}
                className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4"
              >
                <div className="space-y-1 max-w-xl min-w-0">
                  <div className="font-extrabold text-slate-900 break-words">
                    {m.name}{" "}
                    <span className="font-mono text-xs text-slate-400">
                      ({m.slug})
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 break-words">
                    {m.tagline}
                  </div>
                  {m.app_url && (
                    <div className="text-xs font-mono text-blue-600 break-all">
                      {m.app_url}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                  <select
                    value={m.status}
                    onChange={(e) =>
                      void updateModule(m.slug, {
                        status: e.target.value as HubModule["status"],
                      })
                    }
                    className="border rounded-lg px-3 py-1.5 text-base sm:text-xs font-bold bg-white"
                  >
                    <option value="live">live</option>
                    <option value="beta">beta</option>
                    <option value="coming_soon">coming_soon</option>
                    <option value="hidden">hidden</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      const nextUrl = prompt(
                        `App launch URL for ${m.name} (leave blank to clear):`,
                        m.app_url ?? "",
                      );
                      if (nextUrl === null) return;
                      void updateModule(m.slug, { app_url: nextUrl.trim() });
                    }}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-100"
                  >
                    Set Launch URL
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}