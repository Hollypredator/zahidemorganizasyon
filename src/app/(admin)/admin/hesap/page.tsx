"use client";

import { useEffect, useState } from "react";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { ConfirmDialog } from "@/components/admin/Modal";
import { useToast } from "@/components/admin/Toast";

interface Admin {
  id: string;
  email: string;
  name: string | null;
  createdAt: string;
}

const inputCls = "w-full px-4 py-2.5 rounded-xl bg-white/50 border border-white/30 focus:border-primary focus:outline-none text-sm";

export default function AdminHesapPage() {
  const toast = useToast();
  const [me, setMe] = useState("");
  const [admins, setAdmins] = useState<Admin[]>([]);
  const [pw, setPw] = useState({ current: "", next: "", again: "" });
  const [newAdmin, setNewAdmin] = useState({ name: "", email: "", password: "" });
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const res = await fetch("/api/admin/hesap");
    if (res.ok) {
      const data = await res.json();
      setMe(data.me);
      setAdmins(data.admins);
    }
  };
  useEffect(() => { load(); }, []);

  const call = async (method: string, body: unknown, ok: string) => {
    setBusy(true);
    try {
      const res = await fetch("/api/admin/hesap", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await res.json().catch(() => ({}));
      if (res.ok) { toast(ok, "success"); return true; }
      toast(data.error || "İşlem başarısız", "error");
    } catch { toast("Bağlantı hatası", "error"); } finally { setBusy(false); }
    return false;
  };

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pw.next !== pw.again) { toast("Yeni şifreler aynı değil", "error"); return; }
    if (await call("PUT", { currentPassword: pw.current, newPassword: pw.next }, "Şifreniz değiştirildi")) setPw({ current: "", next: "", again: "" });
  };

  const addAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (await call("POST", newAdmin, "Yönetici eklendi")) { setNewAdmin({ name: "", email: "", password: "" }); load(); }
  };

  const removeAdmin = async () => {
    if (!deleteId) return;
    if (await call("DELETE", { id: deleteId }, "Yönetici silindi")) load();
    setDeleteId(null);
  };

  return (
    <AdminLayout>
      <div className="mb-8">
        <h1 className="text-2xl font-headline font-bold text-foreground">Hesap &amp; Yöneticiler</h1>
        <p className="text-sm text-muted mt-1">Şifrenizi değiştirin ve panele erişebilecek kişileri yönetin</p>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <form onSubmit={changePassword} className="glass-card p-6 space-y-4">
          <h2 className="font-semibold text-foreground">Şifre Değiştir</h2>
          <div>
            <label className="block text-sm font-medium text-foreground/80 mb-1">Mevcut Şifre</label>
            <input type="password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} required autoComplete="current-password" className={inputCls} />
          </div>
          <div>
            <label className="block text-sm font-medium text-foreground/80 mb-1">Yeni Şifre</label>
            <input type="password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} required autoComplete="new-password" className={inputCls} />
            <p className="text-xs text-muted mt-1">En az 10 karakter, en az bir harf ve bir rakam.</p>
          </div>
          <div>
            <label className="block text-sm font-medium text-foreground/80 mb-1">Yeni Şifre (Tekrar)</label>
            <input type="password" value={pw.again} onChange={(e) => setPw({ ...pw, again: e.target.value })} required autoComplete="new-password" className={inputCls} />
          </div>
          <button type="submit" disabled={busy} className="bg-primary text-white px-6 py-2.5 rounded-full text-sm font-semibold hover:bg-primary-dark transition-colors disabled:opacity-60">Şifreyi Değiştir</button>
        </form>

        <div className="space-y-6">
          <div className="glass-card overflow-hidden">
            <div className="p-4 border-b border-white/10 font-semibold text-foreground">Yöneticiler</div>
            <ul>
              {admins.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-3 p-4 border-b border-white/5 last:border-0">
                  <div className="min-w-0">
                    <div className="font-medium text-sm truncate">{a.name || a.email}{a.id === me && <span className="ml-2 text-xs text-primary">(siz)</span>}</div>
                    <div className="text-xs text-muted truncate">{a.email}</div>
                  </div>
                  {a.id !== me && admins.length > 1 && (
                    <button onClick={() => setDeleteId(a.id)} className="text-red-400 text-xs hover:underline shrink-0">Sil</button>
                  )}
                </li>
              ))}
            </ul>
          </div>

          <form onSubmit={addAdmin} className="glass-card p-6 space-y-4">
            <h2 className="font-semibold text-foreground">Yeni Yönetici Ekle</h2>
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-foreground/80 mb-1">Ad</label>
                <input type="text" value={newAdmin.name} onChange={(e) => setNewAdmin({ ...newAdmin, name: e.target.value })} className={inputCls} />
              </div>
              <div>
                <label className="block text-sm font-medium text-foreground/80 mb-1">E-posta *</label>
                <input type="email" value={newAdmin.email} onChange={(e) => setNewAdmin({ ...newAdmin, email: e.target.value })} required className={inputCls} />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-foreground/80 mb-1">Geçici Şifre *</label>
              <input type="password" value={newAdmin.password} onChange={(e) => setNewAdmin({ ...newAdmin, password: e.target.value })} required autoComplete="new-password" className={inputCls} />
              <p className="text-xs text-muted mt-1">En az 10 karakter, en az bir harf ve bir rakam. Kişi girişten sonra şifresini değiştirebilir.</p>
            </div>
            <button type="submit" disabled={busy} className="bg-primary text-white px-6 py-2.5 rounded-full text-sm font-semibold hover:bg-primary-dark transition-colors disabled:opacity-60">Yönetici Ekle</button>
          </form>
        </div>
      </div>

      <ConfirmDialog
        open={!!deleteId}
        onConfirm={removeAdmin}
        onCancel={() => setDeleteId(null)}
        title="Yöneticiyi Sil"
        message="Bu kişi artık panele giriş yapamayacak."
        confirmText="Sil"
      />
    </AdminLayout>
  );
}
