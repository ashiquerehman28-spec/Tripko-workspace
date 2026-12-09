import type { NextRequest } from "next/server";
import { getStaff } from "@/lib/auth";
import { bookingByCode, travellersForBatch } from "@/lib/bookings";
import { SHEET_COLUMNS } from "@/lib/traveller-rows";

const cell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

// CSV of the traveller sheet (opens in Excel and Google Sheets). ?all=1 for the whole batch.
export async function GET(req: NextRequest, ctx: RouteContext<"/bookings/[code]/sheet.csv">) {
  if (!(await getStaff())) return new Response("Sign in first", { status: 401 });
  const { code } = await ctx.params;
  const b = await bookingByCode(code);
  if (!b) return new Response("Booking not found", { status: 404 });
  const all = req.nextUrl.searchParams.get("all") === "1";
  const rows = all ? await travellersForBatch(b.batch.id) : b.travellers.map((t) => ({ ...t, bookingCode: b.code }));
  const lines = [SHEET_COLUMNS.map(([h]) => cell(h)).join(","), ...rows.map((t) => SHEET_COLUMNS.map(([, v]) => cell(v(t))).join(","))];
  // BOM so Excel reads UTF-8 names correctly
  return new Response("﻿" + lines.join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="travellers-${all ? b.batch.code : b.code}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
