
import type { Request, Response, NextFunction } from "express";
import mongoose, { type QueryFilter } from "mongoose";

import Lease, { type ILease } from "./lease.model";
import Client from "../clients/client.model";
import Negotiation from "../negotiations/negotiation.model";
import { createLeaseSchema, updateLeaseSchema } from "./lease.validation";

const leasePopulation = [
  { path: "negotiation", select: "title negotiationNumber status" },
  { path: "client", select: "name company email phone" },
  { path: "engagement", select: "title engagementType status" },
  { path: "proposal", select: "title proposalNumber" },
  { path: "property", select: "propertyName locality city" },
];

const tenantLeasePopulation = [
  { path: "negotiation", select: "title negotiationNumber status" },
  { path: "client", select: "name company" },
  { path: "engagement", select: "title engagementType status" },
  { path: "proposal", select: "title proposalNumber" },
  { path: "property", select: "propertyName locality city" },
];

function getPopulation(role: string) {
  return role === "Tenant" ? tenantLeasePopulation : leasePopulation;
}

function sanitizeLease(lease: any, role: string) {
  if (!lease) return lease;

  const result =
    typeof lease.toObject === "function"
      ? lease.toObject()
      : { ...lease };

  if (role === "Tenant") {
    delete result.notes;
  }

  return result;
}

async function getLeaseScope(
  req: Request
): Promise<QueryFilter<ILease> | null> {
  if (!req.user) return null;

  const { id, role } = req.user;

  if (
    ["Super Admin", "Admin", "Manager", "Analyst"].includes(role)
  ) {
    return {};
  }

  if (role === "Consultant") {
    const clientIds = await Client.distinct("_id", {
      assignedConsultant: id,
    });

    return { client: { $in: clientIds } };
  }

  if (role === "Tenant") {
    const clientIds = await Client.distinct("_id", {
      tenantUser: id,
    });

    return { client: { $in: clientIds } };
  }

  return { _id: { $in: [] } };
}

function addMonths(date: Date, months: number): Date {
  const result = new Date(date);
  const day = result.getDate();

  result.setDate(1);
  result.setMonth(result.getMonth() + months);

  const lastDay = new Date(
    result.getFullYear(),
    result.getMonth() + 1,
    0
  ).getDate();

  result.setDate(Math.min(day, lastDay));

  return result;
}

export async function createLease(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const parsed = createLeaseSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid lease information.",
        errors: parsed.error.flatten(),
      });
      return;
    }

    const {
      negotiation: negotiationId,
      startDate,
      ...leaseFields
    } = parsed.data;

    const negotiation = await Negotiation.findById(negotiationId);

    if (!negotiation) {
      res.status(404).json({
        success: false,
        message: "Negotiation not found.",
      });
      return;
    }

    if (negotiation.status !== "Accepted") {
      res.status(400).json({
        success: false,
        message: "Only accepted negotiations can be converted into leases.",
      });
      return;
    }

    const existingLease = await Lease.findOne({
      negotiation: negotiation._id,
    });

    if (existingLease) {
      res.status(409).json({
        success: false,
        message: "A lease already exists for this negotiation.",
      });
      return;
    }

    const populatedNegotiation = await negotiation.populate({
      path: "proposal",
      select: "property",
    });

    const proposal = populatedNegotiation.proposal as any;

    if (!proposal?.property) {
      res.status(400).json({
        success: false,
        message: "The accepted negotiation has no linked property.",
      });
      return;
    }

    const start = new Date(startDate);

    const end = addMonths(
      start,
      negotiation.currentTerms.leaseDurationMonths
    );

    const lockInEnd = addMonths(
      start,
      negotiation.currentTerms.lockInPeriodMonths
    );

    const lease = await Lease.create({
      ...leaseFields,
      status: "Draft",
      negotiation: negotiation._id,
      client: negotiation.client,
      engagement: negotiation.engagement,
      proposal: negotiation.proposal,
      property: proposal.property,
      finalTerms: negotiation.currentTerms.toObject(),
      startDate: start,
      endDate: end,
      lockInEndDate: lockInEnd,
    });

    await lease.populate(leasePopulation);

    res.status(201).json({
      success: true,
      message: "Accepted negotiation converted into lease successfully.",
      data: lease,
    });
  } catch (error) {
    next(error);
  }
}

export async function getLeases(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const scope = await getLeaseScope(req);

    if (!scope) {
      res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
      return;
    }

    const role = req.user!.role;

    const leases = await Lease.find(scope)
      .populate(getPopulation(role))
      .sort({ createdAt: -1 });

    const data = leases.map((lease) =>
      sanitizeLease(lease, role)
    );

    res.status(200).json({
      success: true,
      count: data.length,
      data,
    });
  } catch (error) {
    next(error);
  }
}

export async function getLeaseById(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      res.status(400).json({
        success: false,
        message: "Invalid lease ID.",
      });
      return;
    }

    const scope = await getLeaseScope(req);

    if (!scope) {
      res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
      return;
    }

    const role = req.user!.role;

    const lease = await Lease.findOne({
      _id: req.params.id,
      ...scope,
    }).populate(getPopulation(role));

    if (!lease) {
      res.status(404).json({
        success: false,
        message: "Lease not found.",
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: sanitizeLease(lease, role),
    });
  } catch (error) {
    next(error);
  }
}

