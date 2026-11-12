import { z } from "zod";

const requirementFields = {
  title: z.string()
    .trim()
    .min(2, "Title must contain at least 2 characters")
    .max(150),

  client: z.string()
    .regex(/^[a-fA-F0-9]{24}$/, "Invalid client ID"),

  engagement: z.string()
    .regex(/^[a-fA-F0-9]{24}$/, "Invalid engagement ID"),

  propertyType: z.enum([
    "Office",
    "Retail",
    "Industrial",
    "Coworking",
    "Other",
  ]),

  preferredLocation: z.string()
    .trim()
    .min(2, "Enter a preferred location")
    .max(200),

  minimumArea: z.coerce.number()
    .positive("Minimum area must be greater than zero"),

  maximumArea: z.coerce.number()
    .positive("Maximum area must be greater than zero"),

  minimumBudget: z.coerce.number()
    .min(0, "Minimum budget cannot be negative"),

  maximumBudget: z.coerce.number()
    .positive("Maximum budget must be greater than zero"),

  employeeCount: z.coerce.number()
    .int("Employee count must be a whole number")
    .positive("Employee count must be greater than zero"),

  moveInDate: z.coerce.date().optional(),

  status: z.enum([
    "Draft",
    "Active",
    "On Hold",
    "Fulfilled",
    "Cancelled",
  ]).optional().default("Draft"),

  notes: z.string()
    .trim()
    .max(2000)
    .optional(),
};

export const createRequirementSchema = z.object(requirementFields)
  .refine(
    data => data.minimumArea <= data.maximumArea,
    {
      message: "Minimum area cannot exceed maximum area",
      path: ["minimumArea"],
    }
  )
  .refine(
    data => data.minimumBudget <= data.maximumBudget,
    {
      message: "Minimum budget cannot exceed maximum budget",
      path: ["minimumBudget"],
    }
  );

export const updateRequirementSchema = z.object({
  title: requirementFields.title.optional(),
  client: requirementFields.client.optional(),
  engagement: requirementFields.engagement.optional(),
  propertyType: requirementFields.propertyType.optional(),
  preferredLocation: requirementFields.preferredLocation.optional(),
  minimumArea: requirementFields.minimumArea.optional(),
  maximumArea: requirementFields.maximumArea.optional(),
  minimumBudget: requirementFields.minimumBudget.optional(),
  maximumBudget: requirementFields.maximumBudget.optional(),
  employeeCount: requirementFields.employeeCount.optional(),
  moveInDate: requirementFields.moveInDate,
  status: z.enum(["Draft", "Active", "On Hold", "Fulfilled", "Cancelled"]).optional(),
  notes: requirementFields.notes,
})
  .refine(data => Object.keys(data).length > 0, {
    message: "At least one field must be provided",
  })
  .refine(
    data =>
      data.minimumArea === undefined ||
      data.maximumArea === undefined ||
      data.minimumArea <= data.maximumArea,
    {
      message: "Minimum area cannot exceed maximum area",
      path: ["minimumArea"],
    }
  )
  .refine(
    data =>
      data.minimumBudget === undefined ||
      data.maximumBudget === undefined ||
      data.minimumBudget <= data.maximumBudget,
    {
      message: "Minimum budget cannot exceed maximum budget",
      path: ["minimumBudget"],
    }
  );

