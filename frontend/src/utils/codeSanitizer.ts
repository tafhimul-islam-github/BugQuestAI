/**
 * Strips author-annotated bug spoiler comments (e.g. `// BUG: ...`, `# BUG: ...`,
 * `// BUGGY ...`, and consecutive continuation comment lines) from challenge
 * starter code and repository files before rendering them in the UI sandbox.
 */
export function stripBugComments(code: string): string {
  if (!code) return code;

  const lines = code.split(/\r?\n/);
  const result: string[] = [];
  let inBugCommentBlock = false;

  for (const line of lines) {
    const standaloneMatch = line.match(/^\s*(?:\/\/|#)\s*(.*)$/);
    if (standaloneMatch) {
      const commentBody = standaloneMatch[1];

      if (inBugCommentBlock) {
        continue;
      }

      if (/^(?:BUG\s*:|BUGGY\b)/i.test(commentBody)) {
        inBugCommentBlock = true;
        continue;
      }

      if (/\(THE BUG\)/i.test(commentBody)) {
        result.push(line.replace(/\s*\(THE BUG\)/gi, '').trimEnd());
        continue;
      }

      result.push(line);
      continue;
    }

    inBugCommentBlock = false;

    const cleanedLine = line
      .replace(/\s+(?:\/\/|#)\s*(?:BUG\s*:|BUGGY\b|Double deduction!?).*$/i, '')
      .replace(/\s*\(THE BUG\)/gi, '');

    result.push(cleanedLine.trimEnd());
  }

  return result.join('\n');
}
