import type { IRequirement } from "../requirements/requirement.model";
import type { IProperty } from "../properties/property.model";

export interface MatchScoreResult {
  matchScore: number;
  scoreBreakdown: {
    location: number;
    propertyType: number;
    area: number;
    budget: number;
  };
  matchNotes: string;
}

const WEIGHTS = {
  location: 30,
  propertyType: 25,
  area: 25,
  budget: 20,
};

function normalize(value: string): string {
  return value.trim().toLowerCase();
}

function calculateLocationScore(
  preferredLocation: string,
  locality: string,
  city: string
): number {
  const preferred = normalize(preferredLocation);
  const propertyLocality = normalize(locality);
  const propertyCity = normalize(city);

  if (!preferred) return 0;

  const locations = preferred
    .split(",")
    .map(normalize)
    .filter(Boolean);

  if (
    locations.some(
      location =>
        location === propertyLocality ||
        location === propertyCity
    )
  ) {
    return 100;
  }

  if (
    locations.some(
      location =>
        propertyLocality.includes(location) ||
        location.includes(propertyLocality) ||
        propertyCity.includes(location) ||
        location.includes(propertyCity)
    )
  ) {
    return 75;
  }

  return 0;
}

function calculatePropertyTypeScore(
  requiredType: string,
  actualType: string
): number {
  return normalize(requiredType) === normalize(actualType)
    ? 100
    : 0;
}

function calculateAreaScore(
  minimumArea: number,
  maximumArea: number,
  carpetArea: number
): number {
  if (carpetArea >= minimumArea && carpetArea <= maximumArea) {
    return 100;
  }

  if (carpetArea < minimumArea) {
    return Math.max(0, (carpetArea / minimumArea) * 100);
  }

  if (carpetArea > maximumArea) {
    return Math.max(0, (maximumArea / carpetArea) * 100);
  }

  return 0;
}

function calculateBudgetScore(
  minimumBudget: number,
  maximumBudget: number,
  monthlyRent: number
): number {
  if (monthlyRent >= minimumBudget && monthlyRent <= maximumBudget) {
    return 100;
  }

  if (monthlyRent > maximumBudget) {
    return Math.max(0, (maximumBudget / monthlyRent) * 100);
  }

  if (monthlyRent < minimumBudget) {
    return Math.max(0, (monthlyRent / minimumBudget) * 100);
  }

  return 0;
}

export function calculateMatchScore(
  requirement: IRequirement,
  property: IProperty
): MatchScoreResult {
  const location = calculateLocationScore(
    requirement.preferredLocation,
    property.locality,
    property.city
  );

  const propertyType = calculatePropertyTypeScore(
    requirement.propertyType,
    property.propertyType
  );

  const area = calculateAreaScore(
    requirement.minimumArea,
    requirement.maximumArea,
    property.carpetArea
  );

  const budget = calculateBudgetScore(
    requirement.minimumBudget,
    requirement.maximumBudget,
    property.monthlyRent
  );

  const matchScore = Math.round(
    (location * WEIGHTS.location +
      propertyType * WEIGHTS.propertyType +
      area * WEIGHTS.area +
      budget * WEIGHTS.budget) / 100
  );

  const matchNotes = [
    `Location compatibility: ${location}/100.`,
    `Property type compatibility: ${propertyType}/100.`,
    `Area compatibility: ${Math.round(area)}/100.`,
    `Budget compatibility: ${Math.round(budget)}/100.`,
  ].join(" ");

  return {
    matchScore,
    scoreBreakdown: {
      location: Math.round(location),
      propertyType,
      area: Math.round(area),
      budget: Math.round(budget),
    },
    matchNotes,
  };
}
