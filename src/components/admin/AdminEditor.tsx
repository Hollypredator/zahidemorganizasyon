"use client";

import { useRef, useState } from "react";
import type { ReactNode } from "react";
import { useEditor, EditorContent } from "@tiptap/react";
import type { Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import TextAlign from "@tiptap/extension-text-align";
import Link from "@tiptap/extension-link";
import Image from "@tiptap/extension-image";
import Subscript from "@tiptap/extension-subscript";
import Superscript from "@tiptap/extension-superscript";
import Placeholder from "@tiptap/extension-placeholder";
import { useToast } from "@/components/admin/Toast";
import { compressImage } from "@/components/admin/ImageUpload";

interface AdminEditorProps {
  content: string;
  onChange: (html: string) => void;
  placeholder?: string;
  /** Görsellerin yükleneceği R2 klasörü */
  folder?: string;
}

const toolbarBtn = "p-2 rounded-lg hover:bg-white/10 transition-colors text-muted hover:text-foreground disabled:opacity-30";
const toolbarActive = "!text-primary !bg-primary/10";
const MAX_IMAGE_MB = 25;

// Tum arac cubugu dugmeleri type="button": aksi halde form icinde "gonder" gibi davranir.
function Btn({ title, active, onClick, children }: { title: string; active?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" title={title} aria-label={title} onClick={onClick} className={`${toolbarBtn} ${active ? toolbarActive : ""}`}>
      {children}
    </button>
  );
}

const Sep = () => <div className="w-px h-6 bg-white/10 mx-1" />;
const icon = (d: ReactNode) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{d}</svg>
);

