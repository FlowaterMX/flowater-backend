export interface TodayFlow {
  l_min: number; // flujo promedio de hoy en L/min, 2 decimales; 0 si no hay intervalos con flujo > 0
  percentage: number; // variación vs. ayer completo, con signo, entero; 0 si ayer = 0
}

export interface LastHourFlowBucket {
  time: Date; // inicio del bucket de 5 min. En el JSON se serializa como ISO 8601 UTC
  l_min: number; // flujo promedio del bucket en L/min, 2 decimales; 0 si no hay intervalos con flujo > 0
}

export interface LiveFlowMessage {
  flow: number | null; // L/min, sin redondeo extra; null = sin datos
  timestamp: Date | null; // última lectura válida; ISO 8601 UTC en el JSON; null = ninguna desde el arranque
}
