import type { ParsedHeadingDraft, ParsedHeadingLevel } from "@/types/seo";
import { sanitizePlainText } from "@/lib/security/validation";

export interface ParseResult {
  headings: ParsedHeadingDraft[];
  warnings: string[];
  malformedLines: { lineNumber: number; rawLine: string; reason: string }[];
  intraInputDuplicates: { text: string; occurrences: number }[];
}

export function normalizeHeadingForMatch(text: string): string {
  return text
    .toLowerCase()
    .replace(/['’`]/g, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function stripHtmlTags(raw: string): string {
  return raw.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

/**
 * Parses a single heading line and preserves original heading text & level.
 */
export function parseHeadingLine(
  rawLine: string,
  competitorName: string,
  orderIndex: number
): {
  heading: ParsedHeadingDraft | null;
  malformedReason?: string;
} {
  const withoutCr = rawLine.replace(/\r/g, "");
  const trimmed = withoutCr.trim();
  if (!trimmed) return { heading: null };

  // Ignore common CSV header lines if accidentally pasted
  if (/^(competitor|source)\s*,\s*(level|tag)\s*,\s*heading/i.test(trimmed)) {
    return { heading: null };
  }

  const leadingSpaces = withoutCr.match(/^(\s*)/)?.[1].length ?? 0;
  const warnings: string[] = [];
  let level: ParsedHeadingLevel = "UNKNOWN";
  let cleanedText = trimmed;

  // 1. Explicit HTML tag: <h1>...</h1> or <h2>...</h2>
  const htmlMatch = trimmed.match(/^<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>$/i);
  if (htmlMatch) {
    const num = Number(htmlMatch[1]);
    cleanedText = stripHtmlTags(htmlMatch[2]);
    if (num >= 1 && num <= 4) {
      level = `H${num}` as ParsedHeadingLevel;
    } else {
      level = "H4";
      warnings.push(`HTML <h${num}> mapped to H4 (max supported outline depth).`);
    }
  } else {
    // 2. Explicit H1:/H2:/H3:/H4: (or H5/H6 warning)
    const explicitMatch = trimmed.match(
      /^\[?\s*H([0-9])\s*\]?\s*[:\-|]\s*(.+)$/i
    );
    if (explicitMatch) {
      const num = Number(explicitMatch[1]);
      cleanedText = explicitMatch[2].trim();
      if (num >= 1 && num <= 4) {
        level = `H${num}` as ParsedHeadingLevel;
      } else if (num === 5 || num === 6) {
        level = "H4";
        warnings.push(`Heading tag H${num} normalized to H4.`);
      } else {
        return {
          heading: null,
          malformedReason: `Unsupported heading tag H${num}. Use H1-H4.`,
        };
      }
    } else {
      // 3. Markdown headings (#, ##, ###, ####)
      const mdMatch = trimmed.match(/^(#{1,6})\s+(.+)$/);
      if (mdMatch) {
        const count = mdMatch[1].length;
        cleanedText = mdMatch[2].trim();
        level = count <= 4 ? (`H${count}` as ParsedHeadingLevel) : "H4";
        if (count > 4) {
          warnings.push(`Markdown depth ${count} mapped to H4.`);
        }
      } else {
        // 4. Numbered outlines (1. / 1.2 / 1.2.3)
        const nestedNumMatch = trimmed.match(/^(\d+(?:\.\d+){1,3})[.)]?\s+(.+)$/);
        if (nestedNumMatch) {
          const depth = nestedNumMatch[1].split(".").length;
          cleanedText = nestedNumMatch[2].trim();
          level = depth === 2 ? "H3" : "H4";
        } else {
          const simpleNumMatch = trimmed.match(/^\d+[.)]\s+(.+)$/);
          if (simpleNumMatch) {
            cleanedText = simpleNumMatch[1].trim();
            level = leadingSpaces >= 4 ? "H3" : "H2";
          } else {
            // 5. Bullet outlines (- / * / •)
            const bulletMatch = trimmed.match(/^[-*•]\s+(.+)$/);
            if (bulletMatch) {
              cleanedText = bulletMatch[1].trim();
              if (leadingSpaces >= 4) level = "H4";
              else if (leadingSpaces >= 2) level = "H3";
              else level = "H2";
            } else {
              // 6. Plain-text line (preserve text; infer indented H3/H4 only if clearly indented, otherwise UNKNOWN)
              cleanedText = stripHtmlTags(trimmed);
              if (leadingSpaces >= 6) level = "H4";
              else if (leadingSpaces >= 2) level = "H3";
              else level = "UNKNOWN";
            }
          }
        }
      }
    }
  }

  cleanedText = sanitizePlainText(cleanedText, 280);
  if (!cleanedText) {
    return {
      heading: null,
      malformedReason: "Heading tag found without heading text.",
    };
  }

  if (/^H[1-4]\s*[:\-|]?$/i.test(cleanedText)) {
    return {
      heading: null,
      malformedReason: "Malformed heading line contains only a level label.",
    };
  }

  return {
    heading: {
      originalText: cleanedText,
      normalizedText: normalizeHeadingForMatch(cleanedText),
      originalLevel: level,
      competitorName: sanitizePlainText(competitorName || "Competitor 1", 120),
      orderIndex,
      warnings,
    },
  };
}

/**
 * Parses bulk multi-line heading input for a competitor source.
 */
export function parseBulkHeadings(
  rawText: string,
  competitorName = "Competitor 1"
): ParseResult {
  const lines = rawText.split(/\r?\n/);
  const headings: ParsedHeadingDraft[] = [];
  const warnings: string[] = [];
  const malformedLines: { lineNumber: number; rawLine: string; reason: string }[] =
    [];
  const seenCounts = new Map<string, { text: string; count: number }>();

  let index = 0;
  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    if (!rawLine.trim()) continue;
    const result = parseHeadingLine(rawLine, competitorName, index);
    if (result.malformedReason) {
      malformedLines.push({
        lineNumber: i + 1,
        rawLine: rawLine.trim().slice(0, 120),
        reason: result.malformedReason,
      });
      continue;
    }
    if (result.heading) {
      headings.push(result.heading);
      warnings.push(...result.heading.warnings);
      const norm = result.heading.normalizedText;
      const existing = seenCounts.get(norm);
      if (existing) {
        existing.count += 1;
      } else {
        seenCounts.set(norm, { text: result.heading.originalText, count: 1 });
      }
      index += 1;
    }
  }

  if (headings.length === 0) {
    warnings.push("No valid headings were detected in the supplied text.");
  }

  const intraInputDuplicates = Array.from(seenCounts.values())
    .filter((item) => item.count > 1)
    .map((item) => ({ text: item.text, occurrences: item.count }));

  if (intraInputDuplicates.length > 0) {
    warnings.push(
      `Detected ${intraInputDuplicates.length} repeated heading(s) within ${competitorName}. All original headings were preserved for intent review.`
    );
  }

  return {
    headings,
    warnings: Array.from(new Set(warnings)),
    malformedLines,
    intraInputDuplicates,
  };
}

/**
 * Parses RFC-4180 CSV content into competitor heading rows.
 * Supports:
 * - single column (headings)
 * - 2 columns: level, heading
 * - 3+ columns: competitor, level, heading (, url)
 */
export function parseCsvToCompetitors(csvContent: string): {
  competitors: { name: string; url: string | null; lines: string[] }[];
  warnings: string[];
} {
  const rows = parseRfc4180Csv(csvContent);
  if (rows.length === 0) {
    return { competitors: [], warnings: ["CSV file is empty."] };
  }

  const warnings: string[] = [];
  const firstRowLower = rows[0].map((c) => c.trim().toLowerCase());
  let startIndex = 0;
  let colMap = {
    competitor: -1,
    level: -1,
    heading: 0,
    url: -1,
  };

  const hasHeader = firstRowLower.some((c) =>
    ["heading", "title", "text", "competitor", "source", "level", "tag"].includes(c)
  );

  if (hasHeader) {
    startIndex = 1;
    colMap = {
      competitor: firstRowLower.findIndex((c) =>
        ["competitor", "source", "site"].includes(c)
      ),
      level: firstRowLower.findIndex((c) =>
        ["level", "tag", "heading_level", "type"].includes(c)
      ),
      heading: firstRowLower.findIndex((c) =>
        ["heading", "title", "text", "original_heading", "originaltext"].includes(c)
      ),
      url: firstRowLower.findIndex((c) => ["url", "link"].includes(c)),
    };
    if (colMap.heading === -1) {
      colMap.heading = firstRowLower.length - 1;
      warnings.push("Could not find explicit 'heading' column; used last column.");
    }
  } else if (rows[0].length >= 3) {
    colMap = { competitor: 0, level: 1, heading: 2, url: rows[0].length > 3 ? 3 : -1 };
  } else if (rows[0].length === 2) {
    colMap = { competitor: -1, level: 0, heading: 1, url: -1 };
  }

  const grouped = new Map<string, { url: string | null; lines: string[] }>();

  for (let i = startIndex; i < rows.length; i++) {
    const row = rows[i];
    const rawHeading = row[colMap.heading]?.trim();
    if (!rawHeading) continue;

    const compName =
      colMap.competitor >= 0 && row[colMap.competitor]?.trim()
        ? row[colMap.competitor].trim()
        : "Imported CSV";
    const levelRaw =
      colMap.level >= 0 && row[colMap.level]?.trim()
        ? row[colMap.level].trim().toUpperCase()
        : "";
    const urlRaw =
      colMap.url >= 0 && row[colMap.url]?.trim() ? row[colMap.url].trim() : null;

    const formattedLine = /^H[1-4]$/.test(levelRaw)
      ? `${levelRaw}: ${rawHeading}`
      : rawHeading;

    const existing = grouped.get(compName);
    if (existing) {
      existing.lines.push(formattedLine);
      if (!existing.url && urlRaw) existing.url = urlRaw;
    } else {
      grouped.set(compName, { url: urlRaw, lines: [formattedLine] });
    }
  }

  return {
    competitors: Array.from(grouped.entries()).map(([name, info]) => ({
      name,
      url: info.url,
      lines: info.lines,
    })),
    warnings,
  };
}

function parseRfc4180Csv(input: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < input.length; i++) {
    const char = input[i];
    const next = input[i + 1];

    if (inQuotes) {
      if (char === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        cell += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === ",") {
      row.push(cell);
      cell = "";
    } else if (char === "\r" && next === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
      i += 1;
    } else if (char === "\n" || char === "\r") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += char;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }

  return rows.filter((r) => r.some((c) => c.trim().length > 0));
}

/**
 * Extracts heading lines from DOCX HTML generated by mammoth.convertToHtml().
 */
export function extractHeadingsFromDocxHtml(html: string): string[] {
  const lines: string[] = [];
  const headingMatches = html.matchAll(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi);
  for (const m of headingMatches) {
    const level = Math.min(4, Math.max(1, Number(m[1])));
    const text = stripHtmlTags(m[2]);
    if (text) {
      lines.push(`H${level}: ${text}`);
    }
  }
  if (lines.length > 0) return lines;

  // Fallback: extract paragraphs if document didn't use Word heading styles
  const pMatches = html.matchAll(/<(?:p|li)[^>]*>([\s\S]*?)<\/(?:p|li)>/gi);
  for (const m of pMatches) {
    const text = stripHtmlTags(m[1]);
    if (text && text.length <= 240) {
      lines.push(text);
    }
  }
  return lines;
}
