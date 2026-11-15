import type { Request, Response, NextFunction } from "express";

import Client from "../clients/client.model";
import Engagement from "../engagements/engagement.model";
import Property from "../properties/property.model";
import Lease from "../leases/lease.model";
import Proposal from "../proposals/proposal.model";
import Negotiation from "../negotiations/negotiation.model";
import Requirement from "../requirements/requirement.model";
import SiteVisit from "../site-visits/site-visit.model";

export const getReportOverview = async (
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const [
      totalClients,
      activeClients,
      pendingClients,
      inactiveClients,
      clientTypes,

      totalEngagements,
      activeEngagements,
      completedEngagements,
      onHoldEngagements,
      draftEngagements,
      engagementTypes,

      totalProperties,
      availableProperties,
      underNegotiationProperties,
      leasedProperties,
      unavailableProperties,
      propertiesByCity,
      propertiesByType,

      totalLeases,
      draftLeases,
      pendingSignatureLeases,
      activeLeases,
      expiredLeases,
      terminatedLeases,
      renewedLeases,
      leaseFinancials,

      totalProposals,
      draftProposals,
      sentProposals,
      underReviewProposals,
      acceptedProposals,
      rejectedProposals,
      expiredProposals,
      proposalFinancials,

      totalNegotiations,
      draftNegotiations,
      submittedNegotiations,
      counteredNegotiations,
      acceptedNegotiations,
      rejectedNegotiations,
      withdrawnNegotiations,
      negotiationMetrics,
      offersByParty,

      totalRequirements,
      draftRequirements,
      activeRequirements,
      onHoldRequirements,
      fulfilledRequirements,
      cancelledRequirements,
      requirementsByPropertyType,
      requirementsByLocation,
      requirementMetrics,

      totalSiteVisits,
      scheduledSiteVisits,
      completedSiteVisits,
      cancelledSiteVisits,
      visitsByConsultant,
      visitsByMonth,
      siteVisitMetrics,
      feedbackCount,
    ] = await Promise.all([
      // Client analytics
      Client.countDocuments(),
      Client.countDocuments({ status: "Active" }),
      Client.countDocuments({ status: "Pending" }),
      Client.countDocuments({ status: "Inactive" }),
      Client.aggregate([
        { $group: { _id: "$clientType", count: { $sum: 1 } } },
      ]),

      // Engagement analytics
      Engagement.countDocuments(),
      Engagement.countDocuments({ status: "Active" }),
      Engagement.countDocuments({ status: "Completed" }),
      Engagement.countDocuments({ status: "On Hold" }),
      Engagement.countDocuments({ status: "Draft" }),
      Engagement.aggregate([
        { $group: { _id: "$engagementType", count: { $sum: 1 } } },
      ]),

      // Property analytics
      Property.countDocuments(),
      Property.countDocuments({ status: "Available" }),
      Property.countDocuments({ status: "Under Negotiation" }),
      Property.countDocuments({ status: "Leased" }),
      Property.countDocuments({ status: "Unavailable" }),
      Property.aggregate([
        { $group: { _id: "$city", count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]),
      Property.aggregate([
        { $group: { _id: "$propertyType", count: { $sum: 1 } } },
      ]),

      // Lease analytics
      Lease.countDocuments(),
      Lease.countDocuments({ status: "Draft" }),
      Lease.countDocuments({ status: "Pending Signature" }),
      Lease.countDocuments({ status: "Active" }),
      Lease.countDocuments({ status: "Expired" }),
      Lease.countDocuments({ status: "Terminated" }),
      Lease.countDocuments({ status: "Renewed" }),
      Lease.aggregate([
        {
          $group: {
            _id: null,
            averageMonthlyRent: { $avg: "$finalTerms.monthlyRent" },
            totalMonthlyRent: { $sum: "$finalTerms.monthlyRent" },
            averageSecurityDeposit: {
              $avg: "$finalTerms.securityDeposit",
            },
          },
        },
      ]),

      // Proposal analytics
      Proposal.countDocuments(),
      Proposal.countDocuments({ status: "Draft" }),
      Proposal.countDocuments({ status: "Sent" }),
      Proposal.countDocuments({ status: "Under Review" }),
      Proposal.countDocuments({ status: "Accepted" }),
      Proposal.countDocuments({ status: "Rejected" }),
      Proposal.countDocuments({ status: "Expired" }),
      Proposal.aggregate([
        {
          $group: {
            _id: null,
            averageMonthlyRent: { $avg: "$monthlyRent" },
            totalMonthlyRent: { $sum: "$monthlyRent" },
            averageSecurityDeposit: { $avg: "$securityDeposit" },
          },
        },
      ]),

      // Negotiation analytics
      Negotiation.countDocuments(),
      Negotiation.countDocuments({ status: "Draft" }),
      Negotiation.countDocuments({ status: "Submitted" }),
      Negotiation.countDocuments({ status: "Countered" }),
      Negotiation.countDocuments({ status: "Accepted" }),
      Negotiation.countDocuments({ status: "Rejected" }),
      Negotiation.countDocuments({ status: "Withdrawn" }),
      Negotiation.aggregate([
        {
          $group: {
            _id: null,
            totalOfferRounds: {
              $sum: { $size: { $ifNull: ["$offerHistory", []] } },
            },
            averageOffersPerNegotiation: {
              $avg: { $size: { $ifNull: ["$offerHistory", []] } },
            },
            averageMonthlyRent: { $avg: "$currentTerms.monthlyRent" },
            averageSecurityDeposit: {
              $avg: "$currentTerms.securityDeposit",
            },
          },
        },
      ]),
      Negotiation.aggregate([
        { $unwind: "$offerHistory" },
        {
          $group: {
            _id: "$offerHistory.submittedBy",
            count: { $sum: 1 },
          },
        },
        { $sort: { count: -1 } },
      ]),

      // Requirement analytics
      Requirement.countDocuments(),
      Requirement.countDocuments({ status: "Draft" }),
      Requirement.countDocuments({ status: "Active" }),
      Requirement.countDocuments({ status: "On Hold" }),
      Requirement.countDocuments({ status: "Fulfilled" }),
      Requirement.countDocuments({ status: "Cancelled" }),
      Requirement.aggregate([
        { $group: { _id: "$propertyType", count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]),
      Requirement.aggregate([
        { $group: { _id: "$preferredLocation", count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]),
      Requirement.aggregate([
        {
          $group: {
            _id: null,
            averageMinimumArea: { $avg: "$minimumArea" },
            averageMaximumArea: { $avg: "$maximumArea" },
            averageMinimumBudget: { $avg: "$minimumBudget" },
            averageMaximumBudget: { $avg: "$maximumBudget" },
            averageEmployeeCount: { $avg: "$employeeCount" },
          },
        },
      ]),

      // Site visit analytics
      SiteVisit.countDocuments(),
      SiteVisit.countDocuments({ status: "Scheduled" }),
      SiteVisit.countDocuments({ status: "Completed" }),
      SiteVisit.countDocuments({ status: "Cancelled" }),
      SiteVisit.aggregate([
        {
          $group: {
            _id: "$assignedConsultant",
            count: { $sum: 1 },
          },
        },
        { $sort: { count: -1 } },
      ]),
      SiteVisit.aggregate([
        {
          $group: {
            _id: {
              $dateToString: {
                format: "%Y-%m",
                date: "$visitDate",
              },
            },
            count: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      SiteVisit.aggregate([
        {
          $group: {
            _id: null,
            averageDurationMinutes: { $avg: "$durationMinutes" },
          },
        },
      ]),
      SiteVisit.countDocuments({
        clientFeedback: { $exists: true, $ne: "" },
      }),
    ]);

    const leaseFinancialSummary = leaseFinancials[0] ?? {
      averageMonthlyRent: 0,
      totalMonthlyRent: 0,
      averageSecurityDeposit: 0,
    };

    const proposalFinancialSummary = proposalFinancials[0] ?? {
      averageMonthlyRent: 0,
      totalMonthlyRent: 0,
      averageSecurityDeposit: 0,
    };

    const proposalAcceptanceRate =
      totalProposals > 0
        ? Number(((acceptedProposals / totalProposals) * 100).toFixed(2))
        : 0;

    const negotiationSummary = negotiationMetrics[0] ?? {
      totalOfferRounds: 0,
      averageOffersPerNegotiation: 0,
      averageMonthlyRent: 0,
      averageSecurityDeposit: 0,
    };

    const tenantSideOffers = offersByParty
      .filter(
        (item: { _id: string; count: number }) =>
          item._id === "Tenant" || item._id === "Tenant Representative"
      )
      .reduce(
        (total: number, item: { _id: string; count: number }) =>
          total + item.count,
        0
      );

    const landlordSideOffers = offersByParty
      .filter(
        (item: { _id: string; count: number }) =>
          item._id === "Landlord" ||
          item._id === "Property Representative"
      )
      .reduce(
        (total: number, item: { _id: string; count: number }) =>
          total + item.count,
        0
      );

    const requirementSummary = requirementMetrics[0] ?? {
      averageMinimumArea: 0,
      averageMaximumArea: 0,
      averageMinimumBudget: 0,
      averageMaximumBudget: 0,
      averageEmployeeCount: 0,
    };

    const siteVisitSummary = siteVisitMetrics[0] ?? {
      averageDurationMinutes: 0,
    };

    res.status(200).json({
      success: true,
      message: "Reports overview generated successfully.",
      data: {
        clients: {
          total: totalClients,
          active: activeClients,
          pending: pendingClients,
          inactive: inactiveClients,
          byType: clientTypes,
        },
        engagements: {
          total: totalEngagements,
          active: activeEngagements,
          completed: completedEngagements,
          onHold: onHoldEngagements,
          draft: draftEngagements,
          byType: engagementTypes,
        },
        properties: {
          total: totalProperties,
          available: availableProperties,
          underNegotiation: underNegotiationProperties,
          leased: leasedProperties,
          unavailable: unavailableProperties,
          byCity: propertiesByCity,
          byType: propertiesByType,
        },
        leases: {
          total: totalLeases,
          draft: draftLeases,
          pendingSignature: pendingSignatureLeases,
          active: activeLeases,
          expired: expiredLeases,
          terminated: terminatedLeases,
          renewed: renewedLeases,
          financials: leaseFinancialSummary,
        },
        proposals: {
          total: totalProposals,
          draft: draftProposals,
          sent: sentProposals,
          underReview: underReviewProposals,
          accepted: acceptedProposals,
          rejected: rejectedProposals,
          expired: expiredProposals,
          acceptanceRate: proposalAcceptanceRate,
          financials: proposalFinancialSummary,
        },
        negotiations: {
          total: totalNegotiations,
          draft: draftNegotiations,
          submitted: submittedNegotiations,
          countered: counteredNegotiations,
          accepted: acceptedNegotiations,
          rejected: rejectedNegotiations,
          withdrawn: withdrawnNegotiations,
          totalOfferRounds: negotiationSummary.totalOfferRounds,
          averageOffersPerNegotiation:
            negotiationSummary.averageOffersPerNegotiation,
          averageMonthlyRent: negotiationSummary.averageMonthlyRent,
          averageSecurityDeposit:
            negotiationSummary.averageSecurityDeposit,
          tenantSideOffers,
          landlordSideOffers,
          offersByParty,
        },
        requirements: {
          total: totalRequirements,
          draft: draftRequirements,
          active: activeRequirements,
          onHold: onHoldRequirements,
          fulfilled: fulfilledRequirements,
          cancelled: cancelledRequirements,
          byPropertyType: requirementsByPropertyType,
          byLocation: requirementsByLocation,
          metrics: requirementSummary,
        },
        siteVisits: {
          total: totalSiteVisits,
          scheduled: scheduledSiteVisits,
          completed: completedSiteVisits,
          cancelled: cancelledSiteVisits,
          byConsultant: visitsByConsultant,
          byMonth: visitsByMonth,
          averageDurationMinutes:
            siteVisitSummary.averageDurationMinutes,
          feedbackCount,
        },
      },
    });
  } catch (error) {
    next(error);
  }
};
