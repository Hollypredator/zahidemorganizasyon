import { prisma } from "@/lib/prisma";
import { requireAdmin, logActivity } from "@/lib/admin-utils";

// Tum icerigin JSON yedegi. Yonetici hesaplari (sifre karmalari) yedege girmez.
export async function GET() {
  const g = await requireAdmin();
  if ("error" in g) return g.error;

  const [services, posts, categories, gallery, settings, messages, redirects, activity] = await Promise.all([
    prisma.service.findMany({ orderBy: { order: "asc" } }),
    prisma.blogPost.findMany({ orderBy: { createdAt: "asc" } }),
    prisma.category.findMany(),
    prisma.galleryItem.findMany({ orderBy: { order: "asc" } }),
    prisma.siteSetting.findMany(),
    prisma.contactMessage.findMany({ orderBy: { createdAt: "asc" } }),
    prisma.redirect.findMany(),
    prisma.activityLog.findMany({ orderBy: { createdAt: "desc" }, take: 1000 }),
  ]);

  const backup = {
    app: "zahidemorganizasyon",
    version: 1,
    createdAt: new Date().toISOString(),
    counts: {
      services: services.length, blogPosts: posts.length, categories: categories.length,
      gallery: gallery.length, settings: settings.length, contactMessages: messages.length,
    },
    data: { services, blogPosts: posts, categories, galleryItems: gallery, siteSettings: settings, contactMessages: messages, redirects, activityLog: activity },
  };

  await logActivity(g.session, "yedek indirdi", "Yedek", null, `${services.length} hizmet, ${posts.length} yazı, ${gallery.length} görsel`);

  const date = new Date().toISOString().slice(0, 10);
  return new Response(JSON.stringify(backup, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="zahidem-yedek-${date}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
