import type { Request, Response, NextFunction } from "express";
import fs from "node:fs/promises";

interface FileSignature {
  mime: string;
  extensions: string[];
  matches: (buffer: Buffer) => boolean;
}

const signatures: FileSignature[] = [
  {
    mime: "application/pdf",
    extensions: [".pdf"],
    matches: (buffer) =>
      buffer.subarray(0, 5).toString("ascii") === "%PDF-",
  },
  {
    mime: "image/jpeg",
    extensions: [".jpg", ".jpeg"],
    matches: (buffer) =>
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff,
  },
  {
    mime: "image/png",
    extensions: [".png"],
    matches: (buffer) =>
      buffer.subarray(0, 8).equals(
        Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
      ),
  },
];

export async function verifyUploadedFile(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  if (!req.file) {
    next();
    return;
  }

  try {
    const handle = await fs.open(req.file.path, "r");
    const buffer = Buffer.alloc(8);

    try {
      await handle.read(buffer, 0, 8, 0);
    } finally {
      await handle.close();
    }

    const detected = signatures.find(signature =>
      signature.matches(buffer)
    );

    const extension = req.file.originalname
      .toLowerCase()
      .slice(req.file.originalname.lastIndexOf("."));

    if (
      !detected ||
      !detected.extensions.includes(extension) ||
      detected.mime !== req.file.mimetype
    ) {
      await fs.unlink(req.file.path).catch(() => undefined);

      res.status(400).json({
        success: false,
        message: "File content, extension or MIME type is invalid.",
      });
      return;
    }

    next();
  } catch (error) {
    await fs.unlink(req.file.path).catch(() => undefined);
    next(error);
  }
}
