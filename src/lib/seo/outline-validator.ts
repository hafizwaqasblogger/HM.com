import type {
  HeadingLevel,
  HierarchyValidationIssue,
  OutlineNodeSnapshot,
} from "@/types/seo";

const LEVEL_DEPTH: Record<HeadingLevel, number> = {
  H1: 1,
  H2: 2,
  H3: 3,
  H4: 4,
};

/**
 * Validates the outline hierarchy strictly against HM.com structural rules:
 * - Single primary H1 at the start
 * - No skipped levels (e.g., H4 directly under H2)
 * - No orphan H3/H4 before a parent H2/H3
 * - Non-empty heading text and keyword stuffing check
 */
export function validateOutlineHierarchy(
  nodes: OutlineNodeSnapshot[],
  primaryKeyword?: string
): HierarchyValidationIssue[] {
  const issues: HierarchyValidationIssue[] = [];
  const sorted = [...nodes].sort((a, b) => a.orderIndex - b.orderIndex);

  if (sorted.length === 0) return issues;

  const h1Nodes = sorted.filter((n) => n.level === "H1");
  if (h1Nodes.length === 0) {
    issues.push({
      nodeId: sorted[0].id,
      orderIndex: sorted[0].orderIndex,
      level: sorted[0].level,
      text: sorted[0].text,
      severity: "warning",
      code: "MISSING_H1",
      message: "Outline has no H1 title. Add one primary H1 representing the article's core topic.",
    });
  } else if (h1Nodes.length > 1) {
    for (let i = 1; i < h1Nodes.length; i++) {
      issues.push({
        nodeId: h1Nodes[i].id,
        orderIndex: h1Nodes[i].orderIndex,
        level: "H1",
        text: h1Nodes[i].text,
        severity: "error",
        code: "MULTIPLE_H1",
        message: "Multiple H1 headings detected. Keep a single H1 and demote secondary sections to H2.",
      });
    }
  }

  if (sorted[0].level !== "H1" && h1Nodes.length > 0) {
    issues.push({
      nodeId: h1Nodes[0].id,
      orderIndex: h1Nodes[0].orderIndex,
      level: "H1",
      text: h1Nodes[0].text,
      severity: "warning",
      code: "H1_NOT_FIRST",
      message: "H1 should appear as the first heading at the top of the outline.",
    });
  }

  let hasSeenH2 = false;
  let lastDepth = 0;

  for (const node of sorted) {
    const depth = LEVEL_DEPTH[node.level];
    if (!node.text.trim()) {
      issues.push({
        nodeId: node.id,
        orderIndex: node.orderIndex,
        level: node.level,
        text: node.text,
        severity: "error",
        code: "EMPTY_HEADING",
        message: "Heading text cannot be empty.",
      });
    }

    if (node.level === "H2") {
      hasSeenH2 = true;
    } else if (node.level === "H3" && !hasSeenH2) {
      issues.push({
        nodeId: node.id,
        orderIndex: node.orderIndex,
        level: "H3",
        text: node.text,
        severity: "error",
        code: "ORPHAN_H3",
        message: `H3 "${node.text}" has no preceding H2 parent section.`,
      });
    } else if (node.level === "H4") {
      if (!hasSeenH2 || lastDepth < 3) {
        const isUnderH2 = hasSeenH2 && lastDepth === 2;
        issues.push({
          nodeId: node.id,
          orderIndex: node.orderIndex,
          level: "H4",
          text: node.text,
          severity: "error",
          code: isUnderH2 ? "SKIPPED_LEVEL_H2_TO_H4" : "ORPHAN_H4",
          message: isUnderH2
            ? `Invalid parent-child jump: H4 "${node.text}" sits directly under an H2. Promote to H3 or place under an H3.`
            : `H4 "${node.text}" has no parent H3 section.`,
        });
      }
    }

    lastDepth = depth;
  }

  if (primaryKeyword && primaryKeyword.trim().length > 2 && sorted.length >= 5) {
    const kw = primaryKeyword.trim().toLowerCase();
    const matchCount = sorted.filter((n) =>
      n.text.toLowerCase().includes(kw)
    ).length;
    if (matchCount / sorted.length > 0.7 && matchCount >= 5) {
      issues.push({
        nodeId: sorted[0].id,
        orderIndex: sorted[0].orderIndex,
        level: sorted[0].level,
        text: sorted[0].text,
        severity: "warning",
        code: "POTENTIAL_STUFFING",
        message: `Exact primary keyword "${primaryKeyword}" appears in ${matchCount} of ${sorted.length} headings. Consider more natural phrasing to avoid keyword stuffing.`,
      });
    }
  }

  return issues;
}

export function stepHeadingLevel(
  level: HeadingLevel,
  direction: "indent" | "outdent"
): HeadingLevel {
  const order: HeadingLevel[] = ["H1", "H2", "H3", "H4"];
  const idx = order.indexOf(level);
  if (direction === "indent") {
    return order[Math.min(order.length - 1, idx + 1)];
  }
  return order[Math.max(1, idx - 1)]; // Keep H2 as minimum top section when outdenting subheadings
}

export function reindexNodes(nodes: OutlineNodeSnapshot[]): OutlineNodeSnapshot[] {
  return nodes.map((node, index) => ({
    ...node,
    orderIndex: index,
  }));
}
