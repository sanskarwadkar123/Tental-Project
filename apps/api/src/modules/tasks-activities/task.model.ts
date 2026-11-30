import { Schema, model, models } from "mongoose";
import { workspaceScopedPlugin } from "../workspaces/workspace-context";

export type TaskPriority = "Low" | "Medium" | "High" | "Urgent";
export type TaskStatus = "Todo" | "In Progress" | "Completed" | "Cancelled";

export type TaskRelatedTo =
  | "Client"
  | "Engagement"
  | "Property"
  | "Lease";

export interface ITask {
  title: string;
  description?: string;
  assignedTo: string;
  priority: TaskPriority;
  status: TaskStatus;
  dueDate: Date;
  relatedTo?: TaskRelatedTo;
  relatedId?: Schema.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const taskSchema = new Schema<ITask>(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 3000,
    },
    assignedTo: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
      index: true,
    },
    priority: {
      type: String,
      enum: ["Low", "Medium", "High", "Urgent"],
      default: "Medium",
      index: true,
    },
    status: {
      type: String,
      enum: ["Todo", "In Progress", "Completed", "Cancelled"],
      default: "Todo",
      index: true,
    },
    dueDate: {
      type: Date,
      required: true,
      index: true,
    },
    relatedTo: {
      type: String,
      enum: ["Client", "Engagement", "Property", "Lease"],
    },
    relatedId: {
      type: Schema.Types.ObjectId,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

taskSchema.index({ workspaceId: 1, status: 1, dueDate: 1 });
taskSchema.index({ workspaceId: 1, assignedTo: 1, status: 1 });
taskSchema.index({ workspaceId: 1, relatedTo: 1, relatedId: 1 });

taskSchema.plugin(workspaceScopedPlugin);
const Task = models.Task || model<ITask>("Task", taskSchema);

export default Task;
