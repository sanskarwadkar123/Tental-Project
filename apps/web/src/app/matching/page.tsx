
"use client";

import { apiFetch } from "@/lib/api";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Building2,
  MapPin,
  IndianRupee,
  Ruler,
  Search,
  RefreshCw,
  Target,
  CheckCircle2,
  AlertCircle,
  Users,
  CalendarDays,
} from "lucide-react";

import WorkspaceShell from "@/components/layout/workspace-shell";
import { useAuth } from "@/components/auth/auth-provider";
import Button from "@/components/ui/button";
import Card from "@/components/ui/card";
import Badge from "@/components/ui/badge";
import Select from "@/components/ui/select";
import Input from "@/components/ui/input";
import Modal from "@/components/ui/modal";

type MatchStatus =
  | "Suggested"
  | "Shortlisted"
  | "Rejected"
  | "Site Visit Planned";

interface Requirement {
  _id: string;
  title: string;
  propertyType: string;
  preferredLocation: string;
  minimumArea: number;
  maximumArea: number;
  minimumBudget: number;
  maximumBudget: number;
  status: string;
  client?: {
    name: string;
    company?: string;
  };
}

interface Property {
  _id: string;
  propertyName: string;
  propertyType: string;
  locality: string;
  city: string;
  carpetArea: number;
  monthlyRent: number;
  status: string;
}

interface Match {
  _id: string;
  requirement: Requirement | string;
  property: Property | string;
  matchScore: number;
  scoreBreakdown: {
    location: number;
    propertyType: number;
    area: number;
    budget: number;
  };
  matchNotes?: string;
  status: MatchStatus;
}

const API_URL = process.env.NEXT_PUBLIC_API_URL;

const statusOptions = [
  { label: "Suggested", value: "Suggested" },
  { label: "Shortlisted", value: "Shortlisted" },
  { label: "Rejected", value: "Rejected" },
  { label: "Site Visit Planned", value: "Site Visit Planned" },
];

function formatCurrency(value: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value);
}

function scoreVariant(score: number) {
  if (score >= 80) return "success";
  if (score >= 60) return "info";
  if (score >= 40) return "warning";
  return "danger";
}

function statusVariant(status: MatchStatus) {
  switch (status) {
    case "Shortlisted":
      return "success";
    case "Site Visit Planned":
      return "info";
    case "Rejected":
      return "danger";
    default:
      return "neutral";
  }
}

