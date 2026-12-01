import writeXlsxFile from "write-excel-file/node";
import { getCurrentContext } from "@/lib/session";
import { db } from "@/lib/db";
import { BULK_COLUMNS } from "@/lib/admin-service";
import { roleLabel, ROLES } from "@/lib/roles";

export const dynamic = "force-dynamic";

const EXAMPLE = ["Priya Sharma", "priya@example.com", "Team member", "", "Support engineer", "E-1042", "+91 98765 43210", "Networking, Laptops"];

/** Bulk-upload template as CSV or Excel, with an Options sheet listing valid roles and departments. */
export async function GET(req: Request) {
  const ctx = await getCurrentContext();
  if (ctx.role !== "ADMIN") return new Response("Forbidden", { status: 403 });
  const format = new URL(req.url).searchParams.get("format") === "xlsx" ? "xlsx" : "csv";
  const departments = await db.department.findMany({ where: { workspaceId: ctx.workspace.id }, orderBy: { name: "asc" } });
  const example = [...EXAMPLE];
  example[3] = departments[0]?.name ?? "";

  if (format === "csv") {
    const quote = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
    const body = [BULK_COLUMNS.join(","), example.map(quote).join(",")].join("\r\n") + "\r\n";
    return new Response(body, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="triago-people-template.csv"',
      },
    });
  }

  const bold = (value: string) => ({ value, fontWeight: "bold" as const });
  const rows = Math.max(ROLES.length, departments.length);
  const buffer = await writeXlsxFile([
    {
      sheet: "People",
      data: [BULK_COLUMNS.map(bold), example],
      columns: BULK_COLUMNS.map(() => ({ width: 22 })),
    },
    {
      sheet: "Options",
      data: [
        [bold("Valid roles"), bold("Valid departments")],
        ...Array.from({ length: rows }, (_, i) => [ROLES[i] ? roleLabel[ROLES[i]] : "", departments[i]?.name ?? ""]),
      ],
      columns: [{ width: 22 }, { width: 28 }],
    },
  ]).toBuffer();
  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="triago-people-template.xlsx"',
    },
  });
}
