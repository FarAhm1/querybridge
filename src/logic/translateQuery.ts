export function translateQuery(
  fields: { value: string; logic: string }[],
  db: string,
  filters?: { year?: string; author?: string; journal?: string; subject?: string }
): string {
  // Build the universal query string
  const universalQuery = fields
    .map((f, i) => (i > 0 ? ` ${f.logic} ` : '') + f.value)
    .join('');

  // Database-specific conversion
  let converted = universalQuery;
  switch (db) {
    case 'pubmed':
      // PubMed: phrases in quotes get [All Fields] tag
      converted = converted.replace(/"([^"]+)"/g, '("$1"[All Fields])');
      break;
    case 'scopus':
      // Scopus: phrases in quotes get TITLE-ABS-KEY tag
      converted = converted.replace(/"([^"]+)"/g, 'TITLE-ABS-KEY("$1")');
      break;
    case 'sciencedirect':
      // ScienceDirect: phrases in quotes, no extra tags
      converted = converted.replace(/"([^"]+)"/g, '"$1"');
      break;
    case 'ieee':
      // IEEE: simple quotes
      converted = converted.replace(/"([^"]+)"/g, '"$1"');
      break;
    default:
      break;
  }

  // Add filters
  let filterStr = '';
  if (filters) {
    if (filters.year) filterStr += ` Year:${filters.year}`;
    if (filters.author) filterStr += ` Author:${filters.author}`;
    if (filters.journal) filterStr += ` Journal:${filters.journal}`;
    if (filters.subject) filterStr += ` Subject:${filters.subject}`;
  }

  return (converted + filterStr).trim();
}
