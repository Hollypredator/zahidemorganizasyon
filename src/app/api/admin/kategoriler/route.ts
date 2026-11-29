import { NextRequest, NextResponse } from "next/server";
import { revalidateSiteData } from "@/lib/site-data";
import { prisma } from "@/lib/prisma";
import { slugifyTr } from "@/lib/slugify";
import { requireAdmin, badRequest, logActivity } from "@/lib/admin-utils";

const COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export async function GET() {
  const g = await requireAdmin();
  if ("error" in g) return g.error;
  const categories = await prisma.category.findMany({ orderBy: { name: "asc" } });
  return NextResponse.json(categories);
}

export async function POST(req: NextRequest) {
  const g = await requireAdmin();
  if ("error" in g) return g.error;
  const data = await req.json();
  const name = typeof data.name === "string" ? data.name.trim() : "";
  if (!name) return badRequest("Kategori adı boş olamaz");
  if (name.length > 60) return badRequest("Kategori adı en fazla 60 karakter olabilir");
  const slug = slugifyTr(name);
  if (!slug) return badRequest("Kategori adı geçerli karakter içermiyor");
  if (data.color && !COLOR_RE.test(data.color)) return badRequest("Renk #RRGGBB biçiminde olmalı");
  if (await prisma.category.findFirst({ where: { OR: [{ name }, { slug }] } })) {
    return badRequest("Bu isimde bir kategori zaten var");
  }
  const category = await prisma.category.create({ data: { name, slug, color: data.color || "#C4957A" } });
  await logActivity(g.session, "oluşturdu", "Kategori", category.id, name);
  revalidateSiteData();
  return NextResponse.json(category);
}

export async function PUT(req: NextRequest) {
  const g = await requireAdmin();
  if ("error" in g) return g.error;
  const { id, ...data } = await req.json();
  const existing = typeof id === "string" ? await prisma.category.findUnique({ where: { id } }) : null;
  if (!existing) return badRequest("Kategori bulunamadı");

  const update: { name?: string; slug?: string; color?: string } = {};
  if (data.name !== undefined) {
    const name = String(data.name).trim();
    if (!name) return badRequest("Kategori adı boş olamaz");
    if (name.length > 60) return badRequest("Kategori adı en fazla 60 karakter olabilir");
    const slug = slugifyTr(name);
    if (await prisma.category.findFirst({ where: { OR: [{ name }, { slug }], NOT: { id } } })) {
      return badRequest("Bu isimde bir kategori zaten var");
    }
    update.name = name;
    update.slug = slug;
  }
  if (data.color !== undefined) {
    if (!COLOR_RE.test(data.color)) return badRequest("Renk #RRGGBB biçiminde olmalı");
    update.color = data.color;
  }
  const category = await prisma.category.update({ where: { id }, data: update });
  await logActivity(g.session, "güncelledi", "Kategori", id, category.name);
  revalidateSiteData();
  return NextResponse.json(category);
}

export async function DELETE(req: NextRequest) {
  const g = await requireAdmin();
  if ("error" in g) return g.error;
  const { id } = await req.json();
  const existing = typeof id === "string" ? await prisma.category.findUnique({ where: { id } }) : null;
  if (!existing) return badRequest("Kategori bulunamadı");

  // Cop kutusundaki yazilar geri yuklenebilecegi icin onlar da sayilir.
  const used = await prisma.blogPost.count({ where: { categoryId: id } });
  if (used > 0) {
    return NextResponse.json(
      { error: `Bu kategoride ${used} yazı var, silinemez. Önce yazıları başka kategoriye taşıyın.` },
      { status: 409 }
    );
  }
  await prisma.category.delete({ where: { id } });
  await logActivity(g.session, "sildi", "Kategori", id, existing.name);
  revalidateSiteData();
  return NextResponse.json({ success: true });
}
