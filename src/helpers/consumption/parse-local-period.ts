// Parsea 'YYYY-MM-DD' como día calendario local. Devuelve null si el formato
// es inválido o la fecha no existe (p. ej. 2026-02-30).
export const parseLocalDate = (value: string): Date | null => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;

  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(y, m - 1, d);

  if (date.getFullYear() !== y || date.getMonth() !== m - 1 || date.getDate() !== d) {
    return null;
  }

  return date;
};

// Parsea 'YYYY-MM' como mes calendario local (día 1, 00:00). Devuelve null si el
// formato es inválido o el mes no existe (p. ej. 2026-13, 2026-00).
export const parseLocalMonth = (value: string): Date | null => {
  if (!/^\d{4}-\d{2}$/.test(value)) return null;

  const [y, m] = value.split('-').map(Number);
  const date = new Date(y, m - 1, 1);

  if (date.getFullYear() !== y || date.getMonth() !== m - 1) {
    return null;
  }

  return date;
};
