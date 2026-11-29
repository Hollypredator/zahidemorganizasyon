import { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { getActiveServices, getServiceBySlug, getGalleryItems, findRedirect } from "@/lib/site-data";
import { siteConfig, priorityDistricts, services as fallbackServices } from "@/lib/data";
import { getServiceSeo } from "@/lib/seo";
import { slugifyTr } from "@/lib/slugify";
import { GlassCard } from "@/components/ui/GlassCard";
import { FluidShapes } from "@/components/ui/FluidShapes";
import { Breadcrumbs } from "@/components/seo/Breadcrumbs";
import { ServiceSchema, FaqSchema } from "@/components/seo/SchemaJsonLd";

export async function generateStaticParams() {
  const db = await getActiveServices();
  if (db.length > 0) return db.map((s) => ({ slug: s.slug }));
  return fallbackServices.map((s) => ({ slug: s.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  let title = "", description = "";
  const s = await getServiceBySlug(slug);
  if (s) { title = s.title; description = s.description; }
  if (!title) { const s = fallbackServices.find((x) => x.slug === slug); if (s) { title = s.title; description = s.description; } }
  if (!title) return { title: "Sayfa Bulunamadı" };
  const seo = getServiceSeo(slug, title, description);
  return {
    title: seo.seoTitle,
    description: seo.seoDescription,
    keywords: seo.keywords,
    alternates: { canonical: `/hizmetler/${slug}` },
    openGraph: { title: seo.seoTitle, description: seo.seoDescription, type: "website" },
  };
}

export default async function HizmetDetayPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;

  const dbService = await getServiceBySlug(slug);

  // Veritabani doluysa tek dogruluk kaynagi odur: panelde silinen/cop kutusundaki
  // bir hizmet, data.ts yedeginden tekrar yayinlanmaz.
  const dbHasData = (await getActiveServices()).length > 0;
  const fallback = dbHasData ? undefined : fallbackServices.find((s) => s.slug === slug);
  const service = dbService || fallback;
  if (!service) {
    const to = await findRedirect(`/hizmetler/${slug}`);
    if (to) permanentRedirect(to);
    notFound();
  }

  const title = service.title;
  const description = service.description;
  const seo = getServiceSeo(slug, title, description);
  const h1 = seo.h1;
  const longDescription = "longDescription" in service ? (service as any).longDescription : undefined;

  // Gallery photos are managed in the admin panel (/admin/galeri) and tagged by
  // category there, rather than the frozen Service.gallery snapshot — this way
  // reassigning a photo's category in the admin actually changes what shows here.
  let gallery: string[] = [];
  gallery = (await getGalleryItems()).filter((g) => g.category === title).map((g) => g.image);

  let otherServices: Array<{ id?: string; slug: string; title: string; description: string }> = [];
  if (dbService) {
    otherServices = (await getActiveServices()).filter((s) => s.id !== dbService.id).slice(0, 5);
  } else {
    otherServices = fallbackServices.filter((s) => s.slug !== slug).slice(0, 5);
  }

  const faqs = [
    {
      question: `İstanbul'da ${title.toLocaleLowerCase("tr")} fiyatları ne kadar?`,
      answer: `Fiyatlar tercih edilen konsept büyüklüğüne, malzeme detaylarına (canlı/yapay çiçek, arka fon, masa sandalye adeti vb.) ve mekan türüne göre belirlenir. Sultanbeyli ve tüm ilçelerde ücretsiz keşif yaparak net fiyat teklifi sunuyoruz. Telefonda ön fiyat için: +90 531 663 29 30.`,
    },
    {
      question: `${title} kurulum ve nakliyesi fiyata dahil mi?`,
      answer: `Evet. Ekibimiz etkinlikten en az 3 saat önce adrese gelerek anahtar teslim kurulumu tamamlar, etkinlik bitiminde tüm dekoru eksiksiz toplar. İstanbul Anadolu Yakası'nda ek nakliye ücreti talep edilmez.`,
    },
    {
      question: `Rezervasyon için ne kadar önceden iletişime geçmeliyim?`,
      answer: `Hafta sonları ve yaz aylarındaki yoğunluk nedeniyle en az 2-3 hafta öncesinden iletişime geçmenizi öneririz. Müsaitlik durumuna göre aynı hafta veya aynı gün kurulum desteği de sağlıyoruz.`,
    },
    {
      question: `Evde veya açık alanda kurulum yapıyor musunuz?`,
      answer: `Evet. Daire salonları, site bahçeleri, teraslar, kır bahçeleri ve davet salonları dahil her mekana uygun ölçülerde konsept kurulumu yapıyoruz.`,
    },
  ];

  return (
    <div className="relative pt-32 pb-16 min-h-screen">
      <FluidShapes />
      <ServiceSchema title={title} description={description} slug={slug} />
      <FaqSchema questions={faqs} />
      <div className="relative max-w-7xl mx-auto px-6">
        <Breadcrumbs items={[
          { name: "Ana Sayfa", url: "/" },
          { name: "Hizmetlerimiz", url: "/hizmetler" },
          { name: title, url: `/hizmetler/${slug}` },
        ]} />
        <div className="mb-8">
          <Link href="/hizmetler" className="text-sm text-muted hover:text-primary transition-colors flex items-center gap-1">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M19 12H5" /><path d="M12 19l-7-7 7-7" /></svg>
            Hizmetlere Dön
          </Link>
        </div>

        <div className="grid md:grid-cols-3 gap-10 mb-20">
          <div className="md:col-span-2">
            <h1 className="text-4xl md:text-5xl font-headline font-bold text-foreground mb-6">{h1}</h1>
            <div className="prose prose-lg max-w-none text-muted leading-relaxed space-y-4">
              <p className="text-xl text-foreground/80 font-medium">{seo.seoDescription}</p>
              {longDescription && <p>{longDescription}</p>}
              <p>Zahidem Organizasyon olarak, {title.toLocaleLowerCase("tr")} hizmetimizde kaliteyi, müşteri memnuniyetini ve hayal ettiğiniz organizasyonu gerçeğe dönüştürmeyi ön planda tutuyoruz. Sultanbeyli merkezli ekibimiz İstanbul&apos;un 38 ilçesinde kurulum yapar; telefonda ön fiyat, ücretsiz keşifte net fiyat veriyoruz.</p>
              <h2 className="text-2xl font-headline font-bold text-foreground pt-4">Fiyat ve Rezervasyon</h2>
              <p>Fiyat; konsept büyüklüğü, mekan tipi (ev, salon, açık hava) ve ilçeye göre değişir. Net fiyat için tek yapmanız gereken aramak veya WhatsApp&apos;tan yazmak — aynı gün dönüş yapıyoruz. Yoğun dönemlerde (Mayıs–Eylül) en az 2–3 hafta önceden rezervasyon öneririz.</p>
            </div>
          </div>

          <div>
            <GlassCard className="p-6 sticky top-28">
              <h3 className="font-headline font-bold text-lg mb-4">Hemen Teklif Alın</h3>
              <div className="space-y-4">
                <a href={`tel:${siteConfig.phone}`} className="flex items-center gap-3 text-sm hover:text-primary transition-colors">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-primary shrink-0"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" /></svg>
                  {siteConfig.phone}
                </a>
                <a href={`mailto:${siteConfig.email}`} className="flex items-center gap-3 text-sm hover:text-primary transition-colors">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-primary shrink-0"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" /><polyline points="22,6 12,13 2,6" /></svg>
                  {siteConfig.email}
                </a>
                <a href="https://wa.me/905316632930" className="w-full bg-primary text-white px-4 py-3 rounded-full text-sm font-semibold hover:bg-primary-dark transition-colors text-center block">WhatsApp&apos;tan Yaz</a>
              </div>
            </GlassCard>
          </div>
        </div>

        {gallery.length > 0 && (
          <div className="mb-16">
            <h2 className="text-2xl font-headline font-bold text-foreground mb-8">{title} Galerisi</h2>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {gallery.map((url, i) => (
                <a key={i} href={url} target="_blank" rel="noopener noreferrer" className="group relative aspect-[4/3] rounded-xl overflow-hidden glass-card !p-0">
                  <Image src={url} alt={`${title} ${i + 1}`} fill sizes="(max-width: 768px) 50vw, 25vw" className="object-cover group-hover:scale-110 transition-transform duration-500" unoptimized />
                </a>
              ))}
            </div>
          </div>
        )}

        <div className="mb-16">
          <h2 className="text-2xl font-headline font-bold text-foreground mb-6">Sıkça Sorulan Sorular</h2>
          <div className="space-y-3">
            {faqs.map((f, i) => (
              <details key={i} className="glass-card !p-0 group">
                <summary className="px-6 py-4 font-medium cursor-pointer list-none flex items-center justify-between">
                  <span>{f.question}</span>
                  <svg className="w-5 h-5 text-primary transition-transform group-open:rotate-180" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M6 9l6 6 6-6" /></svg>
                </summary>
                <div className="px-6 pb-4 text-sm text-muted leading-relaxed">
                  {f.answer}
                </div>
              </details>
            ))}
          </div>
        </div>

        <div className="mb-16">
          <h2 className="text-2xl font-headline font-bold text-foreground mb-8">Hizmet Bölgelerimiz</h2>
          <div className="flex flex-wrap gap-2">
            {priorityDistricts.map((d) => (
              <Link key={d} href={`/hizmetler/${slug}/${slugifyTr(d)}`} className="glass-card !px-3 !py-1.5 text-xs text-muted hover:text-primary transition-colors">
                {d}
              </Link>
            ))}
          </div>
        </div>

        {otherServices.length > 0 && (
          <div>
            <h2 className="text-2xl font-headline font-bold text-foreground mb-8">Diğer Hizmetlerimiz</h2>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
              {otherServices.map((s) => (
                <Link key={s.slug} href={`/hizmetler/${s.slug}`}>
                  <GlassCard className="p-4 text-center h-full">
                    <div className="text-sm font-medium">{s.title}</div>
                    <div className="text-xs text-muted mt-1">{s.description.slice(0, 40)}...</div>
                  </GlassCard>
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
