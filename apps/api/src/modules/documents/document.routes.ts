import { Router } from "express";

import {
  uploadDocument,
  getDocuments,
  getDocumentById,
  downloadDocument,
  updateDocument,
  deleteDocument,
} from "./document.controller";

import upload from "./document.upload";
import { verifyUploadedFile } from "./document.file-verification";
import { requireRoles } from "../users/auth.middleware";

const router = Router();
const documentWriters = [
  "Super Admin",
  "Admin",
  "Manager",
  "Consultant",
  "Tenant",
] as const;
const documentDeleters = [
  "Super Admin",
  "Admin",
  "Manager",
  "Consultant",
] as const;

router.post(
  "/",
  requireRoles(...documentWriters),
  upload.single("file"),
  verifyUploadedFile,
  uploadDocument
);

router.get("/", getDocuments);
router.get("/:id/download", downloadDocument);
router.get("/:id", getDocumentById);
router.patch("/:id", requireRoles(...documentWriters), updateDocument);
router.delete("/:id", requireRoles(...documentDeleters), deleteDocument);

export default router;
