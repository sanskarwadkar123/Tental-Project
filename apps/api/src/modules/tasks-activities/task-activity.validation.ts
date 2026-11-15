import { z } from "zod";

const relatedFields = {
  relatedTo: z.enum([
    "Client",
    "Engagement",
    "Property",
    "Lease",
  ]).optional(),

  relatedId: z.string()
    .regex(/^[a-fA-F0-9]{24}$/, "Invalid related record ID")
    .optional(),
};

const relationshipSchema = {
  ...relatedFields,
};

export const createTaskSchema = z.object({
  title: z.string().trim().min(2).max(150),
  description: z.string().trim().max(3000).optional(),

  assignedTo: z.string().trim().min(2).max(100),

  priority: z.enum([
    "Low",
    "Medium",
    "High",
    "Urgent",
  ]).optional().default("Medium"),

  status: z.enum([
    "Todo",
    "In Progress",
    "Completed",
    "Cancelled",
  ]).optional().default("Todo"),

  dueDate: z.coerce.date(),

  ...relationshipSchema,
}).refine(
  data => Boolean(data.relatedTo) === Boolean(data.relatedId),
  {
    message: "Related record type and ID must be provided together",
    path: ["relatedId"],
  }
);

export const updateTaskSchema = z.object({
  title: z.string().trim().min(2).max(150).optional(),
  description: z.string().trim().max(3000).optional(),
  assignedTo: z.string().trim().min(2).max(100).optional(),

  priority: z.enum([
    "Low",
    "Medium",
    "High",
    "Urgent",
  ]).optional(),

  status: z.enum([
    "Todo",
    "In Progress",
    "Completed",
    "Cancelled",
  ]).optional(),

  dueDate: z.coerce.date().optional(),

  ...relatedFields,
}).refine(
  data => Object.keys(data).length > 0,
  { message: "At least one field must be provided" }
);

export const createActivitySchema = z.object({
  type: z.enum([
    "Call",
    "Meeting",
    "Email",
    "Note",
    "Site Visit",
    "Task Update",
    "Other",
  ]),

  subject: z.string().trim().min(2).max(150),
  description: z.string().trim().max(3000).optional(),
  activityDate: z.coerce.date(),
  performedBy: z.string().trim().min(2).max(100),

  ...relatedFields,

  task: z.string()
    .regex(/^[a-fA-F0-9]{24}$/, "Invalid task ID")
    .optional(),
}).refine(
  data => Boolean(data.relatedTo) === Boolean(data.relatedId),
  {
    message: "Related record type and ID must be provided together",
    path: ["relatedId"],
  }
);

export const updateActivitySchema = z.object({
  type: createActivitySchema.shape.type.optional(),
  subject: createActivitySchema.shape.subject.optional(),
  description: createActivitySchema.shape.description,
  activityDate: createActivitySchema.shape.activityDate.optional(),
  performedBy: createActivitySchema.shape.performedBy.optional(),

  ...relatedFields,

  task: createActivitySchema.shape.task,
}).refine(
  data => Object.keys(data).length > 0,
  { message: "At least one field must be provided" }
);
