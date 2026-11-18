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
