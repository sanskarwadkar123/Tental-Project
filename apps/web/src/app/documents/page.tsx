"use client";


import { apiFetch } from "@/lib/api";
import { useEffect, useState } from "react";
import { Upload, Download, Eye, Pencil, Trash2, RefreshCw, FileText } from "lucide-react";

import WorkspaceShell from "@/components/layout/workspace-shell";
import Button from "@/components/ui/button";
import Card from "@/components/ui/card";
import Badge from "@/components/ui/badge";
import Input from "@/components/ui/input";
import Select from "@/components/ui/select";
import Modal from "@/components/ui/modal";
import DataTable from "@/components/ui/data-table";
import type { DataTableColumn } from "@/components/ui/data-table";

type Category = "Agreement" | "Lease" | "Proposal" | "KYC" | "Financial" | "Property" | "Legal" | "Other";

interface DocumentRecord {
  id: string;
  _id: string;
  title: string;
  category: Category;
  originalName: string;
  mimeType: string;
  size: number;
  description?: string;
  relatedTo?: string;
  relatedId?: string;
  createdAt: string;
}

const API = process.env.NEXT_PUBLIC_API_URL;

const categories = ["Agreement", "Lease", "Proposal", "KYC", "Financial", "Property", "Legal", "Other"].map(value => ({ label: value, value }));
const relations = ["Client", "Engagement", "Property", "Lease"].map(value => ({ label: value, value }));

function mapDocument(item: Omit<DocumentRecord, "id">): DocumentRecord {
  return { ...item, id: item._id };
}

