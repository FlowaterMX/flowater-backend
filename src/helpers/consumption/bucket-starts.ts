// Fábricas de bucketStart. Usan el constructor local de Date (no suman ms) para respetar DST.
// Una unidad nueva es una función nueva aquí.

export const hourBucketStart = (from: Date) => {
  const y = from.getFullYear();
  const m = from.getMonth();
  const d = from.getDate();
  const h = from.getHours();
  return (i: number): Date => new Date(y, m, d, h + i);
};

export const minuteBucketStart = (from: Date, minutes: number) => {
  const y = from.getFullYear();
  const m = from.getMonth();
  const d = from.getDate();
  const h = from.getHours();
  const min = from.getMinutes();
  return (i: number): Date => new Date(y, m, d, h, min + i * minutes);
};

export const dayBucketStart = (from: Date) => {
  const y = from.getFullYear();
  const m = from.getMonth();
  const d = from.getDate();
  return (i: number): Date => new Date(y, m, d + i);
};

export const monthBucketStart = (from: Date) => {
  const y = from.getFullYear();
  const m = from.getMonth();
  return (i: number): Date => new Date(y, m + i, 1);
};