export async function updateLease(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      res.status(400).json({
        success: false,
        message: "Invalid lease ID.",
      });
      return;
    }

    const parsed = updateLeaseSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid lease update information.",
        errors: parsed.error.flatten(),
      });
      return;
    }

    const scope = await getLeaseScope(req);

    if (!scope) {
      res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
      return;
    }

    const existing = await Lease.findOne({
      _id: req.params.id,
      ...scope,
    });

    if (!existing) {
      res.status(404).json({
        success: false,
        message: "Lease not found.",
      });
      return;
    }

    const startDate = parsed.data.startDate ?? existing.startDate;
    const endDate = parsed.data.endDate ?? existing.endDate;

    if (endDate <= startDate) {
      res.status(400).json({
        success: false,
        message: "Lease end date must be after start date.",
      });
      return;
    }

    const finalTerms =
      parsed.data.finalTerms ?? existing.finalTerms;

    if (
      finalTerms.lockInPeriodMonths >
        finalTerms.leaseDurationMonths ||
      finalTerms.rentFreePeriodMonths >
        finalTerms.leaseDurationMonths
    ) {
      res.status(400).json({
        success: false,
        message: "Lock-in and rent-free periods cannot exceed lease duration.",
      });
      return;
    }

    const lease = await Lease.findOneAndUpdate(
      { _id: req.params.id, ...scope },
      parsed.data,
      { returnDocument: "after", runValidators: true }
    ).populate(getPopulation(req.user!.role));

    if (!lease) {
      res.status(404).json({
        success: false,
        message: "Lease not found.",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Lease updated successfully.",
      data: sanitizeLease(lease, req.user!.role),
    });
  } catch (error) {
    next(error);
  }
}

export async function deleteLease(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      res.status(400).json({
        success: false,
        message: "Invalid lease ID.",
      });
      return;
    }

    const scope = await getLeaseScope(req);

    if (!scope) {
      res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
      return;
    }

    const lease = await Lease.findOneAndDelete({
      _id: req.params.id,
      ...scope,
    });

    if (!lease) {
      res.status(404).json({
        success: false,
        message: "Lease not found.",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Lease deleted successfully.",
    });
  } catch (error) {
    next(error);
  }
}

function getDaysFromToday(date: Date): number {
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);

  const target = new Date(date);
  target.setUTCHours(0, 0, 0, 0);

  return Math.round(
    (target.getTime() - today.getTime()) /
      (1000 * 60 * 60 * 24)
  );
}

export async function getLeaseMonitoring(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const scope = await getLeaseScope(req);

    if (!scope) {
      res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
      return;
    }

    const role = req.user!.role;

    const leases = await Lease.find({
      ...scope,
      status: { $in: ["Active", "Expired"] },
    })
      .populate(getPopulation(role))
      .sort({ endDate: 1 });

    const expiringLeases: any[] = [];
    const renewalOverdue: any[] = [];
    const upcomingRenewals: any[] = [];
    const lockInEnding: any[] = [];

    let expiredCount = 0;

    for (const lease of leases) {
      const daysUntilExpiry = getDaysFromToday(lease.endDate);

      if (lease.status === "Expired" || daysUntilExpiry < 0) {
        expiredCount++;
      }

      if (lease.status !== "Active" || daysUntilExpiry < 0) {
        continue;
      }

      const leaseData = sanitizeLease(lease, role);

      if (daysUntilExpiry <= 90) {
        expiringLeases.push({
          ...leaseData,
          daysUntilExpiry,
          alertWindow:
            daysUntilExpiry <= 30
              ? "30 days"
              : daysUntilExpiry <= 60
                ? "60 days"
                : "90 days",
        });
      }

      if (lease.renewalNoticeDate) {
        const daysUntilNotice = getDaysFromToday(
          lease.renewalNoticeDate
        );

        if (daysUntilNotice < 0) {
          renewalOverdue.push({
            ...leaseData,
            daysUntilNotice,
          });
        } else if (daysUntilNotice <= 90) {
          upcomingRenewals.push({
            ...leaseData,
            daysUntilNotice,
          });
        }
      }

      if (lease.lockInEndDate) {
        const daysUntilLockInEnds = getDaysFromToday(
          lease.lockInEndDate
        );

        if (
          daysUntilLockInEnds >= 0 &&
          daysUntilLockInEnds <= 90
        ) {
          lockInEnding.push({
            ...leaseData,
            daysUntilLockInEnds,
          });
        }
      }
    }

    res.status(200).json({
      success: true,
      data: {
        summary: {
          expiringWithin30Days: expiringLeases.filter(
            (lease) => lease.daysUntilExpiry <= 30
          ).length,
          expiringWithin60Days: expiringLeases.filter(
            (lease) =>
              lease.daysUntilExpiry > 30 &&
              lease.daysUntilExpiry <= 60
          ).length,
          expiringWithin90Days: expiringLeases.filter(
            (lease) =>
              lease.daysUntilExpiry > 60 &&
              lease.daysUntilExpiry <= 90
          ).length,
          renewalOverdue: renewalOverdue.length,
          upcomingRenewals: upcomingRenewals.length,
          lockInEnding: lockInEnding.length,
          expired: expiredCount,
        },
        expiringLeases,
        renewalOverdue,
        upcomingRenewals,
        lockInEnding,
      },
    });
  } catch (error) {
    next(error);
  }
}
