import { Router } from "express";

import { requireRoles } from "./auth.middleware";
import { listWorkspaceUsers } from "./user.controller";

const router = Router();

router.get("/", requireRoles("Super Admin", "Admin"), listWorkspaceUsers);

export default router;