function normalizeUrl(raw: string): string | null {
  const url = raw.trim();
  if (!url) return null;
  if (/^(javascript|data|vbscript):/i.test(url)) return null;
  if (/^(https?:\/\/|mailto:|tel:|\/|#)/i.test(url)) return url;
  return `https://${url}`;
}

export function AdminEditor({ content, onChange, placeholder = "İçeriği yazın...", folder = "blog" }: AdminEditorProps) {
  const toast = useToast();
  const editorRef = useRef<Editor | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [preview, setPreview] = useState(false);

  const uploadAndInsert = async (file: File) => {
    if (!file.type.startsWith("image/")) { toast("Yalnızca görsel dosyaları eklenebilir", "error"); return; }
    if (file.size > MAX_IMAGE_MB * 1024 * 1024) { toast(`Görsel en fazla ${MAX_IMAGE_MB} MB olabilir`, "error"); return; }
    setUploading(true);
    try {
      const fd = new FormData();
      // Sunucu istek govdesi siniri dusuk oldugu icin once tarayicida kucultulur (ImageUpload ile ayni yontem)
      fd.append("file", await compressImage(file), "upload.jpg");
      fd.append("folder", folder);
      const res = await fetch("/api/admin/upload", { method: "POST", body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.url) { toast(data.error || "Görsel yüklenemedi", "error"); return; }
      const alt = window.prompt("Görselin kısa açıklaması (alt metin, SEO ve erişilebilirlik için önemli):", "") ?? "";
      editorRef.current?.chain().focus().setImage({ src: data.url, alt: alt.trim() }).run();
      toast("Görsel eklendi", "success");
    } catch {
      toast("Bağlantı hatası", "error");
    } finally {
      setUploading(false);
    }
  };

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({ heading: { levels: [2, 3] } }),
      Underline,
      Subscript,
      Superscript,
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      Link.configure({ openOnClick: false, autolink: true }),
      Image.configure({ inline: false, allowBase64: false }),
      Placeholder.configure({ placeholder }),
    ],
    content,
    onUpdate: ({ editor }) => onChange(editor.getHTML()),
    onCreate: ({ editor }) => { editorRef.current = editor; },
    editorProps: {
      attributes: {
        class: "prose prose-sm max-w-none min-h-[260px] p-4 text-foreground focus:outline-none [&_h2]:text-xl [&_h2]:font-bold [&_h2]:mb-2 [&_h3]:text-lg [&_h3]:font-semibold [&_h3]:mb-2 [&_p]:mb-2 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:list-decimal [&_ol]:pl-6 [&_a]:text-primary [&_a]:underline [&_img]:rounded-lg [&_img]:max-w-full [&_blockquote]:border-l-4 [&_blockquote]:border-primary/40 [&_blockquote]:pl-4 [&_blockquote]:italic [&_hr]:my-4",
      },
      // Panoya kopyalanan / surukle-birak ile gelen gorselleri yukle (base64 gomulmesin)
      handlePaste: (_view, event) => {
        const file = Array.from(event.clipboardData?.files ?? []).find((f) => f.type.startsWith("image/"));
        if (!file) return false;
        event.preventDefault();
        uploadAndInsert(file);
        return true;
      },
      handleDrop: (_view, event) => {
        const file = Array.from((event as DragEvent).dataTransfer?.files ?? []).find((f) => f.type.startsWith("image/"));
        if (!file) return false;
        event.preventDefault();
        uploadAndInsert(file);
        return true;
      },
    },
  });

  if (!editor) return <div className="border border-white/20 rounded-xl bg-white/5 p-6 text-sm text-muted">Editör yükleniyor...</div>;

  const addLink = () => {
    const current = editor.getAttributes("link").href as string | undefined;
    const input = window.prompt("Link adresi (boş bırakırsanız link kaldırılır):", current || "https://");
    if (input === null) return;
    if (!input.trim() || input.trim() === "https://") { editor.chain().focus().extendMarkRange("link").unsetLink().run(); return; }
    const href = normalizeUrl(input);
    if (!href) { toast("Geçersiz link adresi", "error"); return; }
    editor.chain().focus().extendMarkRange("link").setLink({ href }).run();
  };

  const addImageByUrl = () => {
    const input = window.prompt("Görsel adresi (https://...):");
    const src = input ? normalizeUrl(input) : null;
    if (!src) return;
    const alt = window.prompt("Görselin kısa açıklaması (alt metin):", "") ?? "";
    editor.chain().focus().setImage({ src, alt: alt.trim() }).run();
  };

  // Sayfadaki SSS sorgusu <h3>soru</h3><p>cevap</p> bicimini bekler; ayni bicimde sablon ekler.
  const addFaq = () => {
    editor.chain().focus().insertContent("<h2>Sık Sorulan Sorular</h2><h3>Soru buraya?</h3><p>Cevap buraya.</p><h3>İkinci soru?</h3><p>İkinci cevap.</p>").run();
  };

  const text = editor.getText();
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  const minutes = Math.max(1, Math.round(words / 200));

  return (
    <div className="border border-white/20 rounded-xl overflow-hidden bg-white/5">
      <div className="flex flex-wrap items-center gap-1 p-2 border-b border-white/10 bg-white/5">
        <Btn title="Kalın" active={editor.isActive("bold")} onClick={() => editor.chain().focus().toggleBold().run()}>
          {icon(<><path d="M6 4h8a4 4 0 0 1 4 4 4 4 0 0 1-4 4H6z" /><path d="M6 12h9a4 4 0 0 1 4 4 4 4 0 0 1-4 4H6z" /></>)}
        </Btn>
        <Btn title="İtalik" active={editor.isActive("italic")} onClick={() => editor.chain().focus().toggleItalic().run()}>
          {icon(<><line x1="19" y1="4" x2="10" y2="4" /><line x1="14" y1="20" x2="5" y2="20" /><line x1="15" y1="4" x2="9" y2="20" /></>)}
        </Btn>
        <Btn title="Altı çizili" active={editor.isActive("underline")} onClick={() => editor.chain().focus().toggleUnderline().run()}>
          {icon(<><path d="M6 3v7a6 6 0 0 0 6 6 6 6 0 0 0 6-6V3" /><line x1="4" y1="21" x2="20" y2="21" /></>)}
        </Btn>

        <Sep />

        <Btn title="Başlık 2" active={editor.isActive("heading", { level: 2 })} onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}><span className="text-xs font-bold">H2</span></Btn>
        <Btn title="Başlık 3" active={editor.isActive("heading", { level: 3 })} onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}><span className="text-xs font-bold">H3</span></Btn>

        <Sep />

        <Btn title="Liste" active={editor.isActive("bulletList")} onClick={() => editor.chain().focus().toggleBulletList().run()}>
          {icon(<><line x1="8" y1="6" x2="21" y2="6" /><line x1="8" y1="12" x2="21" y2="12" /><line x1="8" y1="18" x2="21" y2="18" /><line x1="3" y1="6" x2="3.01" y2="6" /><line x1="3" y1="12" x2="3.01" y2="12" /><line x1="3" y1="18" x2="3.01" y2="18" /></>)}
        </Btn>
        <Btn title="Numaralı liste" active={editor.isActive("orderedList")} onClick={() => editor.chain().focus().toggleOrderedList().run()}>
          {icon(<><line x1="10" y1="6" x2="21" y2="6" /><line x1="10" y1="12" x2="21" y2="12" /><line x1="10" y1="18" x2="21" y2="18" /><path d="M4 6h1v4" /><path d="M4 10h2" /><path d="M6 18H4c0-1 2-2 2-3s-1-1.5-2-1" /></>)}
        </Btn>
        <Btn title="Alıntı" active={editor.isActive("blockquote")} onClick={() => editor.chain().focus().toggleBlockquote().run()}>
          {icon(<><path d="M3 21c3 0 7-1 7-8V5H3v8h4" /><path d="M14 21c3 0 7-1 7-8V5h-7v8h4" /></>)}
        </Btn>
        <Btn title="Ayırıcı çizgi" onClick={() => editor.chain().focus().setHorizontalRule().run()}>{icon(<line x1="3" y1="12" x2="21" y2="12" />)}</Btn>

        <Sep />

        <Btn title="Sola hizala" active={editor.isActive({ textAlign: "left" })} onClick={() => editor.chain().focus().setTextAlign("left").run()}>
          {icon(<><line x1="3" y1="6" x2="21" y2="6" /><line x1="3" y1="12" x2="15" y2="12" /><line x1="3" y1="18" x2="18" y2="18" /></>)}
        </Btn>
        <Btn title="Ortala" active={editor.isActive({ textAlign: "center" })} onClick={() => editor.chain().focus().setTextAlign("center").run()}>
          {icon(<><line x1="3" y1="6" x2="21" y2="6" /><line x1="6" y1="12" x2="18" y2="12" /><line x1="4" y1="18" x2="20" y2="18" /></>)}
        </Btn>
        <Btn title="Sağa hizala" active={editor.isActive({ textAlign: "right" })} onClick={() => editor.chain().focus().setTextAlign("right").run()}>
          {icon(<><line x1="3" y1="6" x2="21" y2="6" /><line x1="9" y1="12" x2="21" y2="12" /><line x1="6" y1="18" x2="21" y2="18" /></>)}
        </Btn>

        <Sep />

        <Btn title="Link ekle / düzenle / kaldır" active={editor.isActive("link")} onClick={addLink}>
          {icon(<><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" /><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" /></>)}
        </Btn>
        <Btn title={uploading ? "Görsel yükleniyor..." : "Bilgisayardan görsel yükle (yapıştır veya sürükle-bırak da çalışır)"} onClick={() => !uploading && fileRef.current?.click()}>
          {icon(<><rect x="3" y="3" width="18" height="18" rx="2" ry="2" /><circle cx="8.5" cy="8.5" r="1.5" /><polyline points="21 15 16 10 5 21" /></>)}
        </Btn>
        <Btn title="Adresle görsel ekle" onClick={addImageByUrl}><span className="text-[10px] font-bold">URL</span></Btn>
        <Btn title="Sık Sorulan Sorular bloğu ekle (Google'da zengin sonuç için)" onClick={addFaq}><span className="text-[10px] font-bold">SSS</span></Btn>
        <Btn title="Biçimlendirmeyi temizle" onClick={() => editor.chain().focus().clearNodes().unsetAllMarks().run()}>
          {icon(<><path d="M4 7V4h16v3" /><path d="M9 20h6" /><path d="M12 4v16" /><line x1="3" y1="3" x2="21" y2="21" /></>)}
        </Btn>

        <Sep />

        <Btn title="Geri al" onClick={() => editor.chain().focus().undo().run()}>{icon(<><polyline points="1 4 1 10 7 10" /><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10" /></>)}</Btn>
        <Btn title="İleri al" onClick={() => editor.chain().focus().redo().run()}>{icon(<><polyline points="23 4 23 10 17 10" /><path d="M20.49 15a9 9 0 1 1-2.13-9.36L23 10" /></>)}</Btn>

        <div className="ml-auto flex items-center gap-1 text-xs">
          <button type="button" onClick={() => setPreview(false)} className={`px-3 py-1.5 rounded-full ${!preview ? "bg-primary text-white" : "text-muted hover:text-foreground"}`}>Yaz</button>
          <button type="button" onClick={() => setPreview(true)} className={`px-3 py-1.5 rounded-full ${preview ? "bg-primary text-white" : "text-muted hover:text-foreground"}`}>Önizleme</button>
        </div>
      </div>

      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) uploadAndInsert(f);
        }}
      />

      <div className={preview ? "hidden" : ""}>
        <EditorContent editor={editor} />
      </div>
      {preview && (
        <div
          className="prose prose-sm max-w-none min-h-[260px] p-4 text-foreground [&_h2]:text-xl [&_h2]:font-bold [&_h2]:mb-2 [&_h2]:mt-4 [&_h3]:text-lg [&_h3]:font-semibold [&_h3]:mb-2 [&_h3]:mt-3 [&_p]:mb-3 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:list-decimal [&_ol]:pl-6 [&_a]:text-primary [&_a]:underline [&_img]:rounded-lg [&_img]:max-w-full [&_blockquote]:border-l-4 [&_blockquote]:border-primary/40 [&_blockquote]:pl-4 [&_blockquote]:italic"
          dangerouslySetInnerHTML={{ __html: editor.getHTML() }}
        />
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 border-t border-white/10 text-xs text-muted">
        <span>{words} kelime · {text.length} karakter · yaklaşık {minutes} dk okuma</span>
        <span>{uploading ? "Görsel yükleniyor..." : "Görseli yapıştırabilir veya buraya sürükleyebilirsiniz"}</span>
      </div>
    </div>
  );
}
