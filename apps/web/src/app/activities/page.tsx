
"use client";

import { apiFetch } from "@/lib/api";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Activity,
  Calendar,
  CheckCircle2,
  Clock,
  ListTodo,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";

import WorkspaceShell from "@/components/layout/workspace-shell";
import { useAuth } from "@/components/auth/auth-provider";

type TaskPriority = "Low" | "Medium" | "High" | "Urgent";
type TaskStatus = "Todo" | "In Progress" | "Completed" | "Cancelled";

type ActivityType =
  | "Call"
  | "Meeting"
  | "Email"
  | "Note"
  | "Site Visit"
  | "Task Update"
  | "Other";

type RelatedType = "Client" | "Engagement" | "Property" | "Lease";

interface Task {
  _id: string;
  title: string;
  description?: string;
  assignedTo: string;
  priority: TaskPriority;
  status: TaskStatus;
  dueDate: string;
  relatedTo?: RelatedType;
  relatedId?: string;
  createdAt?: string;
}

interface ActivityRecord {
  _id: string;
  type: ActivityType;
  subject: string;
  description?: string;
  activityDate: string;
  performedBy: string;
  relatedTo?: RelatedType;
  relatedId?: string;
  task?: string | {
    _id: string;
    title: string;
    status: TaskStatus;
    priority: TaskPriority;
  };
  createdAt?: string;
}

interface BusinessRecordOption { type: RelatedType; id: string; label: string }

type Tab = "tasks" | "activities";

const API_URL = process.env.NEXT_PUBLIC_API_URL;

const taskStatuses: TaskStatus[] = [
  "Todo",
  "In Progress",
  "Completed",
  "Cancelled",
];

const priorities: TaskPriority[] = [
  "Low",
  "Medium",
  "High",
  "Urgent",
];

const activityTypes: ActivityType[] = [
  "Call",
  "Meeting",
  "Email",
  "Note",
  "Site Visit",
  "Task Update",
  "Other",
];

const relatedTypes: RelatedType[] = [
  "Client",
  "Engagement",
  "Property",
  "Lease",
];

const inputClass =
  "w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2.5 text-sm text-white outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20";

const labelClass = "mb-1.5 block text-sm font-medium text-slate-300";

function dateInput(value?: string) {
  if (!value) return "";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  const local = new Date(
    date.getTime() - date.getTimezoneOffset() * 60000
  );

  return local.toISOString().slice(0, 16);
}

function displayDate(value?: string) {
  if (!value) return "—";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleString();
}

function isOverdue(task: Task) {
  return (
    new Date(task.dueDate).getTime() < Date.now() &&
    task.status !== "Completed" &&
    task.status !== "Cancelled"
  );
}

function badgeClass(value: string) {
  const styles: Record<string, string> = {
    Completed: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
    "In Progress": "bg-blue-500/10 text-blue-400 border-blue-500/20",
    Todo: "bg-slate-500/10 text-slate-300 border-slate-500/20",
    Cancelled: "bg-red-500/10 text-red-400 border-red-500/20",
    Low: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
    Medium: "bg-blue-500/10 text-blue-400 border-blue-500/20",
    High: "bg-amber-500/10 text-amber-400 border-amber-500/20",
    Urgent: "bg-red-500/10 text-red-400 border-red-500/20",
  };

  return (
    styles[value] ||
    "bg-slate-500/10 text-slate-300 border-slate-500/20"
  );
}

