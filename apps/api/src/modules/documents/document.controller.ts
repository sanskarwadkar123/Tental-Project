import type { Request, Response, NextFunction } from "express";
import mongoose from "mongoose";
import { createReadStream } from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";
import { pipeline } from "node:stream/promises";

import DocumentModel from "./document.model";
import {
  canAccessDocument,
  canAccessRelatedRecord,
  documentScope,
} from "./document.access";
import {
  createDocumentSchema,
  updateDocumentSchema,
} from "./document.validation";
import {
  readStoredDocument,
  removeStoredDocument,
  storeDocument,
} from "./document.storage";

function publicDocument<T extends { toObject?: () => Record<string, unknown> }>(
  document: T
): Record<string, unknown> {
  const result: Record<string, unknown> =
    typeof document.toObject === "function"
      ? document.toObject()
      : { ...document };
  delete result.storagePath;
  delete result.storageId;
  return result;
}

// UPLOAD DOCUMENT
export async function uploadDocument(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.file) {
      res.status(400).json({
        success: false,
        message: "Please select a file to upload.",
      });
      return;
    }

    const validation = createDocumentSchema.safeParse(req.body);

    if (!validation.success) {
      res.status(400).json({
        success: false,
        message: "Invalid document information.",
        errors: validation.error.flatten(),
      });
      return;
    }

    if (validation.data.relatedTo && validation.data.relatedId) {
      const allowed = await canAccessRelatedRecord(
        req,
        validation.data.relatedTo,
        validation.data.relatedId,
        "write"
      );
      if (!allowed) {
        res.status(404).json({
          success: false,
          message: "Related record not found.",
        });
        return;
      }
    } else if (
      req.user?.role !== "Super Admin" &&
      req.user?.role !== "Admin" &&
      req.user?.role !== "Manager"
    ) {
      res.status(400).json({
        success: false,
        message: "A permitted related record is required.",
      });
      return;
    }

    if (!req.file.buffer) {
      res.status(400).json({
        success: false,
        message: "The uploaded file could not be read.",
      });
      return;
    }

    const storageId = await storeDocument(
      req.file.buffer,
      path.basename(req.file.originalname),
      req.file.mimetype,
    );

    let document;
    try {
      document = await DocumentModel.create({
        ...validation.data,
        originalName: path.basename(req.file.originalname),
        storedName: `${storageId}${path.extname(req.file.originalname).toLowerCase()}`,
        mimeType: req.file.mimetype,
        size: req.file.size,
        storageId,
      });
    } catch (error) {
      await removeStoredDocument(storageId).catch(() => undefined);
      throw error;
    }

    res.status(201).json({
      success: true,
      message: "Document uploaded successfully.",
      data: publicDocument(document),
    });
  } catch (error) {
    next(error);
  }
}

// GET ALL DOCUMENTS
export async function getDocuments(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 10));
    const skip = (page - 1) * limit;

    const scope = await documentScope(req);
    if (scope === null) {
      res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
      return;
    }
    const filters: Record<string, unknown>[] = [scope as Record<string, unknown>];

    if (typeof req.query.category === "string") {
      filters.push({ category: req.query.category });
    }

    if (typeof req.query.relatedTo === "string") {
      filters.push({ relatedTo: req.query.relatedTo });
    }

    if (typeof req.query.relatedId === "string") {
      if (!mongoose.isValidObjectId(req.query.relatedId)) {
        res.status(400).json({
          success: false,
          message: "Invalid related record ID.",
        });
        return;
      }

      filters.push({ relatedId: req.query.relatedId });
    }

    if (typeof req.query.search === "string" && req.query.search.trim()) {
      const search = req.query.search.trim().slice(0, 100);
      const escapedSearch = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

      filters.push({
        $or: [
          { title: { $regex: escapedSearch, $options: "i" } },
          { originalName: { $regex: escapedSearch, $options: "i" } },
          { description: { $regex: escapedSearch, $options: "i" } },
        ],
      });
    }

    const filter = { $and: filters };

    const [documents, total] = await Promise.all([
      DocumentModel.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),

      DocumentModel.countDocuments(filter),
    ]);

    res.status(200).json({
      success: true,
      count: documents.length,
      total,
      page,
      totalPages: Math.ceil(total / limit),
      data: documents.map(publicDocument),
    });
  } catch (error) {
    next(error);
  }
}

