import type { VerdictLevel } from '../types';
export const MAX_TRANSCRIPT_CHARS = 4000;
export const RISK_RANK: Record<VerdictLevel, number> = { no_clear_signs: 0, be_careful: 1, very_likely_scam: 2 };
export function strongerVerdict(a: VerdictLevel, b: VerdictLevel): VerdictLevel {
  return RISK_RANK[a] >= RISK_RANK[b] ? a : b;
}
// A heuristic score, not a calibrated probability. Keep displayed severity consistent.
export function consistentRiskScore(verdict: VerdictLevel, raw: number): number {
  const score = Number.isFinite(raw) ? Math.max(0, Math.min(100, Math.round(raw))) : 0;
  if (verdict === 'very_likely_scam') return Math.max(65, score);
  if (verdict === 'be_careful') return Math.max(20, Math.min(64, score));
  return Math.min(19, score);
}
