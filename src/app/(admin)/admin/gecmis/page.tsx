"use client";

import { useEffect, useState } from "react";
import { AdminLayout } from "@/components/admin/AdminLayout";

interface Log {
  id: string;
  action: string;
  entity: string;
  details: string | null;
  adminEmail: string | null;
  createdAt: string;
}

export default function AdminGecmisPage() {
  const [logs, setLogs] = useState<Log[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");

  useEffect(() => {
    fetch("/api/admin/gecmis")
      .then((r) => (r.ok ? r.json() : []))
      .then((d) => setLogs(Array.isArray(d) ? d : []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const filtered = logs.filter((l) => `${l.entity} ${l.action} ${l.details ?? ""} ${l.adminEmail ?? ""}`.toLowerCase().includes(q.toLowerCase()));

  return (
    <AdminLayout>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl font-headline font-bold text-foreground">İşlem Geçmişi</h1>
          <p className="text-sm text-muted mt-1">Panelde kim, ne zaman, neyi değiştirdi (son 300 işlem)</p>
        </div>
        <a href="/api/admin/yedek" className="bg-primary text-white px-5 py-2.5 rounded-full text-sm font-semibold hover:bg-primary-dark transition-colors text-center">
          Yedeği İndir (JSON)
        </a>
      </div>

      <input
        type="text"
        placeholder="Ara..."
        value={q}
        onChange={(e) => setQ(e.target.value)}
        className="w-full sm:w-64 mb-4 px-4 py-2.5 rounded-xl bg-white/50 border border-white/30 focus:border-primary focus:outline-none text-sm"
      />

      <div className="glass-card overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-muted">Yükleniyor...</div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center text-muted">{q ? "Sonuç bulunamadı" : "Henüz kayıtlı işlem yok."}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-white/10">
                  <th className="text-left p-4 font-medium text-muted">Tarih</th>
                  <th className="text-left p-4 font-medium text-muted">Kim</th>
                  <th className="text-left p-4 font-medium text-muted">İşlem</th>
                  <th className="text-left p-4 font-medium text-muted hidden md:table-cell">Ayrıntı</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((l) => (
                  <tr key={l.id} className="border-b border-white/5 hover:bg-white/5">
                    <td className="p-4 whitespace-nowrap text-xs text-muted">{new Date(l.createdAt).toLocaleString("tr-TR")}</td>
                    <td className="p-4 text-xs">{l.adminEmail || "—"}</td>
                    <td className="p-4">
                      <span className="font-medium">{l.entity}</span> <span className="text-muted">{l.action}</span>
                    </td>
                    <td className="p-4 hidden md:table-cell text-xs text-muted max-w-xs truncate">{l.details || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
