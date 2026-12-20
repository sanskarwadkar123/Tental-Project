import { AsyncLocalStorage } from "node:async_hooks";
import { Schema, Types } from "mongoose";

export const LEGACY_WORKSPACE_ID = "000000000000000000000001";
export const LEGACY_WORKSPACE_NAME = "Tenant Workspace";

const workspaceStorage = new AsyncLocalStorage<string>();

export function getCurrentWorkspaceId(): string | undefined {
  return workspaceStorage.getStore();
}

export function runWithWorkspace<T>(workspaceId: string, callback: () => T): T {
  if (!Types.ObjectId.isValid(workspaceId)) {
    throw new Error("A valid workspace ID is required.");
  }
  return workspaceStorage.run(workspaceId, callback);
}

export function runWithoutWorkspace<T>(callback: () => T): T {
  return workspaceStorage.exit(callback);
}

function workspaceConstraint(workspaceId: string) {
  if (workspaceId === LEGACY_WORKSPACE_ID) {
    return {
      $or: [
        { workspaceId: new Types.ObjectId(LEGACY_WORKSPACE_ID) },
        { workspaceId: { $exists: false } },
      ],
    };
  }
  return { workspaceId: new Types.ObjectId(workspaceId) };
}

function applyWorkspaceFilter(filter: Record<string, unknown>, workspaceId: string) {
  return { $and: [filter, workspaceConstraint(workspaceId)] };
}

/**
 * Adds an implicit workspace boundary to every normal model query. Legacy
 * records without workspaceId remain visible only inside the original workspace.
 */
export function workspaceScopedPlugin(schema: Schema) {
  schema.add({
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: "Workspace",
      default: function workspaceIdDefault() {
        return new Types.ObjectId(getCurrentWorkspaceId() ?? LEGACY_WORKSPACE_ID);
      },
      index: true,
      immutable: true,
    },
  });

  schema.pre("save", function enforceWorkspaceOnWrite() {
    const workspaceId = getCurrentWorkspaceId();
    if (!workspaceId) return;
    const currentId = new Types.ObjectId(workspaceId);
    if (this.isNew || !this.workspaceId) {
      this.workspaceId = currentId;
      return;
    }
    if (String(this.workspaceId) !== workspaceId) {
      throw new Error("A record cannot be moved to another workspace.");
    }
  });

  const scopedOperations = [
    "find",
    "findOne",
    "distinct",
    "countDocuments",
    "updateOne",
    "updateMany",
    "findOneAndUpdate",
    "findOneAndDelete",
    "findOneAndReplace",
    "replaceOne",
    "deleteOne",
    "deleteMany",
  ] as const;

  for (const operation of scopedOperations) {
    schema.pre(operation, function applyWorkspaceQueryScope() {
      const workspaceId = getCurrentWorkspaceId();
      if (!workspaceId) return;

      this.setQuery(applyWorkspaceFilter(this.getFilter(), workspaceId));

      // `workspaceId` is immutable in the schema. The scoped filter remains
      // the authority for updates; do not let a patch move records between teams.
      const update = this.getUpdate();
      if (update && !Array.isArray(update)) {
        const updateDocument = update as Record<string, unknown>;
        const isReplacement = Object.keys(updateDocument).every(key => !key.startsWith("$"));
        if (isReplacement) {
          this.setUpdate({ ...updateDocument, workspaceId: new Types.ObjectId(workspaceId) });
        } else {
          for (const value of Object.values(updateDocument)) {
            if (value && typeof value === "object" && !Array.isArray(value)) {
              delete (value as Record<string, unknown>).workspaceId;
            }
          }
          this.setUpdate(updateDocument);
        }
        if (this.getOptions().upsert) {
          this.setUpdate({
            ...(this.getUpdate() as Record<string, unknown>),
            $setOnInsert: {
              ...(((this.getUpdate() as Record<string, unknown>).$setOnInsert as Record<string, unknown> | undefined) ?? {}),
              workspaceId: new Types.ObjectId(workspaceId),
            },
          });
        }
      }
    });
  }

  schema.pre("insertMany", function applyWorkspaceOnInsertMany(docs: unknown) {
    const workspaceId = getCurrentWorkspaceId();
    if (!workspaceId || !Array.isArray(docs)) return;
    const currentId = new Types.ObjectId(workspaceId);
    for (const doc of docs) {
      if (doc && typeof doc === "object") {
        (doc as Record<string, unknown>).workspaceId = currentId;
      }
    }
  });

  schema.pre("aggregate", function applyWorkspaceAggregateScope() {
    const workspaceId = getCurrentWorkspaceId();
    if (!workspaceId) return;

    const pipeline = this.pipeline();
    const first = pipeline[0] as unknown as Record<string, unknown> | undefined;
    const firstStage = first ? Object.keys(first)[0] : undefined;
    const insertionIndex = ["$geoNear", "$search", "$vectorSearch", "$changeStream"].includes(firstStage ?? "") ? 1 : 0;
    pipeline.splice(insertionIndex, 0, { $match: workspaceConstraint(workspaceId) });
  });
}
