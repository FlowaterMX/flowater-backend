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

export interface TapEpisode {
  start_time: Date; // primera lectura >= 1.5 del episodio
  last_reading_at: Date; // última lectura procesada, para medir el hueco
  low_count: number; // lecturas seguidas < 1.5
  first_low_at: Date | null; // timestamp de la primera de esas lecturas bajas
  alerted: boolean; // true si el episodio ya generó alerta
}
