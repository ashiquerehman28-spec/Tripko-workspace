import { getStaff } from "@/lib/auth";
import { toCsv } from "@/lib/csv";
import { IMPORTS, KINDS, type ImportKind } from "@/lib/import-spec";

// A CSV template with the header row and two example rows.
export async function GET(_req: Request, ctx: RouteContext<"/admin/import/template/[kind]">) {
  const staff = await getStaff();
  if (staff?.role !== "admin") return new Response("Not allowed", { status: 403 });
  const { kind } = await ctx.params;
  if (!KINDS.includes(kind as ImportKind)) return new Response("Not found", { status: 404 });
  const cols = IMPORTS[kind as ImportKind].columns;
  const body = toCsv([cols.map((c) => c.key), cols.map((c) => c.example[0]), cols.map((c) => c.example[1])]);
  return new Response(body, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="tripko-${kind}-template.csv"` } });
}
