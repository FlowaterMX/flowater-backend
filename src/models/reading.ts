import type { RowDataPacket } from 'mysql2';

export interface Reading {
  id: number;
  timestamp: Date;
  light_flow: number; // L/min
  medium_flow: number; // L/min
  water_distance: number;
}

export type NewReading = Omit<Reading, 'id' | 'timestamp'>;

export interface ReadingRow extends Reading, RowDataPacket {}
