import type { RowDataPacket } from 'mysql2';

export interface Alert {
  id: number;
  type: string;
  is_read: 0 | 1;
  message: string;
  start_time: Date;
  end_time: Date | null;
}

export type NewAlert = Omit<Alert, 'id' | 'is_read' | 'end_time'> &
  Partial<Pick<Alert, 'is_read' | 'end_time'>>;

export interface AlertRow extends Alert, RowDataPacket {}

// Forma de una alerta en la respuesta de la API
export type AlertResponse = Omit<Alert, 'is_read'> & { is_read: boolean };

export interface AlertEpisode {
  start_time: Date; // primera lectura en rango del episodio
  last_reading_at: Date; // última lectura procesada, para medir el hueco
  out_count: number; // lecturas seguidas fuera de rango
  first_out_at: Date | null; // timestamp de la primera de esas lecturas
  alerted: boolean; // true si el episodio ya generó alerta
}

export interface AlertRule {
  type: string;
  message: string;
  isInRange: (flow: number) => boolean; // recibe el flujo efectivo
  alertAfterS: number;
  closeOutReadings: number;
}