function formatSize(bytes: number) {
  return bytes < 1024 ? `${bytes} B` : bytes < 1048576 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / 1048576).toFixed(2)} MB`;
}

export default function DocumentsPage() {
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All");

  const [uploadOpen, setUploadOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [selected, setSelected] = useState<DocumentRecord | null>(null);

  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<Category>("Other");
  const [description, setDescription] = useState("");
  const [relatedTo, setRelatedTo] = useState("");
  const [relatedId, setRelatedId] = useState("");
  const [file, setFile] = useState<File | null>(null);

  const [editTitle, setEditTitle] = useState("");
  const [editCategory, setEditCategory] = useState<Category>("Other");
  const [editDescription, setEditDescription] = useState("");

  async function loadDocuments() {
    try {
      setError("");
      if (!API) throw new Error("API URL is not configured.");

      const params = new URLSearchParams({ page: "1", limit: "100" });
      if (search.trim()) params.set("search", search.trim());
      if (filter !== "All") params.set("category", filter);

      const response = await apiFetch(`${API}/documents?${params}`);
      const result = await response.json();

      if (!response.ok || !result.success) throw new Error(result.message || "Unable to load documents.");
      setDocuments(result.data.map(mapDocument));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load documents.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadDocuments();
  }, [search, filter]);

  function resetForm() {
    setTitle("");
    setCategory("Other");
    setDescription("");
    setRelatedTo("");
    setRelatedId("");
    setFile(null);
  }

  async function handleUpload(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || !API) return setError("Select a file first.");

    if (relatedTo && !/^[a-f\d]{24}$/i.test(relatedId)) {
      return setError("Enter a valid 24-character record ID.");
    }

    setSaving(true);
    setError("");
    setNotice("");

    try {
      const body = new FormData();
      body.append("file", file);
      body.append("title", title);
      body.append("category", category);
      body.append("description", description);

      if (relatedTo) {
        body.append("relatedTo", relatedTo);
        body.append("relatedId", relatedId);
      }

      const response = await apiFetch(`${API}/documents`, { method: "POST", body });
      const result = await response.json();

      if (!response.ok || !result.success) throw new Error(result.message || "Upload failed.");

      setUploadOpen(false);
      resetForm();
      setNotice("Document uploaded successfully.");
      await loadDocuments();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setSaving(false);
    }
  }

  function openEdit(item: DocumentRecord) {
    setSelected(item);
    setEditTitle(item.title);
    setEditCategory(item.category);
    setEditDescription(item.description || "");
    setDetailsOpen(false);
    setEditOpen(true);
  }

  async function handleEdit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || !API) return;

    setSaving(true);
    setError("");

    try {
      const response = await apiFetch(`${API}/documents/${selected._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: editTitle,
          category: editCategory,
          description: editDescription,
        }),
      });

      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.message || "Update failed.");

      setEditOpen(false);
      setNotice("Document updated successfully.");
      await loadDocuments();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!selected || !API) return;

    setSaving(true);
    setError("");

    try {
      const response = await apiFetch(`${API}/documents/${selected._id}`, { method: "DELETE" });
      const result = await response.json();

      if (!response.ok || !result.success) throw new Error(result.message || "Delete failed.");

      setDeleteOpen(false);
      setSelected(null);
      setNotice("Document deleted successfully.");
      await loadDocuments();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed.");
    } finally {
      setSaving(false);
    }
  }

  async function download(item: DocumentRecord) {
    if (!API) return;

    try {
      const response = await apiFetch(`${API}/documents/${item._id}/download`);
      if (!response.ok) {
        throw new Error("Unable to download this document.");
      }

      const objectUrl = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = item.originalName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(objectUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to download this document.");
    }
  }

  const columns: DataTableColumn<DocumentRecord>[] = [
    {
      key: "title",
      label: "DOCUMENT",
      render: item => (
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <FileText size={20} color="#7198eb" />
          <div>
            <strong>{item.title}</strong>
            <div style={{ color: "var(--muted)", fontSize: 11 }}>{item.originalName}</div>
          </div>
        </div>
      ),
    },
    {
      key: "category",
      label: "CATEGORY",
      render: item => <Badge variant="info">{item.category}</Badge>,
    },
    { key: "size", label: "SIZE", render: item => formatSize(item.size) },
    {
      key: "createdAt",
      label: "UPLOADED",
      render: item => new Date(item.createdAt).toLocaleDateString("en-IN"),
    },
    {
      key: "relatedTo",
      label: "LINKED TO",
      render: item => item.relatedTo || "Not linked",
    },
    {
      key: "id",
      label: "ACTIONS",
      render: item => (
        <div style={{ display: "flex", gap: 4 }}>
          <Button variant="ghost" title="View" onClick={() => { setSelected(item); setDetailsOpen(true); }}><Eye size={15} /></Button>
          <Button variant="ghost" title="Download" onClick={() => download(item)}><Download size={15} /></Button>
          <Button variant="ghost" title="Edit" onClick={() => openEdit(item)}><Pencil size={15} /></Button>
          <Button variant="ghost" title="Delete" onClick={() => { setSelected(item); setDeleteOpen(true); }}><Trash2 size={15} /></Button>
        </div>
      ),
    },
  ];

  const totalSize = documents.reduce((sum, item) => sum + item.size, 0);

  return (
    <WorkspaceShell>
      <div className="documents-page">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
          <div>
            <h1 style={{ margin: 0, fontSize: 23 }}>Documents Management</h1>
            <p style={{ color: "var(--muted)" }}>Store, organize and manage workspace documents.</p>
          </div>
          <Button onClick={() => setUploadOpen(true)}><Upload size={16} /> Upload Document</Button>
        </div>

        {error && <div style={{ padding: 12, color: "#ff9da8", background: "#301b25", borderRadius: 8 }}>{error}</div>}
        {notice && <div style={{ padding: 12, color: "#8ee0b5", background: "#142c27", borderRadius: 8 }}>{notice}</div>}

        <div className="documents-stat-grid">
          <Card><p className="crm-stat-label">TOTAL DOCUMENTS</p><h2>{documents.length}</h2></Card>
          <Card><p className="crm-stat-label">PDF DOCUMENTS</p><h2>{documents.filter(item => item.mimeType === "application/pdf").length}</h2></Card>
          <Card><p className="crm-stat-label">LINKED DOCUMENTS</p><h2>{documents.filter(item => item.relatedTo && item.relatedId).length}</h2></Card>
          <Card><p className="crm-stat-label">TOTAL STORAGE</p><h2>{formatSize(totalSize)}</h2></Card>
        </div>

        <Card className="documents-library" title="Document Library" description="Search and manage your workspace files.">
          <div style={{ display: "grid", gridTemplateColumns: "minmax(180px,1fr) 220px auto", gap: 12, alignItems: "end", marginBottom: 20 }}>
            <Input label="Search documents" placeholder="Search by title or filename" value={search} onChange={event => setSearch(event.target.value)} />
            <Select label="Category" value={filter} onChange={event => setFilter(event.target.value)} options={[{ label: "All Categories", value: "All" }, ...categories]} />
            <Button variant="outline" onClick={() => { setLoading(true); void loadDocuments(); }}><RefreshCw size={15} /> Refresh</Button>
          </div>

          {loading ? <p>Loading documents...</p> : <DataTable columns={columns} data={documents} pageSize={8} emptyMessage="No documents found. Upload your first document." />}
        </Card>

        <Modal isOpen={uploadOpen} onClose={() => { if (!saving) { setUploadOpen(false); resetForm(); } }} title="Upload Document" description="PDF, JPG or PNG. Maximum size: 10 MB." size="lg">
          <form onSubmit={handleUpload}>
            <div style={{ display: "grid", gap: 15 }}>
              <Input label="Document Title" value={title} onChange={event => setTitle(event.target.value)} required minLength={2} maxLength={150} />
              <Select label="Category" value={category} onChange={event => setCategory(event.target.value as Category)} options={categories} />
              <Input label="Select File" type="file" accept=".pdf,.jpg,.jpeg,.png" required onChange={event => setFile(event.target.files?.[0] || null)} />
              <Input label="Description" value={description} onChange={event => setDescription(event.target.value)} maxLength={1000} />
              <Select label="Link to Record (Optional)" value={relatedTo} onChange={event => { setRelatedTo(event.target.value); setRelatedId(""); }} options={relations} placeholder="Do not link" />
              {relatedTo && <Input label={`${relatedTo} Record ID`} value={relatedId} onChange={event => setRelatedId(event.target.value)} required maxLength={24} />}
              {file && <p>{file.name} — {formatSize(file.size)}</p>}
              <div className="crm-modal-actions">
                <Button type="button" variant="outline" disabled={saving} onClick={() => setUploadOpen(false)}>Cancel</Button>
                <Button type="submit" loading={saving}><Upload size={15} /> Upload</Button>
              </div>
            </div>
          </form>
        </Modal>

        <Modal isOpen={detailsOpen} onClose={() => setDetailsOpen(false)} title="Document Details">
          {selected && <div style={{ display: "grid", gap: 14 }}>
            <div><p className="crm-stat-label">TITLE</p><strong>{selected.title}</strong></div>
            <div><p className="crm-stat-label">FILENAME</p>{selected.originalName}</div>
            <div><p className="crm-stat-label">CATEGORY</p>{selected.category}</div>
            <div><p className="crm-stat-label">FILE SIZE</p>{formatSize(selected.size)}</div>
            <div><p className="crm-stat-label">DESCRIPTION</p>{selected.description || "No description"}</div>
            <div><p className="crm-stat-label">RELATED RECORD</p>{selected.relatedTo ? `${selected.relatedTo}: ${selected.relatedId}` : "Not linked"}</div>
            <div className="crm-modal-actions">
              <Button variant="outline" onClick={() => download(selected)}><Download size={15} /> Download</Button>
              <Button onClick={() => openEdit(selected)}><Pencil size={15} /> Edit</Button>
            </div>
          </div>}
        </Modal>

        <Modal isOpen={editOpen} onClose={() => { if (!saving) setEditOpen(false); }} title="Edit Document">
          <form onSubmit={handleEdit}>
            <div style={{ display: "grid", gap: 15 }}>
              <Input label="Document Title" value={editTitle} onChange={event => setEditTitle(event.target.value)} required minLength={2} maxLength={150} />
              <Select label="Category" value={editCategory} onChange={event => setEditCategory(event.target.value as Category)} options={categories} />
              <Input label="Description" value={editDescription} onChange={event => setEditDescription(event.target.value)} maxLength={1000} />
              <div className="crm-modal-actions">
                <Button type="button" variant="outline" onClick={() => setEditOpen(false)}>Cancel</Button>
                <Button type="submit" loading={saving}>Save Changes</Button>
              </div>
            </div>
          </form>
        </Modal>

        <Modal isOpen={deleteOpen} onClose={() => { if (!saving) setDeleteOpen(false); }} title="Delete Document" description="This action cannot be undone." size="sm">
          <p>Delete <strong>{selected?.title}</strong>?</p>
          <div className="crm-modal-actions">
            <Button variant="outline" disabled={saving} onClick={() => setDeleteOpen(false)}>Cancel</Button>
            <Button variant="danger" loading={saving} onClick={handleDelete}><Trash2 size={15} /> Delete</Button>
          </div>
        </Modal>
      </div>
    </WorkspaceShell>
  );
}

