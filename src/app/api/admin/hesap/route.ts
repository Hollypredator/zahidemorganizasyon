import { NextRequest, NextResponse } from "next/server";
import { compare, hash } from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { requireAdmin, badRequest, logActivity } from "@/lib/admin-utils";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function passwordError(pw: unknown): string | null {
  if (typeof pw !== "string" || pw.length < 10) return "Şifre en az 10 karakter olmalı";
  if (pw.length > 100) return "Şifre en fazla 100 karakter olabilir";
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return "Şifre en az bir harf ve bir rakam içermeli";
  if (/^(zahidem|password|12345)/i.test(pw)) return "Bu şifre çok tahmin edilebilir, başka bir şifre seçin";
  return null;
}

// Yoneticiler listesi
export async function GET() {
  const g = await requireAdmin();
  if ("error" in g) return g.error;
  const admins = await prisma.adminUser.findMany({
    select: { id: true, email: true, name: true, createdAt: true },
    orderBy: { createdAt: "asc" },
  });
  return NextResponse.json({ me: g.session.id, admins });
}

// Yeni yonetici ekle
export async function POST(req: NextRequest) {
  const g = await requireAdmin();
  if ("error" in g) return g.error;
  const { email, name, password } = await req.json();

  const mail = typeof email === "string" ? email.trim().toLowerCase() : "";
  if (!EMAIL_RE.test(mail)) return badRequest("Geçerli bir e-posta adresi girin");
  const pwErr = passwordError(password);
  if (pwErr) return badRequest(pwErr);
  if (await prisma.adminUser.findUnique({ where: { email: mail } })) return badRequest("Bu e-posta ile bir yönetici zaten var");

  const user = await prisma.adminUser.create({
    data: { email: mail, name: typeof name === "string" && name.trim() ? name.trim() : null, hashedPassword: await hash(password, 12) },
    select: { id: true, email: true, name: true, createdAt: true },
  });
  await logActivity(g.session, "yönetici ekledi", "Yönetici", user.id, mail);
  return NextResponse.json(user);
}

// Kendi sifreni degistir
export async function PUT(req: NextRequest) {
  const g = await requireAdmin();
  if ("error" in g) return g.error;
  const { currentPassword, newPassword } = await req.json();

  const user = await prisma.adminUser.findUnique({ where: { id: g.session.id } });
  if (!user) return badRequest("Hesap bulunamadı");
  if (typeof currentPassword !== "string" || !(await compare(currentPassword, user.hashedPassword))) {
    return badRequest("Mevcut şifre yanlış");
  }
  const pwErr = passwordError(newPassword);
  if (pwErr) return badRequest(pwErr);
  if (newPassword === currentPassword) return badRequest("Yeni şifre mevcut şifreyle aynı olamaz");

  await prisma.adminUser.update({ where: { id: user.id }, data: { hashedPassword: await hash(newPassword, 12) } });
  await logActivity(g.session, "şifresini değiştirdi", "Yönetici", user.id, user.email);
  return NextResponse.json({ success: true });
}

// Baska bir yoneticiyi sil (kendini ve son yoneticiyi silemez)
export async function DELETE(req: NextRequest) {
  const g = await requireAdmin();
  if ("error" in g) return g.error;
  const { id } = await req.json();
  if (id === g.session.id) return badRequest("Kendi hesabınızı silemezsiniz");
  const target = typeof id === "string" ? await prisma.adminUser.findUnique({ where: { id } }) : null;
  if (!target) return badRequest("Yönetici bulunamadı");
  if ((await prisma.adminUser.count()) <= 1) return badRequest("Son yönetici silinemez");

  await prisma.adminUser.delete({ where: { id } });
  await logActivity(g.session, "yönetici sildi", "Yönetici", id, target.email);
  return NextResponse.json({ success: true });
}
