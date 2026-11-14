import { z } from "zod";

const relatedToValues = [
  "Client",
  "Engagement",
  "Property",
  "Lease",
] as const;

export const createDocumentSchema = z.object({
  title: z.string()
    .trim()
    .min(2, "Document title must contain at least 2 characters")
    .max(150),

  category: z.enum([
    "Agreement",
    "Lease",
    "Proposal",
    "KYC",
    "Financial",
    "Property",
    "Legal",
    "Other",
  ]),

  description: z.string()
    .trim()
    .max(1000)
    .optional(),

  relatedTo: z.enum(relatedToValues).optional(),

  relatedId: z.string()
    .regex(/^[a-fA-F0-9]{24}$/, "Invalid related record ID")
    .optional(),
}).refine(
  data => Boolean(data.relatedTo) === Boolean(data.relatedId),
  {
    message: "Related record type and ID must be provided together",
    path: ["relatedId"],
  }
);

export const updateDocumentSchema = z.object({
  title: z.string()
    .trim()
    .min(2)
    .max(150)
    .optional(),

  category: z.enum([
    "Agreement",
    "Lease",
    "Proposal",
    "KYC",
    "Financial",
    "Property",
    "Legal",
    "Other",
  ]).optional(),

  description: z.string()
    .trim()
    .max(1000)
    .optional(),
}).refine(data => Object.keys(data).length > 0, {
  message: "At least one field must be provided",
});
