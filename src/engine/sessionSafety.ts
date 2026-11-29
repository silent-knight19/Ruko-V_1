import { consistentRiskScore } from './riskPolicy';
import type { AnalysisResult, VerdictLevel } from '../types';

const rank: Record<VerdictLevel, number> = {
  no_clear_signs: 0,
  be_careful: 1,
  very_likely_scam: 2,
};

// Severity takes precedence over a potentially inconsistent cloud score.
export function selectPeakAnalysis(previous: AnalysisResult | null, current: AnalysisResult): AnalysisResult {
  if (!previous || rank[current.verdict] > rank[previous.verdict] ||
      (current.verdict === previous.verdict && current.dangerScore > previous.dangerScore)) return current;
  return previous;
}

export function criticalSessionAnalysis(result: AnalysisResult, peakScore = result.dangerScore): AnalysisResult {
  return {
    ...result,
    verdict: 'very_likely_scam',
    dangerScore: consistentRiskScore('very_likely_scam', Math.max(result.dangerScore, peakScore)),
    reasonHi: 'इस कॉल में खतरे के मजबूत संकेत मिले हैं। कॉल काटें, पैसे या OTP न दें।',
    reasonEn: 'Strong scam signs were detected during this call. Hang up; do not send money or share an OTP.',
    nextPredictionHi: 'कॉलर फिर से दबाव डाल सकता है। परिवार या संस्था के आधिकारिक नंबर से जांच करें।',
    nextPredictionEn: 'The caller may keep pressuring you. Verify independently using an official number or trusted family contact.',
  };
}

// Keep the current transcript and its offsets together; never copy offsets from a different window.
export function applySessionSafetyFloor(current: AnalysisResult, floor?: AnalysisResult | null): AnalysisResult {
  if (!floor) return current;
  const peak = selectPeakAnalysis(floor, current);
  const dangerScore = Math.max(current.dangerScore, floor.dangerScore);
  if (floor.verdict === 'very_likely_scam') {
    return {
      ...criticalSessionAnalysis(current, dangerScore),
      playbookId: peak.playbookId ?? current.playbookId ?? floor.playbookId,
      currentStage: peak.currentStage,
      reachedStages: [...new Set([...floor.reachedStages, ...current.reachedStages])],
      hadSensitiveData: current.hadSensitiveData || floor.hadSensitiveData,
      aiSource: peak.aiSource ?? current.aiSource,
    };
  }
  if (rank[floor.verdict] > rank[current.verdict]) {
    return {
      ...current,
      verdict: floor.verdict,
      dangerScore: consistentRiskScore(floor.verdict, dangerScore),
      reasonHi: 'इस कॉल में पहले संदिग्ध संकेत मिले थे। बिना जांचे कोई कदम न उठाएं।',
      reasonEn: 'Suspicious signs were detected earlier in this call. Verify independently before taking action.',
      nextPredictionHi: 'परिवार या संस्था के आधिकारिक नंबर से जांच करें।',
      nextPredictionEn: 'Verify independently using an official number or trusted family contact.',
      playbookId: floor.playbookId ?? current.playbookId,
      aiSource: floor.aiSource ?? current.aiSource,
    };
  }
  return { ...current, dangerScore: consistentRiskScore(current.verdict, dangerScore) };
}
