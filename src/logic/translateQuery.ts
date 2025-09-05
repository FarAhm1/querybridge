export function translateQuery(
  fields: { value: string; logic: string }[],
  db: string
): string {
  const joinFields = (andOp: string, orOp: string) => {
    return fields
      .map((f, i) =>
        (i > 0 ? ` ${f.logic === "AND" ? andOp : orOp} ` : "") + `(${f.value})`
      )
      .join("");
  };

  switch (db) {
    case "pubmed":
      return joinFields("AND", "OR");
    case "sciencedirect":
      return joinFields("AND", "OR");
    case "scopus":
      return joinFields("AND", "OR");
    case "ieee":
      return joinFields("AND", "OR");
    default:
      return fields.map(f => f.value).join(" ");
  }
}