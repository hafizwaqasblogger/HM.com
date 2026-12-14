import { NextRequest, NextResponse } from "next/server";
import {
  exportDuplicatesToCsv,
  exportHeadingAnalysisToCsv,
  exportOutlineToDocx,
  exportOutlineToPdf,
  exportOutlineToTxt,
  exportProjectToJson,
} from "@/lib/export/exporters";
import { apiError, requireApiAuth } from "@/lib/http/api-helpers";
import { buildExportBundle } from "@/lib/services/project-service";

function safeFilenameSlug(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "hm-project"
  );
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth();
  if ("response" in auth) return auth.response;

  const { id: projectId } = await context.params;
  const format = req.nextUrl.searchParams.get("format") || "txt";

  const bundle = await buildExportBundle(projectId, auth.user.id);
  if (!bundle) {
    return apiError("PROJECT_NOT_FOUND", "Project not found.", 404);
  }

  const slug = safeFilenameSlug(bundle.project.primaryKeyword || bundle.project.name);

  if (format === "txt") {
    const txt = exportOutlineToTxt(bundle);
    return new NextResponse(txt, {
      status: 200,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Content-Disposition": `attachment; filename="${slug}-outline.txt"`,
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  if (format === "docx") {
    const buffer = await exportOutlineToDocx(bundle);
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": `attachment; filename="${slug}-outline.docx"`,
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  if (format === "pdf") {
    const pdfBytes = await exportOutlineToPdf(bundle, false);
    return new NextResponse(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${slug}-outline.pdf"`,
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  if (format === "analysis_pdf") {
    const pdfBytes = await exportOutlineToPdf(bundle, true);
    return new NextResponse(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${slug}-full-analysis.pdf"`,
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  if (format === "headings_csv") {
    const csv = exportHeadingAnalysisToCsv(bundle);
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${slug}-heading-analysis.csv"`,
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  if (format === "duplicates_csv") {
    const csv = exportDuplicatesToCsv(bundle);
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${slug}-duplicates.csv"`,
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  if (format === "json") {
    const json = exportProjectToJson(bundle);
    return new NextResponse(json, {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${slug}-project.json"`,
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  return apiError(
    "INVALID_FORMAT",
    "Supported formats: txt, docx, pdf, analysis_pdf, headings_csv, duplicates_csv, json.",
    400
  );
}