function StatusBadge({ value }: { value: string }) {
  return (
    <span
      className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-medium ${badgeClass(value)}`}
    >
      {value}
    </span>
  );
}

function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-700 bg-slate-950 shadow-2xl">
        <div className="sticky top-0 flex items-center justify-between border-b border-slate-800 bg-slate-950 px-6 py-4">
          <h2 className="text-lg font-semibold text-white">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X size={19} />
          </button>
        </div>
        <div className="p-6">{children}</div>
      </div>
    </div>
  );
}

function StatCard({
  title,
  value,
  description,
  icon: Icon,
}: {
  title: string;
  value: number;
  description: string;
  icon: typeof Activity;
}) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-400">{title}</p>
        <div className="rounded-lg bg-blue-500/10 p-2 text-blue-400">
          <Icon size={19} />
        </div>
      </div>
      <p className="mt-3 text-3xl font-semibold text-white">{value}</p>
      <p className="mt-1 text-xs text-slate-500">{description}</p>
    </div>
  );
}

export default function ActivitiesPage() {
  const { user } = useAuth();
  const canManageTasks = ["Super Admin", "Admin", "Manager", "Consultant"].includes(user?.role || "");
  const canDeleteTasks = ["Super Admin", "Admin", "Manager"].includes(user?.role || "");
  const canManageActivities = canManageTasks;
  const canDeleteActivities = ["Super Admin", "Admin"].includes(user?.role || "");
  const [activeTab, setActiveTab] = useState<Tab>("tasks");

  const [tasks, setTasks] = useState<Task[]>([]);
  const [activities, setActivities] = useState<ActivityRecord[]>([]);
  const [businessRecords, setBusinessRecords] = useState<BusinessRecordOption[]>([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [priorityFilter, setPriorityFilter] = useState("All");
  const [activityTypeFilter, setActivityTypeFilter] = useState("All");

  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [activityModalOpen, setActivityModalOpen] = useState(false);

  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [editingActivity, setEditingActivity] =
    useState<ActivityRecord | null>(null);

  const [taskTitle, setTaskTitle] = useState("");
  const [taskDescription, setTaskDescription] = useState("");
  const [assignedTo, setAssignedTo] = useState("");
  const [taskPriority, setTaskPriority] =
    useState<TaskPriority>("Medium");
  const [taskStatus, setTaskStatus] =
    useState<TaskStatus>("Todo");
  const [dueDate, setDueDate] = useState("");
  const [taskRelatedTo, setTaskRelatedTo] = useState("");
  const [taskRelatedId, setTaskRelatedId] = useState("");

  const [activityType, setActivityType] =
    useState<ActivityType>("Call");
  const [activitySubject, setActivitySubject] = useState("");
  const [activityDescription, setActivityDescription] = useState("");
  const [activityDate, setActivityDate] = useState("");
  const [performedBy, setPerformedBy] = useState("");
  const [activityTask, setActivityTask] = useState("");
  const [activityRelatedTo, setActivityRelatedTo] = useState("");
  const [activityRelatedId, setActivityRelatedId] = useState("");

  const [deleteTarget, setDeleteTarget] = useState<{
    type: Tab;
    id: string;
    title: string;
  } | null>(null);

  const loadData = useCallback(async () => {
    try {
      setError("");

      if (!API_URL) {
        throw new Error("API URL is not configured. Check your .env file.");
      }

      const [taskResponse, activityResponse] = await Promise.all([
        apiFetch(`${API_URL}/tasks`),
        apiFetch(`${API_URL}/activities`),
      ]);

      const [taskResult, activityResult] = await Promise.all([
        taskResponse.json(),
        activityResponse.json(),
      ]);

      if (!taskResponse.ok || !taskResult.success) {
        throw new Error(taskResult.message || "Unable to load tasks.");
      }

      if (!activityResponse.ok || !activityResult.success) {
        throw new Error(
          activityResult.message || "Unable to load activities."
        );
      }

      setTasks(taskResult.data as Task[]);
      setActivities(activityResult.data as ActivityRecord[]);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load data."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!API_URL) return;
    let active = true;
    const endpoints: Array<{ type: RelatedType; path: string }> = [
      { type: "Client", path: "clients" },
      { type: "Engagement", path: "engagements" },
      { type: "Property", path: "properties" },
      { type: "Lease", path: "leases" },
    ];
    void Promise.all(endpoints.map(async endpoint => {
      try {
        const response = await apiFetch(`${API_URL}/${endpoint.path}`);
        const result = await response.json() as { success?: boolean; data?: unknown; message?: string };
        if (!response.ok || !result.success) return [] as BusinessRecordOption[];
        const payload = result.data as { leases?: Record<string, unknown>[]; records?: Record<string, unknown>[] } | Record<string, unknown>[] | undefined;
        const rows = Array.isArray(payload) ? payload : Array.isArray(payload?.leases) ? payload.leases : Array.isArray(payload?.records) ? payload.records : [];
        return rows.flatMap(item => {
          const id = typeof item._id === "string" ? item._id : "";
          if (!id) return [];
          const title = [item.title, item.propertyName, item.name, item.leaseNumber].find(value => typeof value === "string" && value.trim());
          const company = [item.company, item.companyName].find(value => typeof value === "string" && value.trim());
          return [{ type: endpoint.type, id, label: `${String(title || endpoint.type)}${company ? ` — ${String(company)}` : ""}` }];
        });
      } catch {
        return [] as BusinessRecordOption[];
      }
    })).then(groups => { if (active) setBusinessRecords(groups.flat()); });
    return () => { active = false; };
  }, []);

  const filteredTasks = useMemo(() => {
    return tasks.filter((task) => {
      const searchText = [
        task.title,
        task.description,
        task.assignedTo,
        task.relatedTo,
      ]
        .join(" ")
        .toLowerCase();

      const matchesSearch = searchText.includes(search.toLowerCase());
      const matchesStatus =
        statusFilter === "All" || task.status === statusFilter;
      const matchesPriority =
        priorityFilter === "All" || task.priority === priorityFilter;

      return matchesSearch && matchesStatus && matchesPriority;
    });
  }, [tasks, search, statusFilter, priorityFilter]);

  const filteredActivities = useMemo(() => {
    return activities.filter((activity) => {
      const linkedTask =
        typeof activity.task === "object" && activity.task
          ? activity.task.title
          : "";

      const searchText = [
        activity.subject,
        activity.description,
        activity.performedBy,
        activity.type,
        linkedTask,
      ]
        .join(" ")
        .toLowerCase();

      const matchesSearch = searchText.includes(search.toLowerCase());
      const matchesType =
        activityTypeFilter === "All" ||
        activity.type === activityTypeFilter;

      return matchesSearch && matchesType;
    });
  }, [activities, search, activityTypeFilter]);

  const overdueCount = tasks.filter(isOverdue).length;
  const completedCount = tasks.filter(
    (task) => task.status === "Completed"
  ).length;
  const pendingCount = tasks.filter(
    (task) => task.status === "Todo" || task.status === "In Progress"
  ).length;

  function resetTaskForm() {
    setTaskTitle("");
    setTaskDescription("");
    setAssignedTo("");
    setTaskPriority("Medium");
    setTaskStatus("Todo");
    setDueDate("");
    setTaskRelatedTo("");
    setTaskRelatedId("");
    setEditingTask(null);
  }

  function openAddTask() {
    resetTaskForm();
    setError("");
    setTaskModalOpen(true);
  }

  function openEditTask(task: Task) {
    setEditingTask(task);
    setTaskTitle(task.title);
    setTaskDescription(task.description || "");
    setAssignedTo(task.assignedTo);
    setTaskPriority(task.priority);
    setTaskStatus(task.status);
    setDueDate(dateInput(task.dueDate));
    setTaskRelatedTo(task.relatedTo || "");
    setTaskRelatedId(task.relatedId || "");
    setError("");
    setTaskModalOpen(true);
  }

  async function saveTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!API_URL) {
      setError("API URL is not configured.");
      return;
    }

    if (Boolean(taskRelatedTo) !== Boolean(taskRelatedId)) {
      setError(
        "Select both related record type and related record ID, or leave both empty."
      );
      return;
    }

    setSaving(true);
    setError("");

    try {
      const isEditing = Boolean(editingTask);

      const payload = {
        title: taskTitle.trim(),
        description: taskDescription.trim(),
        assignedTo: assignedTo.trim(),
        priority: taskPriority,
        status: taskStatus,
        dueDate: new Date(dueDate).toISOString(),
        ...(taskRelatedTo && taskRelatedId
          ? {
              relatedTo: taskRelatedTo,
              relatedId: taskRelatedId.trim(),
            }
          : {}),
      };

      const response = await apiFetch(
        isEditing
          ? `${API_URL}/tasks/${editingTask!._id}`
          : `${API_URL}/tasks`,
        {
          method: isEditing ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to save task.");
      }

      setTaskModalOpen(false);
      resetTaskForm();
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to save task."
      );
    } finally {
      setSaving(false);
    }
  }

  function resetActivityForm() {
    setActivityType("Call");
    setActivitySubject("");
    setActivityDescription("");
    setActivityDate(dateInput(new Date().toISOString()));
    setPerformedBy("");
    setActivityTask("");
    setActivityRelatedTo("");
    setActivityRelatedId("");
    setEditingActivity(null);
  }

  function openAddActivity() {
    resetActivityForm();
    setError("");
    setActivityModalOpen(true);
  }

  function openEditActivity(activity: ActivityRecord) {
    setEditingActivity(activity);
    setActivityType(activity.type);
    setActivitySubject(activity.subject);
    setActivityDescription(activity.description || "");
    setActivityDate(dateInput(activity.activityDate));
    setPerformedBy(activity.performedBy);
    setActivityTask(
      typeof activity.task === "object" && activity.task
        ? activity.task._id
        : typeof activity.task === "string"
          ? activity.task
          : ""
    );
    setActivityRelatedTo(activity.relatedTo || "");
    setActivityRelatedId(activity.relatedId || "");
    setError("");
    setActivityModalOpen(true);
  }

  async function saveActivity(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!API_URL) {
      setError("API URL is not configured.");
      return;
    }

    if (Boolean(activityRelatedTo) !== Boolean(activityRelatedId)) {
      setError(
        "Select both related record type and related record ID, or leave both empty."
      );
      return;
    }

    setSaving(true);
    setError("");

    try {
      const isEditing = Boolean(editingActivity);

      const payload = {
        type: activityType,
        subject: activitySubject.trim(),
        description: activityDescription.trim(),
        activityDate: new Date(activityDate).toISOString(),
        performedBy: performedBy.trim(),
        ...(activityTask ? { task: activityTask } : {}),
        ...(activityRelatedTo && activityRelatedId
          ? {
              relatedTo: activityRelatedTo,
              relatedId: activityRelatedId.trim(),
            }
          : {}),
      };

      const response = await apiFetch(
        isEditing
          ? `${API_URL}/activities/${editingActivity!._id}`
          : `${API_URL}/activities`,
        {
          method: isEditing ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to save activity.");
      }

      setActivityModalOpen(false);
      resetActivityForm();
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to save activity."
      );
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    if (!API_URL || !deleteTarget) return;

    setSaving(true);
    setError("");

    try {
      const endpoint =
        deleteTarget.type === "tasks" ? "tasks" : "activities";

      const response = await apiFetch(
        `${API_URL}/${endpoint}/${deleteTarget.id}`,
        { method: "DELETE" }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to delete record.");
      }

      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to delete record."
      );
      setDeleteTarget(null);
    } finally {
      setSaving(false);
    }
  }

  function openDeleteTask(task: Task) {
    setDeleteTarget({
      type: "tasks",
      id: task._id,
      title: task.title,
    });
  }

  function openDeleteActivity(activity: ActivityRecord) {
    setDeleteTarget({
      type: "activities",
      id: activity._id,
      title: activity.subject,
    });
  }

  return (
    <WorkspaceShell>
      <div className="space-y-6 p-4 md:p-6">
        {/* Page heading */}
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="flex items-center gap-2 text-sm text-slate-400">
              <Activity size={16} />
              Workspace / Management
            </div>
            <h1 className="mt-2 text-2xl font-bold text-white md:text-3xl">
              Tasks & Activities
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              Organize team responsibilities and track business interactions.
            </p>
          </div>

          {(activeTab === "tasks" ? canManageTasks : canManageActivities) && <button
            onClick={
              activeTab === "tasks" ? openAddTask : openAddActivity
            }
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-500"
          >
            <Plus size={18} />
            {activeTab === "tasks" ? "Create Task" : "Log Activity"}
          </button>}
        </div>

        {/* Statistics */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            title="Total Tasks"
            value={tasks.length}
            description="All recorded tasks"
            icon={ListTodo}
          />
          <StatCard
            title="Pending Tasks"
            value={pendingCount}
            description="Todo and in progress"
            icon={Clock}
          />
          <StatCard
            title="Completed Tasks"
            value={completedCount}
            description="Successfully completed"
            icon={CheckCircle2}
          />
          <StatCard
            title="Overdue Tasks"
            value={overdueCount}
            description="Past their due date"
            icon={Calendar}
          />
        </div>

        {/* Tabs */}
        <div className="flex gap-2 border-b border-slate-800">
          <button
            onClick={() => {
              setActiveTab("tasks");
              setError("");
            }}
            className={`border-b-2 px-4 py-3 text-sm font-medium transition ${
              activeTab === "tasks"
                ? "border-blue-500 text-blue-400"
                : "border-transparent text-slate-400 hover:text-white"
            }`}
          >
            <span className="flex items-center gap-2">
              <ListTodo size={17} />
              Tasks ({tasks.length})
            </span>
          </button>

          <button
            onClick={() => {
              setActiveTab("activities");
              setError("");
            }}
            className={`border-b-2 px-4 py-3 text-sm font-medium transition ${
              activeTab === "activities"
                ? "border-blue-500 text-blue-400"
                : "border-transparent text-slate-400 hover:text-white"
            }`}
          >
            <span className="flex items-center gap-2">
              <Activity size={17} />
              Activities ({activities.length})
            </span>
          </button>
        </div>

        {/* Error */}
        {error && (
          <div className="flex items-start justify-between gap-3 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
            <p>{error}</p>
            <button onClick={() => setError("")}>
              <X size={17} />
            </button>
          </div>
        )}

        {/* Search and filters */}
        <div className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-4 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search
              size={17}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
            />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={
                activeTab === "tasks"
                  ? "Search tasks, descriptions or assignees..."
                  : "Search activities, descriptions or people..."
              }
              className={`${inputClass} pl-10`}
            />
          </div>

          {activeTab === "tasks" ? (
            <>
              <select
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value)}
                className={`${inputClass} lg:w-44`}
              >
                <option value="All">All statuses</option>
                {taskStatuses.map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </select>

              <select
                value={priorityFilter}
                onChange={(event) => setPriorityFilter(event.target.value)}
                className={`${inputClass} lg:w-40`}
              >
                <option value="All">All priorities</option>
                {priorities.map((priority) => (
                  <option key={priority} value={priority}>
                    {priority}
                  </option>
                ))}
              </select>
            </>
          ) : (
            <select
              value={activityTypeFilter}
              onChange={(event) => setActivityTypeFilter(event.target.value)}
              className={`${inputClass} lg:w-48`}
            >
              <option value="All">All activity types</option>
              {activityTypes.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Tasks table */}
        {activeTab === "tasks" && (
          <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900/60">
            <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
              <div>
                <h2 className="font-semibold text-white">Task List</h2>
                <p className="mt-1 text-xs text-slate-400">
                  {filteredTasks.length} task(s) found
                </p>
              </div>
            </div>

            {loading ? (
              <div className="p-12 text-center text-sm text-slate-400">
                Loading tasks...
              </div>
            ) : filteredTasks.length === 0 ? (
              <div className="p-12 text-center">
                <ListTodo
                  size={35}
                  className="mx-auto text-slate-600"
                />
                <p className="mt-3 font-medium text-white">
                  No tasks found
                </p>
                <p className="mt-1 text-sm text-slate-400">
                  Create a task or change your search filters.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[850px] text-left text-sm">
                  <thead className="bg-slate-950/70 text-xs uppercase text-slate-400">
                    <tr>
                      <th className="px-5 py-3 font-medium">Task</th>
                      <th className="px-5 py-3 font-medium">Assigned To</th>
                      <th className="px-5 py-3 font-medium">Priority</th>
                      <th className="px-5 py-3 font-medium">Status</th>
                      <th className="px-5 py-3 font-medium">Due Date</th>
                      <th className="px-5 py-3 text-right font-medium">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {filteredTasks.map((task) => (
                      <tr
                        key={task._id}
                        className="transition hover:bg-slate-800/40"
                      >
                        <td className="px-5 py-4">
                          <p className="font-medium text-white">
                            {task.title}
                          </p>
                          <p className="mt-1 max-w-xs truncate text-xs text-slate-500">
                            {task.description || "No description"}
                          </p>
                          {task.relatedTo && (
                            <p className="mt-1 text-xs text-blue-400">
                              Related: {task.relatedTo}
                            </p>
                          )}
                          {isOverdue(task) && (
                            <span className="mt-1 inline-block text-xs text-red-400">
                              Overdue
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-4 text-slate-300">
                          {task.assignedTo}
                        </td>
                        <td className="px-5 py-4">
                          <StatusBadge value={task.priority} />
                        </td>
                        <td className="px-5 py-4">
                          <StatusBadge value={task.status} />
                        </td>
                        <td className="px-5 py-4 text-slate-400">
                          {displayDate(task.dueDate)}
                        </td>
                        <td className="px-5 py-4">
                          <div className="flex justify-end gap-1">
                            {canManageTasks && <button
                              title="Edit task"
                              onClick={() => openEditTask(task)}
                              className="rounded-lg p-2 text-slate-400 hover:bg-blue-500/10 hover:text-blue-400"
                            >
                              <Pencil size={16} />
                            </button>}
                            {canDeleteTasks && <button
                              title="Delete task"
                              onClick={() => openDeleteTask(task)}
                              className="rounded-lg p-2 text-slate-400 hover:bg-red-500/10 hover:text-red-400"
                            >
                              <Trash2 size={16} />
                            </button>}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Activities table */}
        {activeTab === "activities" && (
          <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900/60">
            <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
              <div>
                <h2 className="font-semibold text-white">
                  Activity Timeline
                </h2>
                <p className="mt-1 text-xs text-slate-400">
                  {filteredActivities.length} activity record(s) found
                </p>
              </div>
            </div>

            {loading ? (
              <div className="p-12 text-center text-sm text-slate-400">
                Loading activities...
              </div>
            ) : filteredActivities.length === 0 ? (
              <div className="p-12 text-center">
                <Activity
                  size={35}
                  className="mx-auto text-slate-600"
                />
                <p className="mt-3 font-medium text-white">
                  No activities found
                </p>
                <p className="mt-1 text-sm text-slate-400">
                  Log a call, meeting, email or other activity.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-800">
                {filteredActivities.map((activity) => (
                  <div
                    key={activity._id}
                    className="flex flex-col justify-between gap-4 p-5 transition hover:bg-slate-800/30 sm:flex-row sm:items-start"
                  >
                    <div className="flex gap-3">
                      <div className="mt-1 rounded-lg bg-blue-500/10 p-2.5 text-blue-400">
                        <Activity size={19} />
                      </div>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-semibold text-white">
                            {activity.subject}
                          </h3>
                          <StatusBadge value={activity.type} />
                        </div>
                        <p className="mt-1 text-sm text-slate-400">
                          {activity.description || "No description"}
                        </p>
                        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xs text-slate-500">
                          <span>
                            By: {activity.performedBy}
                          </span>
                          <span>
                            {displayDate(activity.activityDate)}
                          </span>
                          {activity.relatedTo && (
                            <span className="text-blue-400">
                              Related: {activity.relatedTo}
                            </span>
                          )}
                          {typeof activity.task === "object" &&
                            activity.task && (
                              <span className="text-blue-400">
                                Task: {activity.task.title}
                              </span>
                            )}
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 gap-1 sm:justify-end">
                      {canManageActivities && <button
                        title="Edit activity"
                        onClick={() => openEditActivity(activity)}
                        className="rounded-lg p-2 text-slate-400 hover:bg-blue-500/10 hover:text-blue-400"
                      >
                        <Pencil size={16} />
                      </button>}
                      {canDeleteActivities && <button
                        title="Delete activity"
                        onClick={() => openDeleteActivity(activity)}
                        className="rounded-lg p-2 text-slate-400 hover:bg-red-500/10 hover:text-red-400"
                      >
                        <Trash2 size={16} />
                      </button>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Task form modal */}
      {taskModalOpen && (
        <Modal
          title={editingTask ? "Edit Task" : "Create New Task"}
          onClose={() => {
            setTaskModalOpen(false);
            resetTaskForm();
          }}
        >
          <form onSubmit={saveTask} className="space-y-4">
            <div>
              <label className={labelClass}>Task Title *</label>
              <input
                required
                value={taskTitle}
                onChange={(event) => setTaskTitle(event.target.value)}
                className={inputClass}
                placeholder="e.g. Contact prospective tenant"
              />
            </div>

            <div>
              <label className={labelClass}>Description</label>
              <textarea
                rows={3}
                value={taskDescription}
                onChange={(event) =>
                  setTaskDescription(event.target.value)
                }
                className={inputClass}
                placeholder="Describe the task..."
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className={labelClass}>Assigned To *</label>
                <input
                  required
                  value={assignedTo}
                  onChange={(event) => setAssignedTo(event.target.value)}
                  className={inputClass}
                  placeholder="Team member name"
                />
              </div>

              <div>
                <label className={labelClass}>Due Date *</label>
                <input
                  required
                  type="datetime-local"
                  value={dueDate}
                  onChange={(event) => setDueDate(event.target.value)}
                  className={inputClass}
                />
              </div>

              <div>
                <label className={labelClass}>Priority</label>
                <select
                  value={taskPriority}
                  onChange={(event) =>
                    setTaskPriority(event.target.value as TaskPriority)
                  }
                  className={inputClass}
                >
                  {priorities.map((priority) => (
                    <option key={priority} value={priority}>
                      {priority}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className={labelClass}>Status</label>
                <select
                  value={taskStatus}
                  onChange={(event) =>
                    setTaskStatus(event.target.value as TaskStatus)
                  }
                  className={inputClass}
                >
                  {taskStatuses.map((status) => (
                    <option key={status} value={status}>
                      {status}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="border-t border-slate-800 pt-4">
              <p className="mb-3 text-sm font-semibold text-white">
                Related Business Record (Optional)
              </p>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className={labelClass}>Record Type</label>
                  <select
                    value={taskRelatedTo}
                    onChange={(event) => { setTaskRelatedTo(event.target.value); setTaskRelatedId(""); }}
                    className={inputClass}
                  >
                    <option value="">None</option>
                    {relatedTypes.map((type) => (
                      <option key={type} value={type}>
                        {type}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className={labelClass}>Related record</label>
                  <select
                    value={taskRelatedId}
                    onChange={(event) => setTaskRelatedId(event.target.value)}
                    required={Boolean(taskRelatedTo)}
                    className={inputClass}
                    disabled={!taskRelatedTo}
                  >
                    <option value="">{taskRelatedTo ? "Choose a record" : "Choose a record type first"}</option>
                    {businessRecords.filter(item => item.type === taskRelatedTo).map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
                  </select>
                </div>
              </div>
              <p className="mt-2 text-xs text-slate-500">
                Choose a type to see accessible workspace records, or leave both fields empty.
              </p>
            </div>

            <div className="flex justify-end gap-3 border-t border-slate-800 pt-4">
              <button
                type="button"
                onClick={() => {
                  setTaskModalOpen(false);
                  resetTaskForm();
                }}
                className="rounded-lg border border-slate-700 px-4 py-2.5 text-sm text-slate-300 hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
              >
                {saving
                  ? "Saving..."
                  : editingTask
                    ? "Update Task"
                    : "Create Task"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Activity form modal */}
      {activityModalOpen && (
        <Modal
          title={editingActivity ? "Edit Activity" : "Log New Activity"}
          onClose={() => {
            setActivityModalOpen(false);
            resetActivityForm();
          }}
        >
          <form onSubmit={saveActivity} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className={labelClass}>Activity Type *</label>
                <select
                  value={activityType}
                  onChange={(event) =>
                    setActivityType(event.target.value as ActivityType)
                  }
                  className={inputClass}
                >
                  {activityTypes.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className={labelClass}>Activity Date *</label>
                <input
                  required
                  type="datetime-local"
                  value={activityDate}
                  onChange={(event) =>
                    setActivityDate(event.target.value)
                  }
                  className={inputClass}
                />
              </div>
            </div>

            <div>
              <label className={labelClass}>Subject *</label>
              <input
                required
                value={activitySubject}
                onChange={(event) =>
                  setActivitySubject(event.target.value)
                }
                className={inputClass}
                placeholder="e.g. Discussion with client"
              />
            </div>

            <div>
              <label className={labelClass}>Description</label>
              <textarea
                rows={3}
                value={activityDescription}
                onChange={(event) =>
                  setActivityDescription(event.target.value)
                }
                className={inputClass}
                placeholder="Write activity details..."
              />
            </div>

            <div>
              <label className={labelClass}>Performed By *</label>
              <input
                required
                value={performedBy}
                onChange={(event) => setPerformedBy(event.target.value)}
                className={inputClass}
                placeholder="Team member name"
              />
            </div>

            <div>
              <label className={labelClass}>Link to Task (Optional)</label>
              <select
                value={activityTask}
                onChange={(event) => setActivityTask(event.target.value)}
                className={inputClass}
              >
                <option value="">No linked task</option>
                {tasks.map((task) => (
                  <option key={task._id} value={task._id}>
                    {task.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="border-t border-slate-800 pt-4">
              <p className="mb-3 text-sm font-semibold text-white">
                Related Business Record (Optional)
              </p>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className={labelClass}>Record Type</label>
                  <select
                    value={activityRelatedTo}
                    onChange={(event) => { setActivityRelatedTo(event.target.value); setActivityRelatedId(""); }}
                    className={inputClass}
                  >
                    <option value="">None</option>
                    {relatedTypes.map((type) => (
                      <option key={type} value={type}>
                        {type}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className={labelClass}>Related record</label>
                  <select
                    value={activityRelatedId}
                    onChange={(event) => setActivityRelatedId(event.target.value)}
                    required={Boolean(activityRelatedTo)}
                    className={inputClass}
                    disabled={!activityRelatedTo}
                  >
                    <option value="">{activityRelatedTo ? "Choose a record" : "Choose a record type first"}</option>
                    {businessRecords.filter(item => item.type === activityRelatedTo).map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
                  </select>
                </div>
              </div>
              <p className="mt-2 text-xs text-slate-500">
                Choose a type to see accessible workspace records, or leave both fields empty.
              </p>
            </div>

            <div className="flex justify-end gap-3 border-t border-slate-800 pt-4">
              <button
                type="button"
                onClick={() => {
                  setActivityModalOpen(false);
                  resetActivityForm();
                }}
                className="rounded-lg border border-slate-700 px-4 py-2.5 text-sm text-slate-300 hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
              >
                {saving
                  ? "Saving..."
                  : editingActivity
                    ? "Update Activity"
                    : "Log Activity"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Delete confirmation */}
      {deleteTarget && (
        <Modal
          title="Confirm Deletion"
          onClose={() => setDeleteTarget(null)}
        >
          <div>
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-red-500/10 text-red-400">
              <Trash2 size={22} />
            </div>
            <p className="text-sm text-slate-300">
              Are you sure you want to delete{" "}
              <strong className="text-white">
                {deleteTarget.title}
              </strong>
              ? This action cannot be undone.
            </p>

            {error && (
              <p className="mt-3 text-sm text-red-400">{error}</p>
            )}

            <div className="mt-6 flex justify-end gap-3">
              <button
                onClick={() => setDeleteTarget(null)}
                className="rounded-lg border border-slate-700 px-4 py-2.5 text-sm text-slate-300 hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                onClick={confirmDelete}
                disabled={saving}
                className="rounded-lg bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-500 disabled:opacity-50"
              >
                {saving ? "Deleting..." : "Delete"}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </WorkspaceShell>
  );
}
