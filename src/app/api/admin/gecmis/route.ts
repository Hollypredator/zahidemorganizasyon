import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/admin-utils";

export async function GET() {
  const g = await requireAdmin();
  if ("error" in g) return g.error;
  const logs = await prisma.activityLog.findMany({ orderBy: { createdAt: "desc" }, take: 300 });
  return NextResponse.json(logs);
}
