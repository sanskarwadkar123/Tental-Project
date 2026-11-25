"use client";


import { apiFetch } from "@/lib/api";
import { useEffect, useMemo, useState } from "react";
import { Eye, Pencil, Trash2 } from "lucide-react";

import WorkspaceShell from "@/components/layout/workspace-shell";
import { useAuth } from "@/components/auth/auth-provider";
import { canDeleteRecords, canManageRecords } from "@/lib/permissions";
import Button from "@/components/ui/button";
import Card from "@/components/ui/card";
import Badge from "@/components/ui/badge";
import Input from "@/components/ui/input";
import Select from "@/components/ui/select";
import Modal from "@/components/ui/modal";
import DataTable from "@/components/ui/data-table";
import type { DataTableColumn } from "@/components/ui/data-table";

type PropertyType = "Office" | "Retail" | "Industrial" | "Coworking" | "Other";
type PropertyStatus = "Available" | "Under Negotiation" | "Leased" | "Unavailable";
type FurnishingStatus = "Fully Furnished" | "Semi Furnished" | "Unfurnished";

interface Property {
  id: string;
  _id: string;
  propertyName: string;
  propertyType: PropertyType;
  description?: string;
  address: string;
  locality: string;
  city: string;
  state: string;
  pincode: string;
  carpetArea: number;
  builtUpArea?: number;
  chargeableArea?: number;
  rentPerSqFt?: number;
  monthlyRent: number;
  securityDeposit?: number;
  maintenanceCharges?: number;
  totalFloors?: number;
  availableFloor?: number;
  parkingSpaces?: number;
  furnishingStatus: FurnishingStatus;
  amenities: string[];
  status: PropertyStatus;
  landlordName: string;
  landlordPhone: string;
  landlordEmail?: string;
  assignedConsultant?: string;
  notes?: string;
  createdAt?: string;
}

const API_URL = process.env.NEXT_PUBLIC_API_URL;

const propertyTypes = [
  { label: "Office", value: "Office" },
  { label: "Retail", value: "Retail" },
  { label: "Industrial", value: "Industrial" },
  { label: "Coworking", value: "Coworking" },
  { label: "Other", value: "Other" },
];

const statuses = [
  { label: "Available", value: "Available" },
  { label: "Under Negotiation", value: "Under Negotiation" },
  { label: "Leased", value: "Leased" },
  { label: "Unavailable", value: "Unavailable" },
];

const furnishingOptions = [
  { label: "Fully Furnished", value: "Fully Furnished" },
  { label: "Semi Furnished", value: "Semi Furnished" },
  { label: "Unfurnished", value: "Unfurnished" },
];

function mapProperty(item: Omit<Property, "id">): Property {
  return { ...item, id: item._id };
}

function formatCurrency(value?: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value || 0);
}

function statusVariant(status: PropertyStatus) {
  switch (status) {
    case "Available":
      return "success";
    case "Under Negotiation":
      return "warning";
    case "Leased":
      return "info";
    default:
      return "neutral";
  }
}