// GET DOCUMENT BY ID
export async function getDocumentById(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      res.status(400).json({
        success: false,
        message: "Invalid document ID.",
      });
      return;
    }

    const scope = await documentScope(req);
    const document = scope
      ? await DocumentModel.findOne({ _id: id, ...scope })
      : null;

    if (!document) {
      res.status(404).json({
        success: false,
        message: "Document not found.",
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: publicDocument(document),
    });
  } catch (error) {
    next(error);
  }
}

// DOWNLOAD DOCUMENT
export async function downloadDocument(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      res.status(400).json({
        success: false,
        message: "Invalid document ID.",
      });
      return;
    }

    const scope = await documentScope(req);
    const document = scope
      ? await DocumentModel.findOne({ _id: id, ...scope }).select("+storagePath +storageId")
      : null;

    if (!document) {
      res.status(404).json({
        success: false,
        message: "Document not found.",
      });
      return;
    }

    const hasStoredId = Boolean(document.storageId);
    if (!hasStoredId && !document.storagePath) {
      res.status(404).json({
        success: false,
        message: "Stored file could not be found.",
      });
      return;
    }

    res.type(document.mimeType);
    res.attachment(path.basename(document.originalName));
    try {
      if (hasStoredId && document.storageId) {
        await pipeline(readStoredDocument(document.storageId), res);
      } else if (document.storagePath) {
        await fs.access(document.storagePath);
        await pipeline(createReadStream(document.storagePath), res);
      }
    } catch (error) {
      if (!res.headersSent) {
        res.removeHeader("Content-Type");
        res.removeHeader("Content-Disposition");
        res.status(404).json({
          success: false,
          message: "Stored file could not be found.",
        });
      } else {
        next(error);
      }
    }
  } catch (error) {
    next(error);
  }
}

// UPDATE DOCUMENT METADATA
export async function updateDocument(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      res.status(400).json({
        success: false,
        message: "Invalid document ID.",
      });
      return;
    }

    const validation = updateDocumentSchema.safeParse(req.body);

    if (!validation.success) {
      res.status(400).json({
        success: false,
        message: "Invalid document information.",
        errors: validation.error.flatten(),
      });
      return;
    }

    const scope = await documentScope(req);
    const document = scope
      ? await DocumentModel.findOne({ _id: id, ...scope })
      : null;

    if (!document) {
      res.status(404).json({
        success: false,
        message: "Document not found.",
      });
      return;
    }

    if (!(await canAccessDocument(req, document, "write"))) {
      res.status(404).json({
        success: false,
        message: "Document not found.",
      });
      return;
    }

    Object.assign(document, validation.data);
    await document.save();

    res.status(200).json({
      success: true,
      message: "Document updated successfully.",
      data: publicDocument(document),
    });
  } catch (error) {
    next(error);
  }
}

// DELETE DOCUMENT
export async function deleteDocument(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      res.status(400).json({
        success: false,
        message: "Invalid document ID.",
      });
      return;
    }

    const scope = await documentScope(req);
    const document = scope
      ? await DocumentModel.findOne({ _id: id, ...scope }).select("+storagePath +storageId")
      : null;

    if (!document) {
      res.status(404).json({
        success: false,
        message: "Document not found.",
      });
      return;
    }

    if (!(await canAccessDocument(req, document, "delete"))) {
      res.status(404).json({
        success: false,
        message: "Document not found.",
      });
      return;
    }

    if (document.storageId) {
      await removeStoredDocument(document.storageId);
    } else if (document.storagePath) {
      await fs.unlink(document.storagePath).catch(error => {
        console.error("Document file cleanup failed:", error);
      });
    }

    await document.deleteOne();

    res.status(200).json({
      success: true,
      message: "Document deleted successfully.",
    });
  } catch (error) {
    next(error);
  }
}
