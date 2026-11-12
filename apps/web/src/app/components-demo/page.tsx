
"use client";

import { useState } from "react";
import WorkspaceShell from "@/components/layout/workspace-shell";
import Button from "@/components/ui/button";
import Card from "@/components/ui/card";
import Badge from "@/components/ui/badge";
import Input from "@/components/ui/input";
import Select from "@/components/ui/select";
import Modal from "@/components/ui/modal";
import DataTable from "@/components/ui/data-table";
import type { DataTableColumn } from "@/components/ui/data-table";

interface Client {
  id: number;
  name: string;
  company: string;
  email: string;
  status: "Active" | "Pending" | "Inactive";
}

const clients: Client[] = [
  { id: 1, name: "Rahul Sharma", company: "TechNova Solutions", email: "rahul@technova.in", status: "Active" },
  { id: 2, name: "Priya Patel", company: "Vertex Technologies", email: "priya@vertex.in", status: "Pending" },
  { id: 3, name: "Amit Desai", company: "BluePeak Systems", email: "amit@bluepeak.in", status: "Active" },
  { id: 4, name: "Neha Kulkarni", company: "NexGen Consulting", email: "neha@nexgen.in", status: "Inactive" },
  { id: 5, name: "Arjun Mehta", company: "CloudBridge India", email: "arjun@cloudbridge.in", status: "Active" },
  { id: 6, name: "Sneha Joshi", company: "DataCore Systems", email: "sneha@datacore.in", status: "Pending" },
];

const columns: DataTableColumn<Client>[] = [
  { key: "name", label: "Client Name" },
  { key: "company", label: "Company" },
  { key: "email", label: "Email" },
  {
    key: "status",
    label: "Status",
    render: (client) => {
      const variant =
        client.status === "Active"
          ? "success"
          : client.status === "Pending"
            ? "warning"
            : "neutral";

      return <Badge variant={variant}>{client.status}</Badge>;
    },
  },
];

export default function ComponentsDemoPage() {
  const [modalOpen, setModalOpen] = useState(false);

  return (
    <WorkspaceShell>
      <div className="demo-page">
        <div className="page-heading">
          <div>
            <p className="eyebrow">DEVELOPMENT / UI LIBRARY</p>
            <h1>Component Showcase</h1>
            <p>Reusable components for the tenant representation workspace.</p>
          </div>
        </div>

        <section className="demo-section">
          <h2>Buttons</h2>
          <div className="demo-row">
            <Button>Primary Button</Button>
            <Button variant="secondary">Secondary</Button>
            <Button variant="outline">Outline</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="danger">Danger</Button>
            <Button loading>Loading</Button>
          </div>
        </section>

        <section className="demo-section">
          <h2>Status Badges</h2>
          <div className="demo-row">
            <Badge variant="success">Active</Badge>
            <Badge variant="warning">Pending</Badge>
            <Badge variant="danger">Overdue</Badge>
            <Badge variant="info">In Progress</Badge>
            <Badge variant="neutral">Draft</Badge>
          </div>
        </section>

        <section className="demo-section">
          <h2>Form Components</h2>
          <Card>
            <div className="demo-form-grid">
              <Input
                label="Client Name"
                placeholder="Enter client name"
              />
              <Input
                label="Email Address"
                type="email"
                placeholder="name@company.com"
              />
              <Select
                label="Engagement Type"
                placeholder="Choose engagement type"
                options={[
                  { label: "Office Leasing", value: "office" },
                  { label: "Retail Leasing", value: "retail" },
                  { label: "Industrial Leasing", value: "industrial" },
                ]}
              />
              <Select
                label="Client Status"
                options={[
                  { label: "Active", value: "active" },
                  { label: "Pending", value: "pending" },
                  { label: "Inactive", value: "inactive" },
                ]}
              />
            </div>
            <div className="demo-row demo-form-actions">
              <Button>Save Client</Button>
              <Button variant="outline">Cancel</Button>
            </div>
          </Card>
        </section>

        <section className="demo-section">
          <h2>Cards</h2>
          <div className="demo-card-grid">
            <Card title="Active Engagements" description="Current tenant representation assignments">
              <p className="demo-stat">24</p>
              <Badge variant="success">+12% this month</Badge>
            </Card>
            <Card title="Properties Tracked" description="Properties available in the database">
              <p className="demo-stat">156</p>
              <Badge variant="info">Updated today</Badge>
            </Card>
          </div>
        </section>

        <section className="demo-section">
          <h2>Modal</h2>
          <Card>
            <p className="demo-description">
              Test the reusable modal dialog.
            </p>
            <Button onClick={() => setModalOpen(true)}>
              Open Modal
            </Button>
          </Card>
        </section>

        <section className="demo-section">
          <h2>Data Table</h2>
          <Card>
            <DataTable
              columns={columns}
              data={clients}
              pageSize={4}
              searchPlaceholder="Search clients..."
            />
          </Card>
        </section>

        <Modal
          isOpen={modalOpen}
          onClose={() => setModalOpen(false)}
          title="Create New Client"
          description="Add a new tenant to your client database."
        >
          <div className="demo-modal-form">
            <Input label="Client Name" placeholder="Enter full name" />
            <Input label="Company Name" placeholder="Enter company name" />
            <Input label="Email Address" placeholder="Enter email" type="email" />

            <div className="demo-row demo-form-actions">
              <Button onClick={() => setModalOpen(false)}>
                Save Client
              </Button>
              <Button variant="outline" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
            </div>
          </div>
        </Modal>
      </div>
    </WorkspaceShell>
  );
}
