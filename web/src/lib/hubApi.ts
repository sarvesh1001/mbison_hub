export interface SiteConfig {
    company_name: string;
    short_name: string;
    tagline: string;
    support_phone: string;
    whatsapp_number: string;
    support_email: string;
    address: string;
  }
  
  export interface HubModule {
    slug: string;
    name: string;
    tagline: string;
    description: string;
    status: "live" | "beta" | "coming_soon" | "hidden";
    app_url?: string;
    display_order: number;
  }
  
  export interface HubBootstrap {
    site: SiteConfig;
    modules: HubModule[];
  }
  
  export interface HubInquiry {
    id: string;
    name: string;
    phone: string;
    email?: string;
    company_name?: string;
    module_slug: string;
    request_type: "demo" | "custom_software" | "pricing" | "callback" | "support";
    requirements: string;
    preferred_call_time?: string;
    status: "new" | "contacted" | "in_progress" | "converted" | "closed";
    admin_notes: string;
    contacted_at?: string;
    source_url?: string;
    created_at: string;
    updated_at: string;
  }
  
  interface Envelope<T> {
    success: boolean;
    data?: T;
    error?: { code: string; message: string };
  }
  
  export async function apiFetch<T>(
    path: string,
    opts: RequestInit & { token?: string } = {},
  ): Promise<T> {
    const headers: Record<string, string> = {
      Accept: "application/json",
      ...(opts.body ? { "Content-Type": "application/json" } : {}),
      ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}),
    };
  
    const res = await fetch(`/api/v1${path}`, {
      ...opts,
      headers,
      cache: "no-store",
    });
  
    const json = (await res.json()) as Envelope<T>;
    if (!res.ok || !json.success || json.data === undefined) {
      throw new Error(json.error?.message || `Request failed (${res.status})`);
    }
    return json.data;
  }
  
  export function cleanDigits(phone: string): string {
    return phone.replace(/[^0-9]/g, "");
  }