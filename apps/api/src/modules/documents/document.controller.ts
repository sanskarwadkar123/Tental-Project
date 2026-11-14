import type { Request, Response, NextFunction } from "express";
import mongoose from "mongoose";
import fs from "node:fs/promises";
import path from "node:path";

import DocumentModel from "./document.model";
import {
  createDocumentSchema,
  updateDocumentSchema,
} from "./document.validation";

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
      await fs.unlink(req.file.path).catch(() => undefined);

      res.status(400).json({
        success: false,
        message: "Invalid document information.",
        errors: validation.error.flatten(),
      });
      return;
    }

    const document = await DocumentModel.create({
      ...validation.data,
      originalName: path.basename(req.file.originalname),
      storedName: req.file.filename,
      mimeType: req.file.mimetype,
      size: req.file.size,
      storagePath: req.file.path,
    });

    res.status(201).json({
      success: true,
      message: "Document uploaded successfully.",
      data: document,
    });
  } catch (error) {
    if (req.file?.path) {
      await fs.unlink(req.file.path).catch(() => undefined);
    }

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

    const filter: Record<string, unknown> = {};

    if (typeof req.query.category === "string") {
      filter.category = req.query.category;
    }

    if (typeof req.query.relatedTo === "string") {
      filter.relatedTo = req.query.relatedTo;
    }

    if (typeof req.query.relatedId === "string") {
      if (!mongoose.isValidObjectId(req.query.relatedId)) {
        res.status(400).json({
          success: false,
          message: "Invalid related record ID.",
        });
        return;
      }

      filter.relatedId = req.query.relatedId;
    }

    if (typeof req.query.search === "string" && req.query.search.trim()) {
      const search = req.query.search.trim().slice(0, 100);
      const escapedSearch = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

      filter.$or = [
        { title: { $regex: escapedSearch, $options: "i" } },
        { originalName: { $regex: escapedSearch, $options: "i" } },
        { description: { $regex: escapedSearch, $options: "i" } },
      ];
    }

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
      data: documents,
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

    const document = await DocumentModel.findById(id);

    if (!document) {
      res.status(404).json({
        success: false,
        message: "Document not found.",
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: document,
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

    const document = await DocumentModel.findById(id).select("+storagePath");

    if (!document) {
      res.status(404).json({
        success: false,
        message: "Document not found.",
      });
      return;
    }

    try {
      await fs.access(document.storagePath);
    } catch {
      res.status(404).json({
        success: false,
        message: "Stored file could not be found.",
      });
      return;
    }

    res.download(
      document.storagePath,
      path.basename(document.originalName),
      error => {
        if (error && !res.headersSent) {
          next(error);
        }
      }
    );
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

    const document = await DocumentModel.findByIdAndUpdate(
      id,
      validation.data,
      {
        new: true,
        runValidators: true,
      }
    );

    if (!document) {
      res.status(404).json({
        success: false,
        message: "Document not found.",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Document updated successfully.",
      data: document,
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

    const document = await DocumentModel.findById(id).select("+storagePath");

    if (!document) {
      res.status(404).json({
        success: false,
        message: "Document not found.",
      });
      return;
    }

    await document.deleteOne();

    await fs.unlink(document.storagePath).catch(error => {
      console.error("Document file cleanup failed:", error);
    });

    res.status(200).json({
      success: true,
      message: "Document deleted successfully.",
    });
  } catch (error) {
    next(error);
  }
}
