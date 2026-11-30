"use client";

import { useEffect, useRef, useState } from "react";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { Modal, ConfirmDialog } from "@/components/admin/Modal";
import { ImageUpload } from "@/components/admin/ImageUpload";
import { AdminEditor } from "@/components/admin/AdminEditor";
import { useToast } from "@/components/admin/Toast";
import { SeoAnalyzer } from "@/components/admin/SeoAnalyzer";

interface Post {
  id: string;
  title: string;
  slug: string;
  content: string;
  excerpt: string | null;
  category: string | null;
  image: string | null;
  author: string;
  published: boolean;
  seoTitle: string | null;
  seoDescription: string | null;
  focusKeyword: string | null;
  tags: string | null;
  createdAt: string;
  deletedAt: string | null;
}

interface Category {
  id: string;
  name: string;
  slug: string;
}

const emptyPost: Omit<Post, "id" | "createdAt" | "deletedAt"> = {
  title: "",
  slug: "",
  content: "",
  excerpt: "",
  category: null,
  image: null,
  author: "Zahidem Organizasyon",
  published: false,
  seoTitle: "",
  seoDescription: "",
  focusKeyword: "",
  tags: "",
};

function wordCount(html: string): number {
  const text = html.replace(/<[^>]*>/g, " ").trim();
  return text ? text.split(/\s+/).length : 0;
}

function counterColor(len: number, min: number, max: number): string {
  if (len === 0) return "text-muted";
  if (len < min || len > max) return "text-red-400";
  return "text-green-500";
}

