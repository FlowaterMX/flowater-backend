export interface TodayConsumption {
  liters: number;
  percentage: number;
}

export interface HourlyConsumption {
  hour: string; // inicio de la hora de reloj, ISO 8601 en UTC (toISOString())
  liters: number; // litros de esa hora, entero
}
