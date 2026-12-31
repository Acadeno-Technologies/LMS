export function normalizeSearchText(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function getDisplayName(person) {
  if (!person) return '';
  return (
    person.full_name ||
    person.name ||
    person.student_name ||
    person.trainer_name ||
    `${person.first_name || ''} ${person.last_name || ''}`.trim() ||
    person.username ||
    ''
  );
}

/**
 * Case-insensitive, whitespace-normalized name search.
 * Checks if every typed word matches somewhere in the target name(s).
 */
export function matchesNameQuery(query, ...candidates) {
  const q = normalizeSearchText(query);
  if (!q) return true;
  const tokens = q.split(' ');
  const haystack = candidates
    .map((c) => normalizeSearchText(c))
    .filter(Boolean)
    .join(' ');
  if (!haystack) return false;
  return tokens.every((token) => haystack.includes(token));
}