function turkishSlug(text: string): string {
  return text.toLowerCase().replace(/ı/g, "i").replace(/ğ/g, "g").replace(/ü/g, "u").replace(/ş/g, "s").replace(/ö/g, "o").replace(/ç/g, "c").replace(/İ/g, "i").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export default function AdminBlogPage() {
  const [posts, setPosts] = useState<Post[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Post | null>(null);
  const [form, setForm] = useState(emptyPost);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "published" | "draft" | "trash">("all");
  const [permanentId, setPermanentId] = useState<string | null>(null);
  const toast = useToast();
  const [editorKey, setEditorKey] = useState(0);
  const [draft, setDraft] = useState<{ form: typeof emptyPost; savedAt: number } | null>(null);
  const initialRef = useRef(JSON.stringify(emptyPost));

  // Taslak: yazarken tarayicida otomatik saklanir, kapanirsa/yenilenirse geri yuklenebilir.
  const draftKey = (id?: string | null) => `zahidem-blog-taslak:${id ?? "yeni"}`;
  const dirty = modalOpen && JSON.stringify(form) !== initialRef.current;

  const fetchData = async () => {
    try {
      const [postsRes, catsRes] = await Promise.all([fetch("/api/admin/blog"), fetch("/api/admin/kategoriler")]);
      if (postsRes.ok) setPosts(await postsRes.json());
      if (catsRes.ok) setCategories(await catsRes.json());
    } catch {} finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, []);

  useEffect(() => {
    if (!modalOpen || JSON.stringify(form) === initialRef.current) return;
    const t = setTimeout(() => {
      try { localStorage.setItem(draftKey(editing?.id), JSON.stringify({ form, savedAt: Date.now() })); } catch {}
    }, 800);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form, modalOpen]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const loadDraft = (id: string | null, initial: typeof emptyPost) => {
    initialRef.current = JSON.stringify(initial);
    try {
      const raw = localStorage.getItem(draftKey(id));
      const parsed = raw ? JSON.parse(raw) : null;
      setDraft(parsed && JSON.stringify(parsed.form) !== initialRef.current ? parsed : null);
    } catch { setDraft(null); }
    setEditorKey((k) => k + 1);
  };

  const closeModal = () => {
    if (dirty && !window.confirm("Kaydedilmemiş değişiklikler var. Kapatırsanız yazdıklarınız taslak olarak saklanır, yazıyı tekrar açtığınızda geri yükleyebilirsiniz. Kapatılsın mı?")) return;
    setModalOpen(false);
  };

  const openNew = () => { setEditing(null); setForm(emptyPost); loadDraft(null, emptyPost); setModalOpen(true); };
  const openEdit = (p: Post) => {
    setEditing(p);
    const f = { title: p.title, slug: p.slug, content: p.content, excerpt: p.excerpt || "", category: p.category, image: p.image, author: p.author, published: p.published, seoTitle: p.seoTitle || "", seoDescription: p.seoDescription || "", focusKeyword: p.focusKeyword || "", tags: p.tags || "" };
    setForm(f);
    loadDraft(p.id, f);
    setModalOpen(true);
  };

  const handleTitleChange = (title: string) => {
    setForm((f) => ({ ...f, title, slug: f.slug === turkishSlug(f.title) || !f.slug ? turkishSlug(title) : f.slug, excerpt: !f.excerpt ? title.slice(0, 150) : f.excerpt }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const url = "/api/admin/blog";
      const method = editing ? "PUT" : "POST";
      const body = editing ? { id: editing.id, ...form } : form;
      const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (res.ok) { toast(editing ? "Yazı güncellendi" : "Yazı eklendi", "success"); try { localStorage.removeItem(draftKey(editing?.id)); } catch {} setDraft(null); setModalOpen(false); fetchData(); }
      else toast((await res.json().catch(() => ({}))).error || "Hata oluştu", "error");
    } catch { toast("Bağlantı hatası", "error"); }
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    try {
      const res = await fetch("/api/admin/blog", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: deleteId }) });
      if (res.ok) { toast("Yazı çöp kutusuna taşındı", "success"); fetchData(); } else toast((await res.json().catch(() => ({}))).error || "Silinemedi", "error");
    } catch { toast("Bağlantı hatası", "error"); } finally { setDeleteId(null); }
  };

  const handleRestore = async (id: string) => {
    const res = await fetch("/api/admin/blog", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, restore: true }) });
    if (res.ok) { toast("Yazı geri yüklendi", "success"); fetchData(); } else toast((await res.json().catch(() => ({}))).error || "Geri yüklenemedi", "error");
  };

  const handlePermanent = async () => {
    if (!permanentId) return;
    const res = await fetch("/api/admin/blog", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: permanentId, permanent: true }) });
    if (res.ok) { toast("Yazı kalıcı olarak silindi", "success"); fetchData(); } else toast((await res.json().catch(() => ({}))).error || "Silinemedi", "error");
    setPermanentId(null);
  };

  const togglePublish = async (p: Post) => {
    try {
      await fetch("/api/admin/blog", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: p.id, title: p.title, slug: p.slug, content: p.content, excerpt: p.excerpt, category: p.category, image: p.image, author: p.author, published: !p.published, seoTitle: p.seoTitle, seoDescription: p.seoDescription, focusKeyword: p.focusKeyword, tags: p.tags }) });
      fetchData(); toast(p.published ? "Taslağa alındı" : "Yayınlandı", "success");
    } catch {}
  };

  const filtered = posts.filter((p) => {
    const matchSearch = p.title.toLowerCase().includes(search.toLowerCase());
    if (filter === "trash") return !!p.deletedAt && matchSearch;
    if (p.deletedAt) return false;
    const matchFilter = filter === "all" || (filter === "published" && p.published) || (filter === "draft" && !p.published);
    return matchSearch && matchFilter;
  });

  return (
    <AdminLayout>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl font-headline font-bold text-foreground">Blog Yazıları</h1>
          <p className="text-sm text-muted mt-1">Blog yazılarını yönetin</p>
        </div>
        <button onClick={openNew} className="bg-primary text-white px-5 py-2.5 rounded-full text-sm font-semibold hover:bg-primary-dark transition-colors flex items-center gap-2 justify-center">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
          Yeni Yazı
        </button>
      </div>

      <div className="flex flex-col sm:flex-row gap-3 mb-4">
        <input type="text" placeholder="Yazı ara..." value={search} onChange={(e) => setSearch(e.target.value)} className="w-full sm:w-64 px-4 py-2.5 rounded-xl bg-white/50 border border-white/30 focus:border-primary focus:outline-none text-sm" />
        <div className="flex gap-2">
          {(["all", "published", "draft", "trash"] as const).map((f) => (
            <button key={f} onClick={() => setFilter(f)} className={`px-4 py-2 rounded-full text-xs font-medium transition-colors ${filter === f ? "bg-primary text-white" : "bg-white/10 text-muted hover:text-foreground"}`}>
              {f === "all" ? "Tümü" : f === "published" ? "Yayında" : f === "draft" ? "Taslak" : `Çöp Kutusu${posts.filter((x) => x.deletedAt).length ? ` (${posts.filter((x) => x.deletedAt).length})` : ""}`}
            </button>
          ))}
        </div>
      </div>

      <div className="glass-card overflow-hidden">
        {loading ? <div className="p-8 text-center text-muted">Yükleniyor...</div> : filtered.length === 0 ? (
          <div className="p-8 text-center text-muted">{search ? "Sonuç bulunamadı" : filter === "trash" ? "Çöp kutusu boş." : "Henüz blog yazısı yok."}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-white/10">
                  <th className="text-left p-4 font-medium text-muted">Başlık</th>
                  <th className="text-left p-4 font-medium text-muted hidden md:table-cell">Kategori</th>
                  <th className="text-left p-4 font-medium text-muted hidden sm:table-cell">Tarih</th>
                  <th className="text-left p-4 font-medium text-muted">Durum</th>
                  <th className="text-right p-4 font-medium text-muted">İşlem</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((p) => (
                  <tr key={p.id} className="border-b border-white/5 hover:bg-white/5">
                    <td className="p-4">
                      <div className="font-medium">{p.title}</div>
                      <div className="text-xs text-muted">{p.slug}</div>
                      {p.focusKeyword && (
                        <div className="text-xs text-primary mt-1">{p.focusKeyword}</div>
                      )}
                    </td>
                    <td className="p-4 hidden md:table-cell text-muted text-xs">{p.category || "—"}</td>
                    <td className="p-4 hidden sm:table-cell text-muted text-xs">{new Date(p.createdAt).toLocaleDateString("tr-TR")}</td>
                    <td className="p-4">
                      <button onClick={() => togglePublish(p)} className={`text-xs px-3 py-1 rounded-full transition-colors ${p.published ? "bg-green-500/20 text-green-500" : "bg-gray-500/20 text-gray-400"}`}>
                        {p.published ? "Yayında" : "Taslak"}
                      </button>
                    </td>
                    <td className="p-4 text-right">
                      <div className="flex items-center gap-2 justify-end">
                        {p.deletedAt ? (
                          <>
                            <button onClick={() => handleRestore(p.id)} className="text-primary text-xs hover:underline">Geri Yükle</button>
                            <button onClick={() => setPermanentId(p.id)} className="text-red-400 text-xs hover:underline">Kalıcı Sil</button>
                          </>
                        ) : (
                          <>
                            <button onClick={() => openEdit(p)} className="text-primary text-xs hover:underline">Düzenle</button>
                            <button onClick={() => setDeleteId(p.id)} className="text-red-400 text-xs hover:underline">Sil</button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal open={modalOpen} onClose={closeModal} title={editing ? "Yazı Düzenle" : "Yeni Blog Yazısı"} size="xl">
        <form onSubmit={handleSubmit} className="space-y-5">
          {draft && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300/50 bg-amber-50/60 px-4 py-3 text-sm text-amber-800">
              <span>Kaydedilmemiş bir taslak bulundu ({new Date(draft.savedAt).toLocaleString("tr-TR")}).</span>
              <span className="flex gap-3">
                <button type="button" className="font-semibold hover:underline" onClick={() => { setForm(draft.form); setEditorKey((k) => k + 1); setDraft(null); toast("Taslak geri yüklendi", "success"); }}>Geri Yükle</button>
                <button type="button" className="text-amber-700/70 hover:underline" onClick={() => { try { localStorage.removeItem(draftKey(editing?.id)); } catch {} setDraft(null); }}>Sil</button>
              </span>
            </div>
          )}
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-foreground/80 mb-1">Başlık *</label>
              <input type="text" value={form.title} onChange={(e) => handleTitleChange(e.target.value)} required className="w-full px-4 py-2.5 rounded-xl bg-white/50 border border-white/30 focus:border-primary focus:outline-none text-sm" />
            </div>
            <div>
              <label className="block text-sm font-medium text-foreground/80 mb-1">Sayfa Adresi (slug)</label>
              <input type="text" value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} className="w-full px-4 py-2.5 rounded-xl bg-white/50 border border-white/30 focus:border-primary focus:outline-none text-sm" />
              {form.slug && <p className="text-xs text-muted mt-1 truncate">zahidemorganizasyon.com/blog/{form.slug}</p>}
              {editing && form.slug !== editing.slug && (
                <p className="mt-1 text-xs text-amber-600">Sayfa adresi değişiyor. Eski adres (/blog/{editing.slug}) otomatik olarak yenisine yönlendirilecek, Google bağlantıları bozulmaz.</p>
              )}
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-foreground/80 mb-1">Kategori</label>
              <select value={form.category || ""} onChange={(e) => setForm({ ...form, category: e.target.value || null })} className="w-full px-4 py-2.5 rounded-xl bg-white/50 border border-white/30 focus:border-primary focus:outline-none text-sm">
                <option value="">Kategori yok</option>
                {categories.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-foreground/80 mb-1">Yazar</label>
              <input type="text" value={form.author} onChange={(e) => setForm({ ...form, author: e.target.value })} className="w-full px-4 py-2.5 rounded-xl bg-white/50 border border-white/30 focus:border-primary focus:outline-none text-sm" />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground/80 mb-1">Özet</label>
            <textarea value={form.excerpt || ""} onChange={(e) => setForm({ ...form, excerpt: e.target.value })} rows={2} className="w-full px-4 py-2.5 rounded-xl bg-white/50 border border-white/30 focus:border-primary focus:outline-none text-sm resize-none" placeholder="Yazının kısa özeti (ilk 150 karakter otomatik)" />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-sm font-medium text-foreground/80">İçerik *</label>
              <span className={`text-xs ${wordCount(form.content) < 300 ? "text-amber-500" : "text-green-500"}`}>
                {wordCount(form.content)} kelime {wordCount(form.content) < 300 && "(SEO için en az 300 önerilir)"}
              </span>
            </div>
            <AdminEditor key={editorKey} content={form.content} onChange={(html) => setForm({ ...form, content: html })} placeholder="Blog yazısının içeriğini yazın..." />
          </div>

          <ImageUpload value={form.image || ""} onChange={(url) => setForm({ ...form, image: url })} folder="blog" label="Kapak Görseli" />

          <div className="border-t border-white/10 pt-4">
            <h3 className="text-sm font-medium text-foreground/80 mb-3">SEO Ayarları</h3>
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs text-muted">SEO Başlık (Meta Title)</label>
                  <span className={`text-xs ${counterColor((form.seoTitle || "").length, 30, 60)}`}>{(form.seoTitle || "").length}/60</span>
                </div>
                <input type="text" value={form.seoTitle || ""} onChange={(e) => setForm({ ...form, seoTitle: e.target.value })} className="w-full px-4 py-2 rounded-xl bg-white/50 border border-white/30 focus:border-primary focus:outline-none text-sm" placeholder="Arama motoru başlığı" />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs text-muted">SEO Açıklama (Meta Description)</label>
                  <span className={`text-xs ${counterColor((form.seoDescription || "").length, 70, 155)}`}>{(form.seoDescription || "").length}/155</span>
                </div>
                <input type="text" value={form.seoDescription || ""} onChange={(e) => setForm({ ...form, seoDescription: e.target.value })} className="w-full px-4 py-2 rounded-xl bg-white/50 border border-white/30 focus:border-primary focus:outline-none text-sm" placeholder="Meta açıklama" />
              </div>
              <div>
                <label className="block text-xs text-muted mb-1">Focus Keyword (Odak Anahtar Kelime)</label>
                <input type="text" value={form.focusKeyword || ""} onChange={(e) => setForm({ ...form, focusKeyword: e.target.value })} className="w-full px-4 py-2 rounded-xl bg-white/50 border border-white/30 focus:border-primary focus:outline-none text-sm" placeholder="örn. sultanbeyli düğün organizasyonu" />
              </div>
              <div>
                <label className="block text-xs text-muted mb-1">Etiketler (virgülle ayırın)</label>
                <input type="text" value={form.tags || ""} onChange={(e) => setForm({ ...form, tags: e.target.value })} className="w-full px-4 py-2 rounded-xl bg-white/50 border border-white/30 focus:border-primary focus:outline-none text-sm" placeholder="sultanbeyli, düğün, organizasyon" />
              </div>
            </div>
          </div>

          <SeoAnalyzer
            title={form.title}
            slug={form.slug}
            content={form.content}
            excerpt={form.excerpt || ""}
            seoTitle={form.seoTitle || ""}
            seoDescription={form.seoDescription || ""}
            focusKeyword={form.focusKeyword || ""}
            hasImage={!!form.image}
          />

          <div className="flex items-center gap-4">
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={form.published} onChange={(e) => setForm({ ...form, published: e.target.checked })} className="w-4 h-4 rounded" />
              <span className="text-sm text-foreground/80">Hemen Yayınla</span>
            </label>
          </div>

          <div className="flex gap-3 justify-end pt-4 border-t border-white/10">
            <button type="button" onClick={closeModal} className="px-5 py-2.5 rounded-full text-sm text-muted hover:text-foreground hover:bg-white/10 transition-colors">İptal</button>
            <button type="submit" className="bg-primary text-white px-6 py-2.5 rounded-full text-sm font-semibold hover:bg-primary-dark transition-colors">{editing ? "Güncelle" : "Yayınla"}</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog open={!!deleteId} onConfirm={handleDelete} onCancel={() => setDeleteId(null)} title="Yazıyı Çöp Kutusuna Taşı" message="Yazı sitede görünmez olur. Çöp Kutusu sekmesinden istediğiniz zaman geri yükleyebilirsiniz." confirmText="Çöp Kutusuna Taşı" />
      <ConfirmDialog open={!!permanentId} onConfirm={handlePermanent} onCancel={() => setPermanentId(null)} title="Kalıcı Olarak Sil" message="Bu yazı tamamen silinecek. Bu işlem geri alınamaz." confirmText="Kalıcı Sil" />
    </AdminLayout>
  );
}
