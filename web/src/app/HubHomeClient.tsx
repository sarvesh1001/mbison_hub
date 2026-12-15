"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Mail,
  MessageCircle,
  Phone,
  Sparkles,
  Wrench,
} from "lucide-react";
import {
  apiFetch,
  cleanDigits,
  type HubBootstrap,
  type HubModule,
  type SiteConfig,
} from "../lib/hubApi";

const FALLBACK_SITE: SiteConfig = {
  company_name: "MBison Technologies",
  short_name: "MBison",
  tagline: "Practical Business Software & Custom Automation",
  support_phone: "",
  whatsapp_number: "",
  support_email: "",
  address: "India",
};

export default function HubHomeClient({
  initialBootstrap,
}: {
  initialBootstrap?: HubBootstrap | null;
}) {
  const [site, setSite] = useState<SiteConfig>(
    initialBootstrap?.site ?? FALLBACK_SITE,
  );
  const [modules, setModules] = useState<HubModule[]>(
    initialBootstrap?.modules ?? [],
  );
  const [loading, setLoading] = useState(!initialBootstrap);

  // Inquiry Form
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [moduleSlug, setModuleSlug] = useState(
    initialBootstrap?.modules?.[0]?.slug ?? "mr-store-manager",
  );
  const [requestType, setRequestType] = useState<
    "demo" | "custom_software" | "pricing" | "callback" | "support"
  >("demo");
  const [preferredCallTime, setPreferredCallTime] = useState("");
  const [requirements, setRequirements] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [submitOk, setSubmitOk] = useState(false);
  const [submitErr, setSubmitErr] = useState("");

  useEffect(() => {
    if (initialBootstrap) return;
    apiFetch<HubBootstrap>("/public/bootstrap")
      .then((res) => {
        setSite(res.site);
        setModules(res.modules);
        if (res.modules.length > 0) {
          setModuleSlug(res.modules[0].slug);
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [initialBootstrap]);

  const selectModuleForInquiry = (
    slug: string,
    type: "demo" | "custom_software" = "demo",
  ) => {
    setModuleSlug(slug);
    setRequestType(slug === "custom-software" ? "custom_software" : type);
    setSubmitOk(false);
    document
      .getElementById("request-form")
      ?.scrollIntoView({ behavior: "smooth" });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitErr("");
    setSubmitOk(false);
    setSubmitting(true);
    try {
      await apiFetch("/public/inquiries", {
        method: "POST",
        body: JSON.stringify({
          name,
          phone,
          email,
          company_name: companyName,
          module_slug: moduleSlug,
          request_type: requestType,
          requirements,
          preferred_call_time: preferredCallTime,
          source_url:
            typeof window !== "undefined" ? window.location.href : "",
        }),
      });
      setSubmitOk(true);
      setName("");
      setPhone("");
      setEmail("");
      setCompanyName("");
      setPreferredCallTime("");
      setRequirements("");
    } catch (err: unknown) {
      setSubmitErr(
        err instanceof Error ? err.message : "Could not submit request",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const waDigits = cleanDigits(site.whatsapp_number);
  const liveModules = modules.filter((m) => m.status === "live" && m.app_url);

  return (
    <div className="min-h-screen flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 min-h-16 py-2 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/icons/logo.png"
              alt={site.company_name}
              className="w-10 h-10 rounded-xl object-contain shrink-0"
            />
            <div className="min-w-0">
              <div className="font-extrabold text-slate-900 truncate">
                {site.company_name}
              </div>
              <div className="text-xs text-slate-500 truncate hidden sm:block">
                {site.tagline}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {site.support_phone && (
              <a
                href={`tel:${site.support_phone}`}
                className="hidden md:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-100 whitespace-nowrap"
              >
                <Phone className="w-3.5 h-3.5" />
                {site.support_phone}
              </a>
            )}
            {waDigits && (
              <a
                href={`https://wa.me/${waDigits}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold whitespace-nowrap"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">WhatsApp</span>
              </a>
            )}
            <a
              href="#request-form"
              className="px-3 sm:px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold whitespace-nowrap"
            >
              <span className="sm:hidden">Request Demo</span>
              <span className="hidden sm:inline">Request Custom / Demo</span>
            </a>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="bg-slate-900 text-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-20 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          <div className="lg:col-span-7 space-y-5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/20 border border-blue-400/30 text-blue-200 text-xs font-bold">
              <Sparkles className="w-3.5 h-3.5" />
              {site.company_name} Suite
            </div>
            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-tight">
              Simple, Reliable Software Built for Factories &amp; Growing Businesses
            </h1>
            <p className="text-slate-300 text-base sm:text-lg max-w-2xl">
              Start immediately with <strong>MR Store Manager</strong> for factory godowns, QR issues &amp; CA MIS, or <strong>Mbison HR &amp; Attendance</strong> for biometric punches, shifts, leave &amp; payroll.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              {liveModules.map((mod, idx) => (
                <a
                  key={mod.slug}
                  href={mod.app_url}
                  target="_blank"
                  rel="noreferrer"
                  className={`inline-flex items-center gap-2 px-5 py-3 rounded-xl font-bold text-sm ${
                    idx === 0
                      ? "bg-blue-600 hover:bg-blue-500 text-white"
                      : "bg-indigo-600 hover:bg-indigo-500 text-white"
                  }`}
                >
                  Launch {mod.name}
                  <ArrowRight className="w-4 h-4" />
                </a>
              ))}
              <a
                href="#request-form"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-sm border border-white/20"
              >
                <Wrench className="w-4 h-4" />
                Need Customization? Request a Call
              </a>
            </div>
          </div>

          <div className="lg:col-span-5 bg-slate-800/80 border border-slate-700 rounded-2xl p-6 space-y-3">
            <div className="text-xs font-bold uppercase tracking-wider text-blue-300">
              How We Work With You
            </div>
            <ul className="space-y-2.5 text-sm text-slate-200">
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
                <span>Ready-to-use installable PWAs (works on mobile &amp; PC, online or offline)</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
                <span>Custom reports, approvals, ERP workflows &amp; integrations tailored on request</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
                <span>Direct phone/WhatsApp onboarding &amp; dedicated support</span>
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* Dynamic Modules Grid */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-14 w-full">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
          <div>
            <h2 className="text-2xl font-extrabold text-slate-900">
              Our Products &amp; Upcoming Modules
            </h2>
            <p className="text-sm text-slate-500 mt-1">
              Each module runs as its own fast, isolated app under {site.company_name}.
            </p>
          </div>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Loading modules...
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {modules.map((m) => (
              <div
                key={m.slug}
                className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 flex flex-col justify-between gap-5 shadow-sm"
              >
                <div className="space-y-2 min-w-0">
                  <div className="flex items-start sm:items-center justify-between gap-2">
                    <h3 className="text-lg font-extrabold text-slate-900 break-words">
                      {m.name}
                    </h3>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-xs font-bold uppercase shrink-0 ${
                        m.status === "live"
                          ? "bg-emerald-100 text-emerald-800"
                          : m.status === "beta"
                            ? "bg-blue-100 text-blue-800"
                            : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {m.status.replace("_", " ")}
                    </span>
                  </div>
                  <div className="text-xs font-bold text-blue-600">
                    {m.tagline}
                  </div>
                  <p className="text-sm text-slate-600 leading-relaxed break-words">
                    {m.description}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
                  {m.app_url && m.status === "live" && (
                    <a
                      href={m.app_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold"
                    >
                      Open App
                      <ArrowRight className="w-3.5 h-3.5" />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      selectModuleForInquiry(
                        m.slug,
                        m.slug === "custom-software" ? "custom_software" : "demo",
                      )
                    }
                    className="px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-800 text-xs font-bold"
                  >
                    {m.status === "live" && m.app_url
                      ? "Request Demo / Custom Feature"
                      : "Request Early Access / Callback"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Request / Custom Build Form */}
      <section
        id="request-form"
        className="bg-white border-t border-slate-200 py-12 sm:py-14"
      >
        <div className="max-w-3xl mx-auto px-4 sm:px-6">
          <div className="mb-8 text-center">
            <h2 className="text-2xl font-extrabold text-slate-900">
              Request a Demo, Custom Module, or Callback
            </h2>
            <p className="text-sm text-slate-500 mt-1">
              Tell us what you need — our team at {site.company_name} will call you back.
            </p>
          </div>

          {submitOk && (
            <div className="mb-6 p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm font-semibold">
              Thank you! Your request has been saved. Our team will contact you shortly.
            </div>
          )}
          {submitErr && (
            <div className="mb-6 p-4 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-sm font-semibold">
              {submitErr}
            </div>
          )}

          <form
            onSubmit={handleSubmit}
            className="bg-slate-50 border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  Your Name *
                </label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ramesh Kumar"
                  className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-base sm:text-sm bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  Phone / WhatsApp Number *
                </label>
                <input
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-base sm:text-sm bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  Company / Factory Name
                </label>
                <input
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="Optional"
                  className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-base sm:text-sm bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  Email
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Optional"
                  className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-base sm:text-sm bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  Product / Module
                </label>
                <select
                  value={moduleSlug}
                  onChange={(e) => setModuleSlug(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-base sm:text-sm bg-white"
                >
                  {modules.map((m) => (
                    <option key={m.slug} value={m.slug}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  What do you need?
                </label>
                <select
                  value={requestType}
                  onChange={(e) =>
                    setRequestType(
                      e.target.value as
                        | "demo"
                        | "custom_software"
                        | "pricing"
                        | "callback"
                        | "support",
                    )
                  }
                  className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-base sm:text-sm bg-white"
                >
                  <option value="demo">Product Demo</option>
                  <option value="custom_software">Custom Feature / Software</option>
                  <option value="pricing">Pricing &amp; Plans</option>
                  <option value="callback">Call Me Back</option>
                  <option value="support">Support</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">
                Preferred Call Time (optional)
              </label>
              <input
                value={preferredCallTime}
                onChange={(e) => setPreferredCallTime(e.target.value)}
                placeholder="e.g. Today 4 PM - 6 PM"
                className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-base sm:text-sm bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">
                Describe Your Requirement / Customization
              </label>
              <textarea
                rows={4}
                value={requirements}
                onChange={(e) => setRequirements(e.target.value)}
                placeholder="Tell us what workflow, customization, number of users/godowns, or software you need..."
                className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-base sm:text-sm bg-white"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm disabled:opacity-50"
            >
              {submitting ? "Submitting..." : "Submit Request"}
            </button>
          </form>
        </div>
      </section>

      {/* Footer */}
      <footer className="mt-auto bg-slate-950 text-slate-400 text-xs">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="font-bold text-white flex items-center gap-2">
              <img
                src="/icons/logo.png"
                alt={site.company_name}
                className="w-5 h-5 rounded object-contain shrink-0"
              />
              {site.company_name}
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1.5">
              {site.support_phone && (
                <a href={`tel:${site.support_phone}`} className="hover:text-white flex items-center gap-1">
                  <Phone className="w-3.5 h-3.5 shrink-0" /> {site.support_phone}
                </a>
              )}
              {site.support_email && (
                <a href={`mailto:${site.support_email}`} className="hover:text-white flex items-center gap-1 break-all">
                  <Mail className="w-3.5 h-3.5 shrink-0" /> {site.support_email}
                </a>
              )}
              {site.address && <span>{site.address}</span>}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <Link href="/privacy" className="hover:text-white">
              Privacy Policy
            </Link>
            <Link href="/terms" className="hover:text-white">
              Terms
            </Link>
            <Link href="/admin" className="hover:text-white">
              Team Admin
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}