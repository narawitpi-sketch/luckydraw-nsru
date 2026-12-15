export type ActivePage = 'slot' | 'winners';

export interface DrawConfig {
  startNumber: number;
  endNumber: number;
  padDigits: boolean;
  digitCount: number;
  updatedAt: string;
}

export interface WinnerRecord {
  id: string;
  number: number;
  formattedNumber: string;
  round: number;
  prize?: string;
  drawnAt: string;
}
