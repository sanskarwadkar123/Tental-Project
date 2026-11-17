import { z } from "zod";

const objectIdSchema = z.string().regex(
  /^[a-fA-F0-9]{24}$/,
  "Invalid consultant ID"
);

export const createClientSchema = z.object({
  name: z.string()
    .trim()
    .min(2, "Name must contain at least 2 characters")
    .max(100),

  company: z.string()
    .trim()
    .min(2, "Company name must contain at least 2 characters")
    .max(150),

  email: z.string()
    .trim()
    .email("Enter a valid email address")
    .max(254)
    .transform(value => value.toLowerCase()),

  phone: z.string()
    .trim()
    .regex(
      /^(?:\+91[-\s]?)?[6-9]\d{9}$/,
      "Enter a valid Indian mobile number"
    ),

  status: z.enum(["Active", "Pending", "Inactive"])
    .optional()
    .default("Pending"),

  clientType: z.enum(["Individual", "Company"])
    .optional()
    .default("Company"),

  contactPerson: z.string().trim().max(100).optional(),
  industry: z.string().trim().max(100).optional(),

  website: z.string()
    .trim()
    .max(255)
    .refine(
      value => value === "" || /^(https?:\/\/)?([a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}(:\d+)?(\/.*)?$/.test(value),
      "Enter a valid website address"
    )
    .optional(),

  address: z.string().trim().max(500).optional(),

  gstNumber: z.string()
    .trim()
    .transform(value => value.toUpperCase())
    .refine(
      value => value === "" || /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(value),
      "Enter a valid 15-character GSTIN"
    )
    .optional(),

  assignedConsultant: objectIdSchema.nullable().optional(),
});

export const updateClientSchema = createClientSchema
  .partial()
  .refine(data => Object.keys(data).length > 0, {
    message: "At least one field must be provided",
  });