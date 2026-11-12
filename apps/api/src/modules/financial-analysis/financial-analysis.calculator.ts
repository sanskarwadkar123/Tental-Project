export interface FinancialCalculationInput {
  monthlyRent: number;
  maintenanceCharges: number;
  securityDeposit: number;
  leaseDurationMonths: number;
  rentFreePeriodMonths: number;
  rentEscalationPercentage: number;
  escalationFrequencyMonths: number;
  brokerageFee: number;
  additionalOneTimeCharges: number;
}

export interface FinancialCalculationResult {
  baseRent: number;
  rentAfterFreePeriod: number;
  totalRent: number;
  totalMaintenance: number;
  securityDeposit: number;
  brokerageFee: number;
  additionalOneTimeCharges: number;
  totalLeaseCost: number;
  averageMonthlyCost: number;
  effectiveMonthlyCost: number;
}

export function calculateLeaseCost(
  input: FinancialCalculationInput
): FinancialCalculationResult {
  const {
    monthlyRent,
    maintenanceCharges,
    securityDeposit,
    leaseDurationMonths,
    rentFreePeriodMonths,
    rentEscalationPercentage,
    escalationFrequencyMonths,
    brokerageFee,
    additionalOneTimeCharges,
  } = input;

  let baseRent = 0;
  let totalRent = 0;

  for (let month = 1; month <= leaseDurationMonths; month++) {
    const escalationCount = Math.floor(
      (month - 1) / escalationFrequencyMonths
    );

    const currentMonthlyRent =
      monthlyRent *
      Math.pow(1 + rentEscalationPercentage / 100, escalationCount);

    baseRent += currentMonthlyRent;

    if (month > rentFreePeriodMonths) {
      totalRent += currentMonthlyRent;
    }
  }

  // Maintenance remains payable throughout the lease.
  const totalMaintenance =
    maintenanceCharges * leaseDurationMonths;

  const rentAfterFreePeriod = baseRent - totalRent;

  // Includes refundable security deposit as a cash commitment.
  const totalLeaseCost =
    totalRent +
    totalMaintenance +
    securityDeposit +
    brokerageFee +
    additionalOneTimeCharges;

  // Average monthly cash commitment, including one-time charges.
  const averageMonthlyCost =
    totalLeaseCost / leaseDurationMonths;

  // Monthly occupancy cost, excluding deposit and other one-time charges.
  const effectiveMonthlyCost =
    (totalRent + totalMaintenance) / leaseDurationMonths;

  return {
    baseRent: Math.round(baseRent),
    rentAfterFreePeriod: Math.round(rentAfterFreePeriod),
    totalRent: Math.round(totalRent),
    totalMaintenance: Math.round(totalMaintenance),
    securityDeposit: Math.round(securityDeposit),
    brokerageFee: Math.round(brokerageFee),
    additionalOneTimeCharges: Math.round(additionalOneTimeCharges),
    totalLeaseCost: Math.round(totalLeaseCost),
    averageMonthlyCost: Math.round(averageMonthlyCost),
    effectiveMonthlyCost: Math.round(effectiveMonthlyCost),
  };
}
