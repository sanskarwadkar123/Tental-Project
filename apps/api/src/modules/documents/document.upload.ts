import multer from "multer";
import path from "node:path";

const allowedTypes: Record<string, string[]> = {
  "application/pdf": [".pdf"],
  "image/jpeg": [".jpg", ".jpeg"],
  "image/png": [".png"],
};

const fileFilter: multer.Options["fileFilter"] = (
  _req,
  file,
  callback
) => {
  const extension = path.extname(file.originalname).toLowerCase();
  const validExtensions = allowedTypes[file.mimetype] || [];

  if (!validExtensions.includes(extension)) {
    callback(new Error("Unsupported file type. Only PDF, JPG and PNG are allowed."));
    return;
  }

  callback(null, true);
};

const upload = multer({
  storage: multer.memoryStorage(),
  fileFilter,
  limits: {
    // Vercel Functions cap the entire request body at 4.5 MB. Keep file bytes
    // below that ceiling so multipart headers and document metadata fit too.
    fileSize: 4 * 1024 * 1024,
    files: 1,
  },
});

export default upload;