export default function MatchingPage() {
  const { user } = useAuth();
  const canGenerateMatches = ["Super Admin", "Admin", "Manager", "Consultant"].includes(user?.role || "");
  const canUpdateMatchStatus = ["Super Admin", "Admin", "Manager", "Consultant", "Tenant"].includes(user?.role || "");
  const [requirements, setRequirements] = useState<Requirement[]>([]);
  const [selectedRequirementId, setSelectedRequirementId] = useState("");
  const [matches, setMatches] = useState<Match[]>([]);

  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");

  const [detailsOpen, setDetailsOpen] = useState(false);
  const [selectedMatch, setSelectedMatch] = useState<Match | null>(null);

  const selectedRequirement = requirements.find(
    (item) => item._id === selectedRequirementId
  );

  const loadRequirements = useCallback(async () => {
    try {
      setError("");

      if (!API_URL) {
        throw new Error("API URL is not configured.");
      }

      const response = await apiFetch(`${API_URL}/requirements`);
      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to load requirements.");
      }

      const activeRequirements = (result.data as Requirement[]).filter(
        (item) => item.status === "Active"
      );

      setRequirements(activeRequirements);

      setSelectedRequirementId((current) => {
        if (current && activeRequirements.some((item) => item._id === current)) {
          return current;
        }

        return activeRequirements[0]?._id || "";
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load requirements."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const loadMatches = useCallback(async () => {
    if (!API_URL || !selectedRequirementId) {
      setMatches([]);
      return;
    }

    try {
      setError("");

      const response = await apiFetch(
        `${API_URL}/matching/requirements/${selectedRequirementId}`
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to load matches.");
      }

      setMatches(result.data as Match[]);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load matches."
      );
    }
  }, [selectedRequirementId]);

  useEffect(() => {
    void loadRequirements();
  }, [loadRequirements]);

  useEffect(() => {
    void loadMatches();
  }, [loadMatches]);

  async function generateMatches() {
    if (!selectedRequirementId || !API_URL) return;

    try {
      setGenerating(true);
      setError("");
      setSuccess("");

      const response = await apiFetch(
        `${API_URL}/matching/requirements/${selectedRequirementId}/generate`,
        { method: "POST" }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to generate matches.");
      }

      await loadMatches();

      setSuccess(
        `${result.count} matching properties generated successfully.`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to generate matches."
      );
    } finally {
      setGenerating(false);
    }
  }

  async function updateStatus(matchId: string, status: MatchStatus) {
    if (!API_URL) return;

    try {
      setError("");
      setSuccess("");

      const response = await apiFetch(
        `${API_URL}/matching/${matchId}/status`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status }),
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to update match status.");
      }

      setMatches((current) =>
        current.map((item) =>
          item._id === matchId ? { ...item, status } : item
        )
      );

      setSuccess("Match status updated successfully.");

      if (selectedMatch?._id === matchId) {
        setSelectedMatch((current) =>
          current ? { ...current, status } : current
        );
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update status."
      );
    }
  }

  const filteredMatches = useMemo(() => {
    return matches.filter((match) => {
      const property =
        typeof match.property === "object" ? match.property : null;

      if (!property) return false;

      const searchText = [
        property.propertyName,
        property.locality,
        property.city,
        property.propertyType,
      ]
        .join(" ")
        .toLowerCase();

      const matchesSearch = searchText.includes(search.toLowerCase());

      const matchesStatus =
        statusFilter === "All" || match.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [matches, search, statusFilter]);

  const shortlistedCount = matches.filter(
    (item) => item.status === "Shortlisted"
  ).length;

  const averageScore =
    matches.length > 0
      ? Math.round(
          matches.reduce((total, item) => total + item.matchScore, 0) /
            matches.length
        )
      : 0;

  function openDetails(match: Match) {
    setSelectedMatch(match);
    setDetailsOpen(true);
  }

  return (
    <WorkspaceShell>
      <div className="page-container matching-page">
        <div className="page-header">
          <div>
            <span className="eyebrow">PROPERTY INTELLIGENCE</span>
            <h1>Matching & Shortlists</h1>
            <p>
              Discover suitable properties based on your tenant requirements.
            </p>
          </div>

          <Button
            variant="outline"
            onClick={() => {
              void loadRequirements();
              void loadMatches();
            }}
          >
            <RefreshCw size={16} />
            Refresh
          </Button>
        </div>

        {error && (
          <div className="matching-message matching-error">
            <AlertCircle size={17} />
            {error}
          </div>
        )}

        {success && (
          <div className="matching-message matching-success">
            <CheckCircle2 size={17} />
            {success}
          </div>
        )}

        <Card className="matching-requirement-card">
          <div className="matching-requirement-header">
            <div>
              <span className="eyebrow">MATCHING CONFIGURATION</span>
              <h2>Select Tenant Requirement</h2>
              <p>
                Choose an active requirement to discover compatible properties.
              </p>
            </div>
            <div className="matching-target-icon">
              <Target size={23} />
            </div>
          </div>

          <div className="matching-requirement-controls">
            <div className="matching-requirement-select">
              <Select
                label="Tenant requirement"
                value={selectedRequirementId}
                onChange={(event) =>
                  setSelectedRequirementId(event.target.value)
                }
                options={requirements.map((item) => ({
                  label: item.title,
                  value: item._id,
                }))}
                placeholder="Select a requirement"
                disabled={loading}
              />
            </div>

            {canGenerateMatches && <Button
              onClick={generateMatches}
              loading={generating}
              disabled={!selectedRequirementId || loading}
            >
              <Target size={17} />
              Generate Matches
            </Button>}
          </div>

          {selectedRequirement && (
            <div className="matching-requirement-summary">
              <div>
                <span>Property type</span>
                <strong>{selectedRequirement.propertyType}</strong>
              </div>
              <div>
                <span>Preferred location</span>
                <strong>{selectedRequirement.preferredLocation}</strong>
              </div>
              <div>
                <span>Required area</span>
                <strong>
                  {selectedRequirement.minimumArea.toLocaleString("en-IN")}–
                  {selectedRequirement.maximumArea.toLocaleString("en-IN")}{" "}
                  sq.ft.
                </strong>
              </div>
              <div>
                <span>Monthly budget</span>
                <strong>
                  {formatCurrency(selectedRequirement.minimumBudget)} –{" "}
                  {formatCurrency(selectedRequirement.maximumBudget)}
                </strong>
              </div>
            </div>
          )}

          {!loading && requirements.length === 0 && (
            <p className="matching-empty-note">
              No active requirements found. Create an active requirement first.
            </p>
          )}
        </Card>

        <div className="matching-stats-grid">
          <Card className="matching-stat-card">
            <div className="matching-stat-icon">
              <Building2 size={19} />
            </div>
            <span>Total Matches</span>
            <strong>{matches.length}</strong>
            <small>Generated properties</small>
          </Card>

          <Card className="matching-stat-card">
            <div className="matching-stat-icon">
              <CheckCircle2 size={19} />
            </div>
            <span>Shortlisted</span>
            <strong>{shortlistedCount}</strong>
            <small>Selected properties</small>
          </Card>

          <Card className="matching-stat-card">
            <div className="matching-stat-icon">
              <Target size={19} />
            </div>
            <span>Average Match Score</span>
            <strong>{averageScore}%</strong>
            <small>Across generated matches</small>
          </Card>
        </div>

        <Card className="matching-results-card">
          <div className="matching-results-header">
            <div>
              <h2>Property Matches</h2>
              <p>
                Review compatibility scores and manage your property shortlist.
              </p>
            </div>

            <Badge variant="info">
              {filteredMatches.length} Results
            </Badge>
          </div>

          <div className="matching-filters">
            <div className="matching-search">
              <Search size={17} />
              <Input
                placeholder="Search properties, locality or city..."
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </div>

            <div className="matching-status-filter">
              <Select
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value)}
                options={[
                  { label: "All statuses", value: "All" },
                  ...statusOptions,
                ]}
                placeholder="Filter status"
              />
            </div>
          </div>

          {loading ? (
            <div className="matching-empty-state">
              Loading requirements...
            </div>
          ) : !selectedRequirementId ? (
            <div className="matching-empty-state">
              Select an active requirement to view property matches.
            </div>
          ) : filteredMatches.length === 0 ? (
            <div className="matching-empty-state">
              <Target size={35} />
              <h3>No property matches found</h3>
              <p>
                Generate matches for this requirement to discover suitable
                properties.
              </p>
              {canGenerateMatches && <Button
                onClick={generateMatches}
                loading={generating}
                disabled={generating}
              >
                Generate Matches
              </Button>}
            </div>
          ) : (
            <div className="matching-list">
              {filteredMatches.map((match) => {
                const property = match.property as Property;

                return (
                  <div className="matching-property-card" key={match._id}>
                    <div className="matching-property-main">
                      <div className="matching-property-icon">
                        <Building2 size={23} />
                      </div>

                      <div className="matching-property-info">
                        <div className="matching-property-title-row">
                          <h3>{property.propertyName}</h3>
                          <Badge variant={statusVariant(match.status)}>
                            {match.status}
                          </Badge>
                        </div>

                        <div className="matching-property-location">
                          <MapPin size={14} />
                          {property.locality}, {property.city}
                        </div>

                        <div className="matching-property-facts">
                          <span>
                            <Ruler size={14} />
                            {property.carpetArea.toLocaleString("en-IN")} sq.ft.
                          </span>
                          <span>
                            <IndianRupee size={14} />
                            {formatCurrency(property.monthlyRent)}/month
                          </span>
                          <span>
                            <Building2 size={14} />
                            {property.propertyType}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="matching-score-section">
                      <span>Compatibility</span>
                      <strong className="matching-score-value">
                        {match.matchScore}%
                      </strong>
                      <div className="matching-score-track">
                        <div
                          className="matching-score-fill"
                          style={{ width: `${match.matchScore}%` }}
                        />
                      </div>
                      <Badge variant={scoreVariant(match.matchScore)}>
                        {match.matchScore >= 80
                          ? "Excellent match"
                          : match.matchScore >= 60
                            ? "Good match"
                            : match.matchScore >= 40
                              ? "Fair match"
                              : "Low match"}
                      </Badge>
                    </div>

                    <div className="matching-property-actions">
                      <Button
                        variant="outline"
                        onClick={() => openDetails(match)}
                      >
                        View Details
                      </Button>

                      {canUpdateMatchStatus && <Select
                        value={match.status}
                        onChange={(event) =>
                          void updateStatus(
                            match._id,
                            event.target.value as MatchStatus
                          )
                        }
                        options={statusOptions}
                        aria-label={`Update status for ${property.propertyName}`}
                      />}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <Modal
          isOpen={detailsOpen}
          onClose={() => setDetailsOpen(false)}
          title="Property Match Details"
          description="Property compatibility and matching analysis."
          size="lg"
        >
          {selectedMatch &&
            typeof selectedMatch.property === "object" && (
              <div className="matching-details">
                <div className="matching-details-heading">
                  <div>
                    <h3>{selectedMatch.property.propertyName}</h3>
                    <p>
                      {selectedMatch.property.locality},{" "}
                      {selectedMatch.property.city}
                    </p>
                  </div>
                  <Badge variant={scoreVariant(selectedMatch.matchScore)}>
                    {selectedMatch.matchScore}% Match
                  </Badge>
                </div>

                <div className="matching-details-grid">
                  <div>
                    <span>Property type</span>
                    <strong>{selectedMatch.property.propertyType}</strong>
                  </div>
                  <div>
                    <span>Carpet area</span>
                    <strong>
                      {selectedMatch.property.carpetArea.toLocaleString(
                        "en-IN"
                      )}{" "}
                      sq.ft.
                    </strong>
                  </div>
                  <div>
                    <span>Monthly rent</span>
                    <strong>
                      {formatCurrency(selectedMatch.property.monthlyRent)}
                    </strong>
                  </div>
                  <div>
                    <span>Property availability</span>
                    <strong>{selectedMatch.property.status}</strong>
                  </div>
                </div>

                <h4>Compatibility breakdown</h4>

                {(
                  [
                    ["Location", selectedMatch.scoreBreakdown.location],
                    ["Property type", selectedMatch.scoreBreakdown.propertyType],
                    ["Area", selectedMatch.scoreBreakdown.area],
                    ["Budget", selectedMatch.scoreBreakdown.budget],
                  ] as [string, number][]
                ).map(([label, score]) => (
                  <div className="matching-breakdown-item" key={label}>
                    <div>
                      <span>{label}</span>
                      <strong>{score}%</strong>
                    </div>
                    <div className="matching-score-track">
                      <div
                        className="matching-score-fill"
                        style={{ width: `${score}%` }}
                      />
                    </div>
                  </div>
                ))}

                {selectedMatch.matchNotes && (
                  <div className="matching-notes">
                    <h4>Matching analysis</h4>
                    <p>{selectedMatch.matchNotes}</p>
                  </div>
                )}

                {canUpdateMatchStatus && <div className="matching-details-footer">
                  <Select
                    label="Manage match status"
                    value={selectedMatch.status}
                    onChange={(event) =>
                      void updateStatus(
                        selectedMatch._id,
                        event.target.value as MatchStatus
                      )
                    }
                    options={statusOptions}
                  />
                </div>}
              </div>
            )}
        </Modal>
      </div>
    </WorkspaceShell>
  );
}
