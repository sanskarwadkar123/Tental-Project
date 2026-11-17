import type { Request, Response, NextFunction } from "express";

import { loginSchema, acceptInvitationSchema } from "./user.validation";
import { loginUser } from "./auth.service";
import { acceptInvitation } from "./invitation.service";

export async function login(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const parsed = loginSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid login information.",
        errors: parsed.error.flatten(),
      });
      return;
    }

    const result = await loginUser(parsed.data);

    if (!result) {
      res.status(401).json({
        success: false,
        message: "Invalid email or password.",
      });
      return;
    }

    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

export async function acceptInvitationController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const parsed = acceptInvitationSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid invitation registration information.",
        errors: parsed.error.flatten(),
      });
      return;
    }

    const result = await acceptInvitation(parsed.data);

    if (!result.success) {
      res.status(409).json(result);
      return;
    }

    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
}