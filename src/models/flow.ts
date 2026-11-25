export interface TodayFlow {
  l_min: number; // flujo promedio de hoy en L/min, 2 decimales; 0 si no hay intervalos con flujo > 0
  percentage: number; // variación vs. ayer completo, con signo, entero; 0 si ayer = 0
}
