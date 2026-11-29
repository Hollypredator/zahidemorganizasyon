import { NextRequest, NextResponse } from "next/server";
import { revalidateSiteData } from "@/lib/site-data";
import { prisma } from "@/lib/prisma";
import { requireAdmin, badRequest, logActivity, validateSettings } from "@/lib/admin-utils";

export async function GET() {
  const g = await requireAdmin();
  if ("error" in g) return g.error;

  const settings = await prisma.siteSetting.findMany();
  const map: Record<string, string> = {};
  settings.forEach((s) => { map[s.key] = s.value; });
  return NextResponse.json(map);
}

export async function PUT(req: NextRequest) {
  const g = await requireAdmin();
  if ("error" in g) return g.error;

  const body = await req.json();
  if (!body || typeof body !== "object" || Array.isArray(body)) return badRequest("Geçersiz istek");

  // Sadece bilinen ayar anahtarlari kabul edilir; degerler dogrulanir.
  const { clean, errors } = validateSettings(body as Record<string, unknown>);
  if (errors.length > 0) return badRequest(errors[0], { errors });

  const results: Record<string, string> = {};
  const changed: string[] = [];
  const current = new Map((await prisma.siteSetting.findMany()).map((s) => [s.key, s.value]));
  for (const [key, value] of Object.entries(clean)) {
    if (current.get(key) !== value) changed.push(key);
    const setting = await prisma.siteSetting.upsert({
      where: { key },
      update: { value },
      create: { key, value },
    });
    results[setting.key] = setting.value;
  }

  if (changed.length > 0) await logActivity(g.session, "güncelledi", "Ayarlar", null, changed.join(", "));
  revalidateSiteData();
  return NextResponse.json(results);
}
