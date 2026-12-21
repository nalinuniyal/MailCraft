/** Two-letter initials: first and last name if known, else the first two words of the display name, else the email. */
export function initialsFor(p: { firstName?: string | null; lastName?: string | null; name?: string | null; email?: string | null }) {
  const letter = (s?: string | null) => (s ?? "").trim().match(/\p{L}|\p{N}/u)?.[0] ?? "";
  const fl = letter(p.firstName) + letter(p.lastName);
  if (fl) return fl.toUpperCase();
  const words = (p.name ?? "").trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) return (letter(words[0]) + letter(words[words.length - 1])).toUpperCase();
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (p.email ?? "?").slice(0, 2).toUpperCase();
}
