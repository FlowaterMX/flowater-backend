export interface TodayConsumption {
  liters: number;
  percentage: number;
}

export interface Consumption {
  timestamp: Date; // inicio del bucket; en JSON se serializa como ISO 8601 en UTC
  liters: number; // litros del bucket, entero
}

export interface HourlyConsumption {
  hour: string; // inicio de la hora de reloj, ISO 8601 en UTC (toISOString())
  liters: number; // litros de esa hora, entero
}
