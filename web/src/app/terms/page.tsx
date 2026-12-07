// src/app/terms/page.tsx
"use client";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { apiFetch, type HubBootstrap, type SiteConfig } from "../../lib/hubApi";

export default function TermsPage() {
  const [site, setSite] = useState<SiteConfig | null>(null);
  useEffect(() => {
    apiFetch<HubBootstrap>("/public/bootstrap").then((r) => setSite(r.site)).catch(() => {});
  }, []);
  const name = site?.company_name ?? "MBison Technologies";
  return (
    <main className="max-w-3xl mx-auto px-4 py-12 space-y-4 text-sm text-slate-700">
      <Link href="/" className="text-xs font-bold text-blue-600 hover:underline">← Back to {name}</Link>
      <h1 className="text-2xl font-extrabold text-slate-900">Terms of Service — {name}</h1>
      <p>Each software module (including MR Store Manager and upcoming modules) is governed by its subscription plan, active usage limits, and fair-use terms.</p>
      <p>For billing, custom development quotes, or cancellations, contact {site?.support_email || "our support team"}.</p>
    </main>
  );
}