import { NextRequest, NextResponse } from "next/server";
import { revalidateSiteData } from "@/lib/site-data";
import { prisma } from "@/lib/prisma";
import { requireAdmin, badRequest, logActivity } from "@/lib/admin-utils";

export async function GET() {
  const g = await requireAdmin();
  if ("error" in g) return g.error;
  const items = await prisma.galleryItem.findMany({ orderBy: { order: "asc" } });
  return NextResponse.json(items);
}

export async function POST(req: NextRequest) {
  const g = await requireAdmin();
  if ("error" in g) return g.error;
  const data = await req.json();
  if (typeof data.image !== "string" || !/^https?:\/\//.test(data.image)) return badRequest("Geçerli bir görsel gerekli");
  const item = await prisma.galleryItem.create({
    data: { image: data.image, caption: data.caption || null, category: data.category || null, order: data.order || 0 },
  });
  await logActivity(g.session, "ekledi", "Galeri", item.id, item.caption || item.category || null);
  revalidateSiteData();
  return NextResponse.json(item);
}

export async function PUT(req: NextRequest) {
  const g = await requireAdmin();
  if ("error" in g) return g.error;
  const { id, ...data } = await req.json();
  if (typeof id !== "string" || !(await prisma.galleryItem.findUnique({ where: { id } }))) return badRequest("Görsel bulunamadı");
  const item = await prisma.galleryItem.update({ where: { id }, data });
  await logActivity(g.session, "güncelledi", "Galeri", id, item.caption || item.category || null);
  revalidateSiteData();
  return NextResponse.json(item);
}

export async function DELETE(req: NextRequest) {
  const g = await requireAdmin();
  if ("error" in g) return g.error;
  const { id } = await req.json();
  const existing = typeof id === "string" ? await prisma.galleryItem.findUnique({ where: { id } }) : null;
  if (!existing) return badRequest("Görsel bulunamadı");
  await prisma.galleryItem.delete({ where: { id } });
  await logActivity(g.session, "sildi", "Galeri", id, `${existing.category ?? ""} ${existing.caption ?? ""}`.trim());
  revalidateSiteData();
  return NextResponse.json({ success: true });
}
