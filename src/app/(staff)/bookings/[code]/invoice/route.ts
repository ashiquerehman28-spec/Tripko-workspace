import type { NextRequest } from "next/server";
import { getStaff } from "@/lib/auth";
import { bookingByCode } from "@/lib/bookings";
import { renderInvoicePdf } from "@/lib/invoice-pdf";

// GET /bookings/BK-2001/invoice → invoice PDF (any signed-in staff member).
export async function GET(_req: NextRequest, ctx: RouteContext<"/bookings/[code]/invoice">) {
  if (!(await getStaff())) return new Response("Sign in first", { status: 401 });
  const { code } = await ctx.params;
  const b = await bookingByCode(code);
  if (!b) return new Response("Booking not found", { status: 404 });
  const pdf = await renderInvoicePdf(b);
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${b.invoice?.number ?? b.code}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
