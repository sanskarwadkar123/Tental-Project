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

const router = Router();

router.post(
  "/",
  upload.single("file"),
  verifyUploadedFile,
  uploadDocument
);

router.get("/", getDocuments);
router.get("/:id/download", downloadDocument);
router.get("/:id", getDocumentById);
router.patch("/:id", updateDocument);
router.delete("/:id", deleteDocument);

export default router;
