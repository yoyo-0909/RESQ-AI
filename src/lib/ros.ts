import { RiskCategory, RosFactors, RosWeights } from '../types/resq';

export const DEFAULT_ROS_WEIGHTS: RosWeights = {
  humanImpact: 0.30,
  urgency: 0.20,
  dangerSeverity: 0.15,
  timeSensitivity: 0.15,
  infrastructureImpact: 0.10,
  evidenceConfidence: 0.10,
};

export function clampScore(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Number(value.toFixed(1))));
}

/**
 * Normalizes ROS weights so they always sum to 1.0 even if a user adjusts sliders independently.
 */
export function normalizeRosWeights(weights: RosWeights): RosWeights {
  const sum =
    Math.max(0, weights.humanImpact) +
    Math.max(0, weights.urgency) +
    Math.max(0, weights.dangerSeverity) +
    Math.max(0, weights.timeSensitivity) +
    Math.max(0, weights.infrastructureImpact) +
    Math.max(0, weights.evidenceConfidence);

  if (sum <= 0.0001) {
    return { ...DEFAULT_ROS_WEIGHTS };
  }

  return {
    humanImpact: Number((Math.max(0, weights.humanImpact) / sum).toFixed(4)),
    urgency: Number((Math.max(0, weights.urgency) / sum).toFixed(4)),
    dangerSeverity: Number((Math.max(0, weights.dangerSeverity) / sum).toFixed(4)),
    timeSensitivity: Number((Math.max(0, weights.timeSensitivity) / sum).toFixed(4)),
    infrastructureImpact: Number((Math.max(0, weights.infrastructureImpact) / sum).toFixed(4)),
    evidenceConfidence: Number((Math.max(0, weights.evidenceConfidence) / sum).toFixed(4)),
  };
}

export interface RosCalculationOutput {
  score: number;
  riskCategory: RiskCategory;
  normalizedWeights: RosWeights;
  contributions: {
    factor: keyof RosFactors;
    label: string;
    rawValue: number;
    weight: number;
    weightedContribution: number;
  }[];
  primaryDrivers: string[];
}

/**
 * Computes the dynamic Rescue Opportunity Score (ROS):
 * ROS = 0.30H + 0.20U + 0.15D + 0.15T + 0.10I + 0.10C (with configurable normalized weights).
 */
export function calculateRescueOpportunityScore(
  factors: RosFactors,
  weights: RosWeights = DEFAULT_ROS_WEIGHTS
): RosCalculationOutput {
  const w = normalizeRosWeights(weights);

  const clamped: RosFactors = {
    humanImpact: clampScore(factors.humanImpact),
    urgency: clampScore(factors.urgency),
    dangerSeverity: clampScore(factors.dangerSeverity),
    timeSensitivity: clampScore(factors.timeSensitivity),
    infrastructureImpact: clampScore(factors.infrastructureImpact),
    evidenceConfidence: clampScore(factors.evidenceConfidence),
  };

  const contributions = [
    {
      factor: 'humanImpact' as const,
      label: 'Estimated Human Impact (H)',
      rawValue: clamped.humanImpact,
      weight: w.humanImpact,
      weightedContribution: Number((clamped.humanImpact * w.humanImpact).toFixed(2)),
    },
    {
      factor: 'urgency' as const,
      label: 'Urgency (U)',
      rawValue: clamped.urgency,
      weight: w.urgency,
      weightedContribution: Number((clamped.urgency * w.urgency).toFixed(2)),
    },
    {
      factor: 'dangerSeverity' as const,
      label: 'Danger Severity (D)',
      rawValue: clamped.dangerSeverity,
      weight: w.dangerSeverity,
      weightedContribution: Number((clamped.dangerSeverity * w.dangerSeverity).toFixed(2)),
    },
    {
      factor: 'timeSensitivity' as const,
      label: 'Time Sensitivity (T)',
      rawValue: clamped.timeSensitivity,
      weight: w.timeSensitivity,
      weightedContribution: Number((clamped.timeSensitivity * w.timeSensitivity).toFixed(2)),
    },
    {
      factor: 'infrastructureImpact' as const,
      label: 'Infrastructure Impact (I)',
      rawValue: clamped.infrastructureImpact,
      weight: w.infrastructureImpact,
      weightedContribution: Number((clamped.infrastructureImpact * w.infrastructureImpact).toFixed(2)),
    },
    {
      factor: 'evidenceConfidence' as const,
      label: 'Evidence Confidence (C)',
      rawValue: clamped.evidenceConfidence,
      weight: w.evidenceConfidence,
      weightedContribution: Number((clamped.evidenceConfidence * w.evidenceConfidence).toFixed(2)),
    },
  ];

  const total = clampScore(
    contributions.reduce((acc, item) => acc + item.weightedContribution, 0)
  );

  const riskCategory = classifyRiskCategory(total);

  const primaryDrivers = [...contributions]
    .sort((a, b) => b.weightedContribution - a.weightedContribution)
    .slice(0, 3)
    .map(
      (c) =>
        `${c.label}: ${c.rawValue}/100 (${(c.weight * 100).toFixed(0)}% weight -> +${c.weightedContribution.toFixed(1)})`
    );

  return {
    score: total,
    riskCategory,
    normalizedWeights: w,
    contributions,
    primaryDrivers,
  };
}

export function classifyRiskCategory(rosScore: number): RiskCategory {
  if (rosScore >= 80) return 'Critical';
  if (rosScore >= 65) return 'High';
  if (rosScore >= 50) return 'Elevated';
  if (rosScore >= 35) return 'Moderate';
  return 'Low';
}

export function riskSymbol(category: RiskCategory): string {
  switch (category) {
    case 'Critical':
      return '▲';
    case 'High':
      return '◆';
    case 'Elevated':
      return '■';
    case 'Moderate':
      return '●';
    case 'Low':
      return '○';
  }
}
