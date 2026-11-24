import type { FieldPhoto } from './field/model';
export type ReportLanguage = 'ar' | 'en';
export type Cell = string | number | null;
export interface ReportTable { title: string; headers: string[]; rows: Cell[][] }
export interface PhotoGroup { id: string; name: string; details: string; photos: FieldPhoto[] }
export interface PrintReport { title: string; company: string; session: string; reference: string; final: boolean; metadata: [string,string][]; metrics: [string,Cell][]; tables: ReportTable[]; photos: PhotoGroup[]; warnings: string[]; signatures: string[] }
export const bilingual = (lang: ReportLanguage) => (ar: string,en: string) => lang === 'ar' ? ar : en;
export const displayCell = (value: Cell) => value === null || value === '' ? '—' : typeof value === 'number' ? value.toLocaleString('en-US',{maximumFractionDigits: 8}) : value;
