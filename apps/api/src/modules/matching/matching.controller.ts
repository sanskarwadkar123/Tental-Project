import { Request, Response, NextFunction } from "express";
import mongoose from "mongoose";

import Match from "./match.model";
import Requirement from "../requirements/requirement.model";
import Property from "../properties/property.model";
import { calculateMatchScore } from "./matching.service";

export async function generateMatches(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const { requirementId } = req.params;

    if (!mongoose.isValidObjectId(requirementId)) {
      res.status(400).json({
        success: false,
        message: "Invalid requirement ID.",
      });
      return;
    }

    const requirement = await Requirement.findById(requirementId);

    if (!requirement) {
      res.status(404).json({
        success: false,
        message: "Requirement not found.",
      });
      return;
    }

    if (requirement.status === "Fulfilled" || requirement.status === "Cancelled") {
      res.status(400).json({
        success: false,
        message: "Cannot generate matches for a fulfilled or cancelled requirement.",
      });
      return;
    }

    const properties = await Property.find({
      status: "Available",
      propertyType: requirement.propertyType,
    });

    const matchResults = properties
      .map(property => {
        const score = calculateMatchScore(requirement, property);

        return {
          requirement: requirement._id,
          property: property._id,
          ...score,
          status: "Suggested" as const,
        };
      })
      .sort((a, b) => b.matchScore - a.matchScore);

    const savedMatches = await Promise.all(
      matchResults.map(match =>
        Match.findOneAndUpdate(
          {
            requirement: match.requirement,
            property: match.property,
          },
          {
            $set: {
              matchScore: match.matchScore,
              scoreBreakdown: match.scoreBreakdown,
              matchNotes: match.matchNotes,
            },
            $setOnInsert: {
              status: "Suggested",
            },
          },
          {
            upsert: true,
            new: true,
            runValidators: true,
          }
        )
      )
    );

    const populatedMatches = await Match.find({
      _id: { $in: savedMatches.map(match => match._id) },
    })
      .populate("requirement", "title preferredLocation propertyType")
      .populate(
        "property",
        "propertyName propertyType locality city carpetArea monthlyRent status"
      )
      .sort({ matchScore: -1 });

    res.status(200).json({
      success: true,
      count: populatedMatches.length,
      message: "Property matches generated successfully.",
      data: populatedMatches,
    });
  } catch (error) {
    next(error);
  }
}

export async function getRequirementMatches(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const { requirementId } = req.params;

    if (!mongoose.isValidObjectId(requirementId)) {
      res.status(400).json({
        success: false,
        message: "Invalid requirement ID.",
      });
      return;
    }

    const matches = await Match.find({
      requirement: requirementId,
    })
      .populate("requirement", "title preferredLocation propertyType")
      .populate(
        "property",
        "propertyName propertyType locality city carpetArea monthlyRent status"
      )
      .sort({ matchScore: -1 });

    res.status(200).json({
      success: true,
      count: matches.length,
      data: matches,
    });
  } catch (error) {
    next(error);
  }
}

export async function updateMatchStatus(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const { id } = req.params;
    const allowedStatuses = [
      "Suggested",
      "Shortlisted",
      "Rejected",
      "Site Visit Planned",
    ];

    if (!mongoose.isValidObjectId(id)) {
      res.status(400).json({
        success: false,
        message: "Invalid match ID.",
      });
      return;
    }

    const { status } = req.body;

    if (!allowedStatuses.includes(status)) {
      res.status(400).json({
        success: false,
        message: "Invalid match status.",
        allowedStatuses,
      });
      return;
    }

    const match = await Match.findByIdAndUpdate(
      id,
      { status },
      { new: true, runValidators: true }
    );

    if (!match) {
      res.status(404).json({
        success: false,
        message: "Match not found.",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Match status updated successfully.",
      data: match,
    });
  } catch (error) {
    next(error);
  }
}

export async function deleteMatch(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      res.status(400).json({
        success: false,
        message: "Invalid match ID.",
      });
      return;
    }

    const match = await Match.findByIdAndDelete(id);

    if (!match) {
      res.status(404).json({
        success: false,
        message: "Match not found.",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Match removed successfully.",
    });
  } catch (error) {
    next(error);
  }
}
