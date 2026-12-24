import { Types } from "mongoose";
import type { Readable } from "node:stream";
import mongoose from "mongoose";

function documentBucket(): mongoose.mongo.GridFSBucket {
  const database = mongoose.connection.db;
  if (!database) {
    throw new Error("Document storage is unavailable until MongoDB is connected.");
  }
  return new mongoose.mongo.GridFSBucket(database, { bucketName: "documents" });
}

export function storeDocument(
  contents: Buffer,
  filename: string,
  contentType: string,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const upload = documentBucket().openUploadStream(filename, {
      metadata:{contentType},
    });
    upload.once("error", reject);
    upload.once("finish", () => resolve(String(upload.id)));
    upload.end(contents);
  });
}

export function readStoredDocument(storageId: string): Readable {
  if (!Types.ObjectId.isValid(storageId)) {
    throw new Error("Stored document reference is invalid.");
  }
  return documentBucket().openDownloadStream(new Types.ObjectId(storageId));
}

export async function removeStoredDocument(storageId: string): Promise<void> {
  if (!Types.ObjectId.isValid(storageId)) {
    throw new Error("Stored document reference is invalid.");
  }
  await documentBucket().delete(new Types.ObjectId(storageId));
}
