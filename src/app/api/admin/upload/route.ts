import { NextRequest, NextResponse } from "next/server";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import sharp from "sharp";
import { r2, R2_BUCKET, R2_PUBLIC_URL } from "@/lib/r2";
import { auth } from "@/lib/auth";

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const formData = await req.formData();
    const file = formData.get("file") as File;
    const folder = (formData.get("folder") as string) || "uploads";

    if (!file) return NextResponse.json({ error: "Dosya gerekli" }, { status: 400 });
    if (!file.type || !file.type.startsWith("image/")) return NextResponse.json({ error: "Yalnızca görsel dosyaları yüklenebilir" }, { status: 400 });
    if (file.size > 25 * 1024 * 1024) return NextResponse.json({ error: "Görsel en fazla 25 MB olabilir" }, { status: 400 });
    if (!/^[a-z0-9/_-]{1,60}$/i.test(folder)) return NextResponse.json({ error: "Geçersiz klasör" }, { status: 400 });

    const buffer = Buffer.from(await file.arrayBuffer());

    // Convert to webp with sharp (auto-rotate based on EXIF orientation first)
    const webpBuffer = await sharp(buffer)
      .rotate()
      .resize(1920, 1920, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer();

    const ext = "webp";
    const filename = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

    await r2.send(
      new PutObjectCommand({
        Bucket: R2_BUCKET,
        Key: filename,
        Body: webpBuffer,
        ContentType: "image/webp",
        // Dosya adlari benzersiz oldugu icin icerik hic degismez; CDN ve tarayici
        // uzun sure cache'lesin, her goruntulemede R2'ye gidilmesin.
        CacheControl: "public, max-age=31536000, immutable",
      })
    );

    const url = `${R2_PUBLIC_URL}/${filename}`;

    // A brand new object can take a little while to become servable through the
    // R2 custom domain's edge/cache layer, even though it's already durably
    // written (confirmed via the S3 API). Don't block the response waiting for
    // that — report success now and let the client-side preview retry loading
    // the image with backoff instead.
    return NextResponse.json({ url, filename });
  } catch (err) {
    console.error("upload error:", err);
    const message = err instanceof Error ? err.message : "Bilinmeyen hata";
    return NextResponse.json({ error: `Yükleme hatası: ${message}` }, { status: 500 });
  }
}
