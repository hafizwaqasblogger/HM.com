import { NextRequest } from "next/server";
import mammoth from "mammoth";
import {
  apiError,
  apiSuccess,
  requireApiAuth,
  requireCsrfProtection,
} from "@/lib/http/api-helpers";
import {
  extractHeadingsFromDocxHtml,
  parseCsvToCompetitors,
} from "@/lib/seo/heading-parser";
import { getOwnedProjectOrNull } from "@/lib/services/project-service";

const MAX_UPLOAD_BYTES = 2 * 1024 * 1024; // 2 MB strict upload limit

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const csrfErr = await requireCsrfProtection();
  if (csrfErr) return csrfErr;

  const auth = await requireApiAuth();
  if ("response" in auth) return auth.response;

  const { id: projectId } = await context.params;
  const project = await getOwnedProjectOrNull(projectId, auth.user.id);
  if (!project) {
    return apiError("PROJECT_NOT_FOUND", "Project not found.", 404);
  }

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return apiError("INVALID_FORM_DATA", "Expected multipart form upload.", 400);
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return apiError("FILE_REQUIRED", "No file uploaded.", 400);
  }

  if (file.size === 0) {
    return apiError("EMPTY_FILE", "Uploaded file is empty.", 400);
  }

  if (file.size > MAX_UPLOAD_BYTES) {
    return apiError(
      "FILE_TOO_LARGE",
      "Uploaded file exceeds the 2 MB safety limit.",
      413
    );
  }

  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (!["txt", "csv", "docx", "json"].includes(ext)) {
    return apiError(
      "UNSUPPORTED_FILE_TYPE",
      "Only .txt, .csv, .docx, and .json files are supported.",
      400
    );
  }

  try {
    if (ext === "txt") {
      const text = await file.text();
      return apiSuccess({
        competitors: [
          {
            name: file.name.replace(/\.txt$/i, "") || "Imported TXT",
            url: null,
            rawInput: text,
          },
        ],
        warnings: [],
      });
    }

    if (ext === "csv") {
      const text = await file.text();
      const parsed = parseCsvToCompetitors(text);
      return apiSuccess({
        competitors: parsed.competitors.map((c) => ({
          name: c.name,
          url: c.url,
          rawInput: c.lines.join("\n"),
        })),
        warnings: parsed.warnings,
      });
    }

    if (ext === "docx") {
      const buffer = Buffer.from(await file.arrayBuffer());
      // Validate ZIP magic bytes PK (0x50 0x4B) to block non-DOCX masked files
      if (buffer.length < 4 || buffer[0] !== 0x50 || buffer[1] !== 0x4b) {
        return apiError("INVALID_DOCX", "File is not a valid DOCX archive.", 400);
      }
      const result = await mammoth.convertToHtml({ buffer });
      const lines = extractHeadingsFromDocxHtml(result.value);
      return apiSuccess({
        competitors: [
          {
            name: file.name.replace(/\.docx$/i, "") || "Imported DOCX",
            url: null,
            rawInput: lines.join("\n"),
          },
        ],
        warnings: lines.length === 0 ? ["No headings or paragraphs found in DOCX."] : [],
      });
    }

    // ext === "json"
    const jsonRaw = await file.text();
    const data = JSON.parse(jsonRaw) as Record<string, unknown>;
    // Support HM.com exported JSON format or simple array of { competitor, level, text }
    if (Array.isArray(data.headingAnalyses)) {
      const grouped = new Map<string, string[]>();
      for (const item of data.headingAnalyses as Array<Record<string, unknown>>) {
        const comp = String(item.competitorName || "Imported JSON");
        const level = String(item.originalLevel || "H2");
        const text = String(item.originalText || "");
        if (!text.trim()) continue;
        const line = /^H[1-4]$/.test(level) ? `${level}: ${text}` : text;
        grouped.set(comp, [...(grouped.get(comp) ?? []), line]);
      }
      return apiSuccess({
        competitors: Array.from(grouped.entries()).map(([name, lines]) => ({
          name,
          url: null,
          rawInput: lines.join("\n"),
        })),
        warnings: [],
      });
    }

    if (Array.isArray(data.competitors)) {
      const comps = (data.competitors as Array<Record<string, unknown>>).map(
        (c, idx) => ({
          name: String(c.name || `Imported Competitor ${idx + 1}`),
          url: typeof c.url === "string" ? c.url : null,
          rawInput: String(c.rawInput || ""),
        })
      );
      return apiSuccess({ competitors: comps, warnings: [] });
    }

    return apiError(
      "INVALID_JSON_STRUCTURE",
      "JSON file did not match an expected HM.com project or competitor heading structure.",
      400
    );
  } catch {
    return apiError(
      "IMPORT_FAILED",
      "Could not parse the uploaded file safely.",
      400
    );
  }
}
