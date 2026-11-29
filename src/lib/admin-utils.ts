import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";

// ---------- oturum ----------

export type AdminSession = { id: string; email: string; name: string | null };

export async function requireAdmin(): Promise<{ session: AdminSession } | { error: NextResponse }> {
  const session = await auth();
  if (!session) return { error: NextResponse.json({ error: "Oturum gerekli" }, { status: 401 }) };
  return { session };
}

export const badRequest = (message: string, extra?: Record<string, unknown>) =>
  NextResponse.json({ error: message, ...extra }, { status: 400 });

// ---------- islem gecmisi ----------

// Hata olursa asıl islemi bozmaz.
export async function logActivity(
  session: AdminSession | null,
  action: string,
  entity: string,
  entityId?: string | null,
  details?: string | null
) {
  try {
    await prisma.activityLog.create({
      data: {
        action,
        entity,
        entityId: entityId ?? null,
        details: details ? details.slice(0, 500) : null,
        adminEmail: session?.email ?? null,
      },
    });
  } catch (err) {
    console.error("[activity-log]", err);
  }
}

// ---------- slug ----------

export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function validateSlug(slug: unknown): string | null {
  if (typeof slug !== "string" || !slug.trim()) return "Sayfa adresi (slug) boş olamaz";
  if (slug.length > 120) return "Sayfa adresi çok uzun (en fazla 120 karakter)";
  if (!SLUG_RE.test(slug)) return "Sayfa adresi yalnızca küçük harf, rakam ve tire içerebilir (ör. dogum-gunu)";
  return null;
}

// ---------- ayarlar ----------

const URL_KEYS = ["mapsUrl", "instagram", "facebook", "youtube", "logo", "favicon"];

export const ALLOWED_SETTING_KEYS = [
  "siteName", "siteDescription", "phone", "email", "address", "whatsapp",
  ...URL_KEYS,
  "seoTitle", "seoDescription", "googleAnalytics",
  "customHeadCode", "customBodyCode", "customHeadEnabled", "customBodyEnabled",
];

export function validateCustomCode(code: string, label: string): string | null {
  if (code.length > 30000) return `${label}: kod çok uzun (en fazla 30.000 karakter)`;
  if (/<\s*(html|head|body)\b/i.test(code) || /<\/\s*(html|head|body)\s*>/i.test(code)) {
    return `${label}: <html>, <head> veya <body> etiketi eklemeyin, yalnızca ölçüm kodunu yapıştırın`;
  }
  for (const tag of ["script", "noscript", "style"]) {
    const open = (code.match(new RegExp(`<\\s*${tag}\\b`, "gi")) || []).length;
    const close = (code.match(new RegExp(`<\\s*/\\s*${tag}\\s*>`, "gi")) || []).length;
    if (open !== close) return `${label}: <${tag}> etiketi kapatılmamış ya da fazladan kapatılmış. Kodu eksiksiz kopyaladığınızdan emin olun`;
  }
  const withoutKnown = code
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<script\b[\s\S]*?<\/script\s*>/gi, "")
    .replace(/<noscript\b[\s\S]*?<\/noscript\s*>/gi, "")
    .replace(/<style\b[\s\S]*?<\/style\s*>/gi, "")
    .replace(/<(meta|link)\b[^>]*>/gi, "");
  if (withoutKnown.trim()) {
    return `${label}: yalnızca <script>, <noscript>, <style>, <meta> ve <link> etiketleri desteklenir`;
  }
  return null;
}

export function validateSettings(input: Record<string, unknown>): { clean: Record<string, string>; errors: string[] } {
  const clean: Record<string, string> = {};
  const errors: string[] = [];
  for (const [key, raw] of Object.entries(input)) {
    if (!ALLOWED_SETTING_KEYS.includes(key)) continue;
    const value = typeof raw === "string" ? raw.trim() : raw == null ? "" : String(raw);
    clean[key] = value;
  }
  const s = clean;
  if ("siteName" in s && !s.siteName) errors.push("Site adı boş bırakılamaz");
  if (s.siteName && s.siteName.length > 100) errors.push("Site adı en fazla 100 karakter olabilir");
  if (s.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.email)) errors.push("E-posta adresi geçerli değil");
  for (const k of ["phone", "whatsapp"]) {
    if (s[k]) {
      const digits = s[k].replace(/\D/g, "");
      if (!/^[\d\s+()-]+$/.test(s[k]) || digits.length < 10 || digits.length > 15) {
        errors.push(`${k === "phone" ? "Telefon" : "WhatsApp"} numarası geçerli değil (10-15 rakam)`);
      }
    }
  }
  for (const k of URL_KEYS) {
    if (s[k] && !/^https?:\/\//i.test(s[k])) errors.push(`${k} alanı http:// veya https:// ile başlamalıdır`);
  }
  if (s.googleAnalytics && !/^(G|GT|AW|GTM)-[A-Za-z0-9]+$/.test(s.googleAnalytics)) {
    errors.push("Google kimliği geçerli değil (örn. G-XXXXXXXXXX)");
  }
  if (s.seoTitle && s.seoTitle.length > 120) errors.push("SEO başlığı en fazla 120 karakter olabilir");
  if (s.seoDescription && s.seoDescription.length > 320) errors.push("SEO açıklaması en fazla 320 karakter olabilir");
  for (const [k, label] of [["customHeadCode", "Head kodu"], ["customBodyCode", "Body kodu"]] as const) {
    if (s[k]) {
      const err = validateCustomCode(s[k], label);
      if (err) errors.push(err);
    }
  }
  for (const k of ["customHeadEnabled", "customBodyEnabled"]) {
    if (k in s && s[k] !== "0" && s[k] !== "1") s[k] = "1";
  }
  return { clean, errors };
}

// ---------- yonlendirme ----------

// Sayfa adresi degisince eski adresi yenisine yonlendirir; zincir ve dongu olusturmaz.
export async function recordRedirect(fromPath: string, toPath: string) {
  if (fromPath === toPath) return;
  await prisma.redirect.deleteMany({ where: { fromPath: toPath } }); // yeni adres eskiden yonlendirmeydiyse kaldir
  await prisma.redirect.updateMany({ where: { toPath: fromPath }, data: { toPath } }); // zincirleri kisalt
  await prisma.redirect.upsert({
    where: { fromPath },
    update: { toPath },
    create: { fromPath, toPath },
  });
}
