// src/app/privacy/page.tsx
"use client";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { apiFetch, type HubBootstrap, type SiteConfig } from "../../lib/hubApi";

export default function PrivacyPage() {
  const [site, setSite] = useState<SiteConfig | null>(null);
  useEffect(() => {
    apiFetch<HubBootstrap>("/public/bootstrap").then((r) => setSite(r.site)).catch(() => {});
  }, []);
  const name = site?.company_name ?? "MBison Technologies";
  return (
    <main className="max-w-3xl mx-auto px-4 py-12 space-y-4 text-sm text-slate-700">
      <Link href="/" className="text-xs font-bold text-blue-600 hover:underline">← Back to {name}</Link>
      <h1 className="text-2xl font-extrabold text-slate-900">Privacy Policy — {name}</h1>
      <p>We collect only the contact details and business requirements you submit via our inquiry forms to respond to demos, support, and custom software requests.</p>
      <p>We never sell your contact details or business data to third parties. For data deletion or support, contact {site?.support_email || "our support team"}.</p>
    </main>
  );
}