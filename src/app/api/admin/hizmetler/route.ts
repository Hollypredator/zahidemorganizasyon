import { NextRequest, NextResponse } from "next/server";
import { revalidateSiteData } from "@/lib/site-data";
import { prisma } from "@/lib/prisma";
import { slugifyTr } from "@/lib/slugify";
import { requireAdmin, badRequest, logActivity, validateSlug, recordRedirect } from "@/lib/admin-utils";

export async function GET() {
  const g = await requireAdmin();
  if ("error" in g) return g.error;
  // Cop kutusundakiler de doner (deletedAt dolu); panel ayri listeler.
  const services = await prisma.service.findMany({ orderBy: { order: "asc" } });
  return NextResponse.json(services);
}

export async function POST(req: NextRequest) {
  const g = await requireAdmin();
  if ("error" in g) return g.error;

  const data = await req.json();
  const title = typeof data.title === "string" ? data.title.trim() : "";
  if (!title) return badRequest("Hizmet adı boş olamaz");
  if (title.length > 150) return badRequest("Hizmet adı en fazla 150 karakter olabilir");
  const description = typeof data.description === "string" ? data.description.trim() : "";
  if (!description) return badRequest("Kısa açıklama boş olamaz");

  const slug = (typeof data.slug === "string" && data.slug.trim()) ? data.slug.trim() : slugifyTr(title);
  const slugErr = validateSlug(slug);
  if (slugErr) return badRequest(slugErr);
  if (await prisma.service.findUnique({ where: { slug } })) {
    return badRequest("Bu sayfa adresi başka bir hizmette kullanılıyor (çöp kutusunda olabilir)");
  }

  const service = await prisma.service.create({
    data: {
      title,
      slug,
      description,
      longDescription: data.longDescription || "",
      icon: data.icon || "Ring",
      image: data.image || null,
      order: Number.isFinite(Number(data.order)) ? Number(data.order) : 0,
      isActive: data.isActive !== false,
    },
  });
  await logActivity(g.session, "oluşturdu", "Hizmet", service.id, title);
  revalidateSiteData();
  return NextResponse.json(service);
}

export async function PUT(req: NextRequest) {
  const g = await requireAdmin();
  if ("error" in g) return g.error;

  const { id, restore, ...data } = await req.json();
  const existing = typeof id === "string" ? await prisma.service.findUnique({ where: { id } }) : null;
  if (!existing) return badRequest("Hizmet bulunamadı");

  if (restore) {
    const service = await prisma.service.update({ where: { id }, data: { deletedAt: null } });
    await logActivity(g.session, "geri yükledi", "Hizmet", id, existing.title);
    revalidateSiteData();
    return NextResponse.json(service);
  }

  if (data.title !== undefined && !String(data.title).trim()) return badRequest("Hizmet adı boş olamaz");
  if (data.description !== undefined && !String(data.description).trim()) return badRequest("Kısa açıklama boş olamaz");

  let slugChanged = false;
  if (data.slug !== undefined && data.slug !== existing.slug) {
    const slugErr = validateSlug(data.slug);
    if (slugErr) return badRequest(slugErr);
    if (await prisma.service.findUnique({ where: { slug: data.slug } })) {
      return badRequest("Bu sayfa adresi başka bir hizmette kullanılıyor (çöp kutusunda olabilir)");
    }
    slugChanged = true;
  }

  const service = await prisma.service.update({
    where: { id },
    data: {
      title: data.title,
      slug: data.slug,
      description: data.description,
      longDescription: data.longDescription,
      icon: data.icon,
      image: data.image,
      order: data.order,
      isActive: data.isActive,
    },
  });
  if (slugChanged) {
    await recordRedirect(`/hizmetler/${existing.slug}`, `/hizmetler/${service.slug}`);
    await logActivity(g.session, "sayfa adresini değiştirdi", "Hizmet", id, `${existing.slug} → ${service.slug} (eski adres yönlendirildi)`);
  } else {
    await logActivity(g.session, "güncelledi", "Hizmet", id, service.title);
  }
  revalidateSiteData();
  return NextResponse.json(service);
}

export async function DELETE(req: NextRequest) {
  const g = await requireAdmin();
  if ("error" in g) return g.error;

  const { id, permanent } = await req.json();
  const existing = typeof id === "string" ? await prisma.service.findUnique({ where: { id } }) : null;
  if (!existing) return badRequest("Hizmet bulunamadı");

  if (permanent) {
    if (!existing.deletedAt) return badRequest("Kalıcı silmek için önce hizmeti çöp kutusuna taşıyın");
    await prisma.service.delete({ where: { id } });
    await prisma.redirect.deleteMany({ where: { OR: [{ fromPath: `/hizmetler/${existing.slug}` }, { toPath: `/hizmetler/${existing.slug}` }] } });
    await logActivity(g.session, "kalıcı olarak sildi", "Hizmet", id, existing.title);
    revalidateSiteData();
    return NextResponse.json({ success: true });
  }

  const remaining = await prisma.service.count({ where: { deletedAt: null, id: { not: id } } });
  if (remaining === 0) return badRequest("Sitede en az bir hizmet kalmalı, son hizmet silinemez");

  await prisma.service.update({ where: { id }, data: { deletedAt: new Date() } });
  await logActivity(g.session, "çöp kutusuna taşıdı", "Hizmet", id, existing.title);
  revalidateSiteData();
  return NextResponse.json({ success: true, trashed: true });
}