export default function PropertiesPage() {
  const { user } = useAuth();
  const canManage = canManageRecords(user?.role);
  const canDelete = canDeleteRecords(user?.role);
  const [properties, setProperties] = useState<Property[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [typeFilter, setTypeFilter] = useState("All");

  const [formOpen, setFormOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const [selected, setSelected] = useState<Property | null>(null);
  const [editing, setEditing] = useState<Property | null>(null);

  const [propertyName, setPropertyName] = useState("");
  const [propertyType, setPropertyType] = useState<PropertyType>("Office");
  const [description, setDescription] = useState("");
  const [address, setAddress] = useState("");
  const [locality, setLocality] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("Maharashtra");
  const [pincode, setPincode] = useState("");

  const [carpetArea, setCarpetArea] = useState("");
  const [builtUpArea, setBuiltUpArea] = useState("");
  const [chargeableArea, setChargeableArea] = useState("");
  const [rentPerSqFt, setRentPerSqFt] = useState("");
  const [monthlyRent, setMonthlyRent] = useState("");
  const [securityDeposit, setSecurityDeposit] = useState("");
  const [maintenanceCharges, setMaintenanceCharges] = useState("");

  const [totalFloors, setTotalFloors] = useState("");
  const [availableFloor, setAvailableFloor] = useState("");
  const [parkingSpaces, setParkingSpaces] = useState("0");
  const [furnishingStatus, setFurnishingStatus] =
    useState<FurnishingStatus>("Unfurnished");

  const [amenities, setAmenities] = useState("");
  const [status, setStatus] = useState<PropertyStatus>("Available");

  const [landlordName, setLandlordName] = useState("");
  const [landlordPhone, setLandlordPhone] = useState("");
  const [landlordEmail, setLandlordEmail] = useState("");
  const [assignedConsultant, setAssignedConsultant] = useState("");
  const [notes, setNotes] = useState("");

  async function loadProperties() {
    try {
      setError("");

      if (!API_URL) throw new Error("API URL is not configured.");

      const response = await apiFetch(`${API_URL}/properties`);
      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to load properties.");
      }

      setProperties(result.data.map(mapProperty));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load properties.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadProperties();
  }, []);

  const filteredProperties = useMemo(() => {
    return properties.filter(item => {
      const searchText = [
        item.propertyName,
        item.propertyType,
        item.locality,
        item.city,
        item.landlordName,
      ].join(" ").toLowerCase();

      return (
        searchText.includes(search.toLowerCase()) &&
        (statusFilter === "All" || item.status === statusFilter) &&
        (typeFilter === "All" || item.propertyType === typeFilter)
      );
    });
  }, [properties, search, statusFilter, typeFilter]);

  const availableCount = properties.filter(item => item.status === "Available").length;
  const negotiationCount = properties.filter(item => item.status === "Under Negotiation").length;
  const leasedCount = properties.filter(item => item.status === "Leased").length;

  function resetForm() {
    setPropertyName("");
    setPropertyType("Office");
    setDescription("");
    setAddress("");
    setLocality("");
    setCity("");
    setState("Maharashtra");
    setPincode("");
    setCarpetArea("");
    setBuiltUpArea("");
    setChargeableArea("");
    setRentPerSqFt("");
    setMonthlyRent("");
    setSecurityDeposit("");
    setMaintenanceCharges("");
    setTotalFloors("");
    setAvailableFloor("");
    setParkingSpaces("0");
    setFurnishingStatus("Unfurnished");
    setAmenities("");
    setStatus("Available");
    setLandlordName("");
    setLandlordPhone("");
    setLandlordEmail("");
    setAssignedConsultant("");
    setNotes("");
    setEditing(null);
  }

  function openAddForm() {
    resetForm();
    setError("");
    setFormOpen(true);
  }

  function openEditForm(item: Property) {
    setEditing(item);
    setPropertyName(item.propertyName);
    setPropertyType(item.propertyType);
    setDescription(item.description || "");
    setAddress(item.address);
    setLocality(item.locality);
    setCity(item.city);
    setState(item.state);
    setPincode(item.pincode);
    setCarpetArea(String(item.carpetArea));
    setBuiltUpArea(item.builtUpArea ? String(item.builtUpArea) : "");
    setChargeableArea(item.chargeableArea ? String(item.chargeableArea) : "");
    setRentPerSqFt(item.rentPerSqFt != null ? String(item.rentPerSqFt) : "");
    setMonthlyRent(String(item.monthlyRent));
    setSecurityDeposit(item.securityDeposit != null ? String(item.securityDeposit) : "");
    setMaintenanceCharges(item.maintenanceCharges != null ? String(item.maintenanceCharges) : "");
    setTotalFloors(item.totalFloors != null ? String(item.totalFloors) : "");
    setAvailableFloor(item.availableFloor != null ? String(item.availableFloor) : "");
    setParkingSpaces(String(item.parkingSpaces ?? 0));
    setFurnishingStatus(item.furnishingStatus);
    setAmenities(item.amenities.join(", "));
    setStatus(item.status);
    setLandlordName(item.landlordName);
    setLandlordPhone(item.landlordPhone);
    setLandlordEmail(item.landlordEmail || "");
    setAssignedConsultant(item.assignedConsultant || "");
    setNotes(item.notes || "");

    setDetailsOpen(false);
    setError("");
    setFormOpen(true);
  }

  async function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!API_URL) {
      setError("API URL is not configured.");
      return;
    }

    setSaving(true);
    setError("");

    try {
      const optionalNumbers = {
        ...(builtUpArea !== "" ? { builtUpArea: Number(builtUpArea) } : {}),
        ...(chargeableArea !== "" ? { chargeableArea: Number(chargeableArea) } : {}),
        ...(rentPerSqFt !== "" ? { rentPerSqFt: Number(rentPerSqFt) } : {}),
        ...(securityDeposit !== "" ? { securityDeposit: Number(securityDeposit) } : {}),
        ...(maintenanceCharges !== "" ? { maintenanceCharges: Number(maintenanceCharges) } : {}),
        ...(totalFloors !== "" ? { totalFloors: Number(totalFloors) } : {}),
        ...(availableFloor !== "" ? { availableFloor: Number(availableFloor) } : {}),
      };

      const payload = {
        propertyName,
        propertyType,
        ...(description ? { description } : {}),
        address,
        locality,
        city,
        state,
        pincode,
        carpetArea: Number(carpetArea),
        ...optionalNumbers,
        monthlyRent: Number(monthlyRent),
        parkingSpaces: Number(parkingSpaces || 0),
        furnishingStatus,
        amenities: amenities.split(",").map(value => value.trim()).filter(Boolean),
        status,
        landlordName,
        landlordPhone,
        ...(landlordEmail ? { landlordEmail } : {}),
        ...(assignedConsultant ? { assignedConsultant } : {}),
        ...(notes ? { notes } : {}),
      };

      const response = await apiFetch(
        editing
          ? `${API_URL}/properties/${editing._id}`
          : `${API_URL}/properties`,
        {
          method: editing ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        const fieldErrors = result.errors?.fieldErrors;
        const firstError = fieldErrors
          ? Object.values(fieldErrors).flat()[0]
          : undefined;

        throw new Error(firstError || result.message || "Unable to save property.");
      }

      const saved = mapProperty(result.data);

      if (editing) {
        setProperties(previous =>
          previous.map(item => item._id === saved._id ? saved : item)
        );
      } else {
        setProperties(previous => [saved, ...previous]);
      }

      setFormOpen(false);
      resetForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save property.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!selected || !API_URL) return;

    setSaving(true);
    setError("");

    try {
      const response = await apiFetch(
        `${API_URL}/properties/${selected._id}`,
        { method: "DELETE" }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to delete property.");
      }

      setProperties(previous =>
        previous.filter(item => item._id !== selected._id)
      );

      setDeleteOpen(false);
      setDetailsOpen(false);
      setSelected(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to delete property.");
    } finally {
      setSaving(false);
    }
  }

  const columns: DataTableColumn<Property>[] = [
    { key: "propertyName", label: "Property" },
    {
      key: "city",
      label: "Location",
      render: item => (
        <div>
          <strong>{item.locality}</strong>
          <div style={{ fontSize: "12px", opacity: 0.65 }}>
            {item.city}, {item.state}
          </div>
        </div>
      ),
    },
    { key: "propertyType", label: "Type" },
    {
      key: "carpetArea",
      label: "Area (sq. ft.)",
      render: item => item.carpetArea.toLocaleString("en-IN"),
    },
    {
      key: "monthlyRent",
      label: "Monthly Rent",
      render: item => formatCurrency(item.monthlyRent),
    },
    {
      key: "status",
      label: "Status",
      render: item => (
        <Badge variant={statusVariant(item.status)}>{item.status}</Badge>
      ),
    },
    {
      key: "id",
      label: "Actions",
      render: item => (
        <div style={{ display: "flex", gap: "8px" }}>
          <Button
            variant="ghost"
            title="View property"
            onClick={() => {
              setSelected(item);
              setDetailsOpen(true);
              setError("");
            }}
          >
            <Eye size={16} />
          </Button>

          {canManage && <Button
            variant="ghost"
            title="Edit property"
            onClick={() => openEditForm(item)}
          >
            <Pencil size={16} />
          </Button>}

          {canDelete && <Button
            variant="ghost"
            title="Delete property"
            onClick={() => {
              setSelected(item);
              setDeleteOpen(true);
              setError("");
            }}
          >
            <Trash2 size={16} />
          </Button>}
        </div>
      ),
    },
  ];

  return (
    <WorkspaceShell>
      <div className="crm-page">
        <div className="crm-heading">
          <div>
            <p className="eyebrow">WORKSPACE / PROPERTIES</p>
            <h1>Properties</h1>
            <p>Manage commercial properties, landlords and availability.</p>
          </div>
          {canManage && <Button onClick={openAddForm}>+ Add Property</Button>}
        </div>

        {error && (
          <div
            role="alert"
            style={{
              padding: "12px 16px",
              marginBottom: "16px",
              border: "1px solid #a94444",
              borderRadius: "8px",
              color: "#ffaaaa",
              background: "rgba(169, 68, 68, 0.12)",
            }}
          >
            {error}
          </div>
        )}

        <div className="crm-stats-grid">
          <Card>
            <div className="crm-stat-label">Total Properties</div>
            <div className="crm-stat-value">{properties.length}</div>
            <div className="crm-stat-note">All registered properties</div>
          </Card>

          <Card>
            <div className="crm-stat-label">Available</div>
            <div className="crm-stat-value">{availableCount}</div>
            <div className="crm-stat-note">Ready for tenant matching</div>
          </Card>

          <Card>
            <div className="crm-stat-label">Under Negotiation</div>
            <div className="crm-stat-value">{negotiationCount}</div>
            <div className="crm-stat-note">Currently being negotiated</div>
          </Card>

          <Card>
            <div className="crm-stat-label">Leased</div>
            <div className="crm-stat-value">{leasedCount}</div>
            <div className="crm-stat-note">Successfully leased properties</div>
          </Card>
        </div>

        <Card
          title="Property Directory"
          description="Search and manage your commercial property inventory."
        >
          <div className="crm-toolbar">
            <Input
              placeholder="Search property, locality or landlord..."
              value={search}
              onChange={event => setSearch(event.target.value)}
            />

            <div className="crm-filter">
              <Select
                value={statusFilter}
                onChange={event => setStatusFilter(event.target.value)}
                options={[
                  { label: "All Statuses", value: "All" },
                  ...statuses,
                ]}
              />
            </div>

            <div className="crm-filter">
              <Select
                value={typeFilter}
                onChange={event => setTypeFilter(event.target.value)}
                options={[
                  { label: "All Property Types", value: "All" },
                  ...propertyTypes,
                ]}
              />
            </div>
          </div>

          {loading ? (
            <p style={{ padding: "24px" }}>Loading properties...</p>
          ) : (
            <DataTable
              columns={columns}
              data={filteredProperties}
              pageSize={5}
              emptyMessage="No properties found."
            />
          )}
        </Card>

        <Modal
          isOpen={formOpen}
          onClose={() => {
            if (!saving) {
              setFormOpen(false);
              resetForm();
            }
          }}
          title={editing ? "Edit Property" : "Add New Property"}
          description="Enter the commercial property and landlord information."
          size="lg"
        >
          <form onSubmit={handleSave}>
            {error && (
              <div
                role="alert"
                style={{
                  padding: "12px 16px",
                  marginBottom: "16px",
                  border: "1px solid #a94444",
                  borderRadius: "8px",
                  color: "#ffaaaa",
                  background: "rgba(169, 68, 68, 0.12)",
                }}
              >
                {error}
              </div>
            )}
            <div className="crm-form-grid">
              <Input
                label="Property Name"
                placeholder="e.g. Premium Mumbai Office"
                value={propertyName}
                onChange={event => setPropertyName(event.target.value)}
                required
              />

              <div>
                <label className="crm-stat-label">Property Type</label>
                <Select
                  value={propertyType}
                  onChange={event => setPropertyType(event.target.value as PropertyType)}
                  options={propertyTypes}
                />
              </div>

              <Input
                label="Address"
                value={address}
                onChange={event => setAddress(event.target.value)}
                required
              />

              <Input
                label="Locality"
                value={locality}
                onChange={event => setLocality(event.target.value)}
                required
              />

              <Input
                label="City"
                value={city}
                onChange={event => setCity(event.target.value)}
                required
              />

              <Input
                label="State"
                value={state}
                onChange={event => setState(event.target.value)}
                required
              />

              <Input
                label="PIN Code"
                value={pincode}
                onChange={event => setPincode(event.target.value)}
                maxLength={6}
                required
              />

              <Input
                label="Carpet Area (sq. ft.)"
                type="number"
                min="1"
                value={carpetArea}
                onChange={event => setCarpetArea(event.target.value)}
                required
              />

              <Input
                label="Built-up Area (sq. ft.)"
                type="number"
                min="1"
                value={builtUpArea}
                onChange={event => setBuiltUpArea(event.target.value)}
              />

              <Input
                label="Chargeable Area (sq. ft.)"
                type="number"
                min="1"
                value={chargeableArea}
                onChange={event => setChargeableArea(event.target.value)}
              />

              <Input
                label="Rent per sq. ft. (₹)"
                type="number"
                min="0"
                value={rentPerSqFt}
                onChange={event => setRentPerSqFt(event.target.value)}
              />

              <Input
                label="Monthly Rent (₹)"
                type="number"
                min="0"
                value={monthlyRent}
                onChange={event => setMonthlyRent(event.target.value)}
                required
              />

              <Input
                label="Security Deposit (₹)"
                type="number"
                min="0"
                value={securityDeposit}
                onChange={event => setSecurityDeposit(event.target.value)}
              />

              <Input
                label="Maintenance Charges (₹)"
                type="number"
                min="0"
                value={maintenanceCharges}
                onChange={event => setMaintenanceCharges(event.target.value)}
              />

              <Input
                label="Total Floors"
                type="number"
                min="1"
                value={totalFloors}
                onChange={event => setTotalFloors(event.target.value)}
              />

              <Input
                label="Available Floor"
                type="number"
                min="0"
                value={availableFloor}
                onChange={event => setAvailableFloor(event.target.value)}
              />

              <Input
                label="Parking Spaces"
                type="number"
                min="0"
                value={parkingSpaces}
                onChange={event => setParkingSpaces(event.target.value)}
              />

              <div>
                <label className="crm-stat-label">Furnishing Status</label>
                <Select
                  value={furnishingStatus}
                  onChange={event => setFurnishingStatus(event.target.value as FurnishingStatus)}
                  options={furnishingOptions}
                />
              </div>

              <div>
                <label className="crm-stat-label">Property Status</label>
                <Select
                  value={status}
                  onChange={event => setStatus(event.target.value as PropertyStatus)}
                  options={statuses}
                />
              </div>

              <Input
                label="Landlord Name"
                value={landlordName}
                onChange={event => setLandlordName(event.target.value)}
                required
              />

              <Input
                label="Landlord Phone"
                value={landlordPhone}
                onChange={event => setLandlordPhone(event.target.value)}
                placeholder="9876543210"
                required
              />

              <Input
                label="Landlord Email"
                type="email"
                value={landlordEmail}
                onChange={event => setLandlordEmail(event.target.value)}
              />

              <Input
                label="Assigned Consultant"
                value={assignedConsultant}
                onChange={event => setAssignedConsultant(event.target.value)}
              />
            </div>

            <div style={{ marginTop: "16px" }}>
              <Input
                label="Amenities (comma separated)"
                placeholder="Parking, Security, Elevator, Power Backup"
                value={amenities}
                onChange={event => setAmenities(event.target.value)}
              />

              <div style={{ marginTop: "16px" }}>
                <Input
                  label="Description"
                  value={description}
                  onChange={event => setDescription(event.target.value)}
                />
              </div>

              <div style={{ marginTop: "16px" }}>
                <Input
                  label="Additional Notes"
                  value={notes}
                  onChange={event => setNotes(event.target.value)}
                />
              </div>
            </div>

            <div className="crm-modal-actions">
              <Button
                type="button"
                variant="outline"
                disabled={saving}
                onClick={() => {
                  setFormOpen(false);
                  resetForm();
                }}
              >
                Cancel
              </Button>

              <Button type="submit" loading={saving}>
                {editing ? "Save Changes" : "Create Property"}
              </Button>
            </div>
          </form>
        </Modal>

        <Modal
          isOpen={detailsOpen}
          onClose={() => setDetailsOpen(false)}
          title="Property Details"
          description="Complete commercial property information."
          size="lg"
        >
          {selected && (
            <div style={{ display: "grid", gap: "16px" }}>
              <div>
                <p className="crm-stat-label">Property</p>
                <strong>{selected.propertyName}</strong>
              </div>

              <div>
                <p className="crm-stat-label">Type and Status</p>
                <strong>{selected.propertyType} — </strong>
                <Badge variant={statusVariant(selected.status)}>{selected.status}</Badge>
              </div>

              <div>
                <p className="crm-stat-label">Location</p>
                <strong>
                  {selected.address}, {selected.locality}, {selected.city},
                  {selected.state} - {selected.pincode}
                </strong>
              </div>

              <div>
                <p className="crm-stat-label">Area Information</p>
                <strong>
                  Carpet: {selected.carpetArea.toLocaleString("en-IN")} sq. ft.
                  {" | "}Built-up: {selected.builtUpArea?.toLocaleString("en-IN") || "N/A"}
                  {" | "}Chargeable: {selected.chargeableArea?.toLocaleString("en-IN") || "N/A"}
                </strong>
              </div>

              <div>
                <p className="crm-stat-label">Financial Information</p>
                <strong>
                  Monthly Rent: {formatCurrency(selected.monthlyRent)}
                  {" | "}Deposit: {formatCurrency(selected.securityDeposit)}
                  {" | "}Maintenance: {formatCurrency(selected.maintenanceCharges)}
                </strong>
              </div>

              <div>
                <p className="crm-stat-label">Building Information</p>
                <strong>
                  Floor: {selected.availableFloor ?? "N/A"} / {selected.totalFloors ?? "N/A"}
                  {" | "}Parking: {selected.parkingSpaces ?? 0}
                  {" | "}{selected.furnishingStatus}
                </strong>
              </div>

              <div>
                <p className="crm-stat-label">Amenities</p>
                <strong>{selected.amenities.join(", ") || "None specified"}</strong>
              </div>

              <div>
                <p className="crm-stat-label">Landlord</p>
                <strong>{selected.landlordName} — {selected.landlordPhone}</strong>
                <p>{selected.landlordEmail || "No email provided"}</p>
              </div>

              <div>
                <p className="crm-stat-label">Assigned Consultant</p>
                <strong>{selected.assignedConsultant || "Not assigned"}</strong>
              </div>

              <div>
                <p className="crm-stat-label">Description and Notes</p>
                <p>{selected.description || "No description provided"}</p>
                <p>{selected.notes || "No additional notes"}</p>
              </div>

              <div className="crm-modal-actions">
                {canManage && <Button
                  variant="outline"
                  onClick={() => openEditForm(selected)}
                >
                  <Pencil size={15} /> Edit Property
                </Button>}

                {canDelete && <Button
                  variant="danger"
                  onClick={() => {
                    setDetailsOpen(false);
                    setDeleteOpen(true);
                  }}
                >
                  <Trash2 size={15} /> Delete
                </Button>}
              </div>
            </div>
          )}
        </Modal>

        <Modal
          isOpen={deleteOpen}
          onClose={() => {
            if (!saving) setDeleteOpen(false);
          }}
          title="Delete Property"
          description="This action cannot be undone."
          size="sm"
        >
          <p>
            Are you sure you want to delete{" "}
            <strong>{selected?.propertyName}</strong>?
          </p>

          <div className="crm-modal-actions">
            <Button
              variant="outline"
              disabled={saving}
              onClick={() => setDeleteOpen(false)}
            >
              Cancel
            </Button>

            <Button
              variant="danger"
              loading={saving}
              onClick={handleDelete}
            >
              Delete Property
            </Button>
          </div>
        </Modal>
      </div>
    </WorkspaceShell>
  );
}

