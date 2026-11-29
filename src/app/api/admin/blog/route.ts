import { NextRequest, NextResponse } from "next/server";
import { revalidateSiteData } from "@/lib/site-data";
import { prisma } from "@/lib/prisma";
import { slugifyTr } from "@/lib/slugify";
import { requireAdmin, badRequest, logActivity, validateSlug, recordRedirect } from "@/lib/admin-utils";

export async function GET() {
  const g = await requireAdmin();
  if ("error" in g) return g.error;
  // Cop kutusundakiler de doner (deletedAt dolu); panel ayri listeler.
  const posts = await prisma.blogPost.findMany({ orderBy: { createdAt: "desc" } });
  return NextResponse.json(posts);
}

export async function POST(req: NextRequest) {
  const g = await requireAdmin();
  if ("error" in g) return g.error;
  const data = await req.json();

  const title = typeof data.title === "string" ? data.title.trim() : "";
  if (!title) return badRequest("Yazı başlığı boş olamaz");
  if (title.length > 200) return badRequest("Yazı başlığı en fazla 200 karakter olabilir");
  const slug = (typeof data.slug === "string" && data.slug.trim()) ? data.slug.trim() : slugifyTr(title);
  const slugErr = validateSlug(slug);
  if (slugErr) return badRequest(slugErr);
  if (await prisma.blogPost.findUnique({ where: { slug } })) {
    return badRequest("Bu sayfa adresi başka bir yazıda kullanılıyor (çöp kutusunda olabilir)");
  }

  const post = await prisma.blogPost.create({
    data: {
      title,
      slug,
      content: data.content || "",
      excerpt: data.excerpt || null,
      category: data.category || null,
      categoryId: data.categoryId || null,
      image: data.image || null,
      author: data.author || "Zahidem Organizasyon",
      published: data.published || false,
      seoTitle: data.seoTitle || null,
      seoDescription: data.seoDescription || null,
      focusKeyword: data.focusKeyword || null,
      tags: data.tags || null,
    },
  });
  await logActivity(g.session, "oluşturdu", "Blog yazısı", post.id, title);
  revalidateSiteData();
  return NextResponse.json(post);
}

export async function PUT(req: NextRequest) {
  const g = await requireAdmin();
  if ("error" in g) return g.error;
  const { id, restore, ...data } = await req.json();
  const existing = typeof id === "string" ? await prisma.blogPost.findUnique({ where: { id } }) : null;
  if (!existing) return badRequest("Yazı bulunamadı");

  if (restore) {
    const post = await prisma.blogPost.update({ where: { id }, data: { deletedAt: null } });
    await logActivity(g.session, "geri yükledi", "Blog yazısı", id, existing.title);
    revalidateSiteData();
    return NextResponse.json(post);
  }

  if (data.title !== undefined && !String(data.title).trim()) return badRequest("Yazı başlığı boş olamaz");

  let slugChanged = false;
  if (data.slug !== undefined && data.slug !== existing.slug) {
    const slugErr = validateSlug(data.slug);
    if (slugErr) return badRequest(slugErr);
    if (await prisma.blogPost.findUnique({ where: { slug: data.slug } })) {
      return badRequest("Bu sayfa adresi başka bir yazıda kullanılıyor (çöp kutusunda olabilir)");
    }
    slugChanged = true;
  }

  const post = await prisma.blogPost.update({
    where: { id },
    data: {
      title: data.title,
      slug: data.slug,
      content: data.content,
      excerpt: data.excerpt,
      category: data.category,
      categoryId: data.categoryId,
      image: data.image,
      author: data.author,
      published: data.published,
      seoTitle: data.seoTitle,
      seoDescription: data.seoDescription,
      focusKeyword: data.focusKeyword,
      tags: data.tags,
    },
  });
  if (slugChanged) {
    await recordRedirect(`/blog/${existing.slug}`, `/blog/${post.slug}`);
    await logActivity(g.session, "sayfa adresini değiştirdi", "Blog yazısı", id, `${existing.slug} → ${post.slug} (eski adres yönlendirildi)`);
  } else {
    await logActivity(g.session, "güncelledi", "Blog yazısı", id, post.title);
  }
  revalidateSiteData();
  return NextResponse.json(post);
}

export async function DELETE(req: NextRequest) {
  const g = await requireAdmin();
  if ("error" in g) return g.error;
  const { id, permanent } = await req.json();
  const existing = typeof id === "string" ? await prisma.blogPost.findUnique({ where: { id } }) : null;
  if (!existing) return badRequest("Yazı bulunamadı");

  if (permanent) {
    if (!existing.deletedAt) return badRequest("Kalıcı silmek için önce yazıyı çöp kutusuna taşıyın");
    await prisma.blogPost.delete({ where: { id } });
    await prisma.redirect.deleteMany({ where: { OR: [{ fromPath: `/blog/${existing.slug}` }, { toPath: `/blog/${existing.slug}` }] } });
    await logActivity(g.session, "kalıcı olarak sildi", "Blog yazısı", id, existing.title);
    revalidateSiteData();
    return NextResponse.json({ success: true });
  }

  await prisma.blogPost.update({ where: { id }, data: { deletedAt: new Date() } });
  await logActivity(g.session, "çöp kutusuna taşıdı", "Blog yazısı", id, existing.title);
  revalidateSiteData();
  return NextResponse.json({ success: true, trashed: true });
}
