import type { Request, Response, NextFunction } from "express";

import User from "./user.model";

export async function listWorkspaceUsers(
  _req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const users = await User.find()
      .select("_id name email role status createdAt")
      .sort({ createdAt: -1 })
      .limit(200);

    res.status(200).json({
      success: true,
      count: users.length,
      data: users,
    });
  } catch (error) {
    next(error);
  }
}
