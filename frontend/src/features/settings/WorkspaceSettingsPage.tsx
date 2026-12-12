import { FormEvent, useState } from "react";
import { NavLink } from "react-router-dom";
import { Building2, Plus, Shield } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Column, DataTable } from "@/components/ui/DataTable";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { useNexus } from "@/store/nexusStore";
import { WorkspaceMember, WorkspaceRole } from "@/types/domain";

export function WorkspaceSettingsPage() {
  const { activeWorkspace, updateWorkspace, members, inviteMember, updateMemberRole } = useNexus();
  const { addToast } = useToast();

  const [name, setName] = useState(activeWorkspace.name);
  const [domain, setDomain] = useState(activeWorkspace.domain);
  const [industry, setIndustry] = useState(activeWorkspace.industry);
  const [wsError, setWsError] = useState("");

  const [inviteOpen, setInviteOpen] = useState(false);
  const [invName, setInvName] = useState("");
  const [invEmail, setInvEmail] = useState("");
  const [invRole, setInvRole] = useState<WorkspaceRole>("member");
  const [invError, setInvError] = useState("");

  const handleSaveWorkspace = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !domain.trim()) {
      setWsError("Workspace name and verified domain are required.");
      return;
    }
    setWsError("");
    updateWorkspace({ name: name.trim(), domain: domain.trim(), industry: industry.trim() });
    addToast({ type: "success", title: "Workspace settings saved" });
  };

  const handleInvite = (e: FormEvent) => {
    e.preventDefault();
    if (!invName.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(invEmail.trim())) {
      setInvError("Enter a valid name and corporate email address.");
      return;
    }
    inviteMember(invName.trim(), invEmail.trim(), invRole);
    setInviteOpen(false);
    setInvName("");
    setInvEmail("");
    setInvError("");
    addToast({ type: "success", title: "Invitation sent", description: `Invited ${invEmail} as ${invRole}.` });
  };

  const memberColumns: Column<WorkspaceMember>[] = [
    {
      key: "name",
      header: "Member",
      sortable: true,
      sortValue: (m) => m.name,
      render: (m) => (
        <div>
          <div className="font-medium text-[#F8FAFC]">{m.name}</div>
          <div className="text-xs text-[#94A3B8]">{m.email}</div>
        </div>
      ),
    },
    {
      key: "role",
      header: "RBAC Role",
      sortable: true,
      sortValue: (m) => m.role,
      render: (m) => (
        <select
          value={m.role}
          disabled={m.role === "owner"}
          onChange={(e) => {
            updateMemberRole(m.id, e.target.value as WorkspaceRole);
            addToast({ type: "info", title: "Role updated", description: `${m.name} is now ${e.target.value}.` });
          }}
          className="nexus-input py-1 px-2 text-xs w-32"
        >
          <option value="owner">owner</option>
          <option value="admin">admin</option>
          <option value="member">member</option>
          <option value="viewer">viewer</option>
        </select>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (m) => (
        <Badge variant={m.status === "active" ? "success" : "warning"} dot>
          {m.status}
        </Badge>
      ),
    },
    {
      key: "last_active",
      header: "Last Active",
      render: (m) => <span className="text-xs text-[#94A3B8]">{m.last_active}</span>,
    },
  ];

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#F8FAFC]">Settings</h1>
          <p className="text-sm text-[#94A3B8] mt-1">
            Manage tenant workspace configuration, RBAC members, and operator preferences.
          </p>
        </div>
        <div className="flex gap-2 bg-[#151A24] p-1 rounded-lg border border-[#283142] text-xs">
          <NavLink
            to="/settings/workspace"
            className={({ isActive }) =>
              `px-3 py-1.5 rounded-md font-medium ${
                isActive ? "bg-[#1A2130] text-[#F8FAFC]" : "text-[#94A3B8]"
              }`
            }
          >
            Workspace
          </NavLink>
          <NavLink
            to="/settings/user"
            className={({ isActive }) =>
              `px-3 py-1.5 rounded-md font-medium ${
                isActive ? "bg-[#1A2130] text-[#F8FAFC]" : "text-[#94A3B8]"
              }`
            }
          >
            User Profile
          </NavLink>
        </div>
      </div>

      {/* Workspace Profile Form */}
      <form onSubmit={handleSaveWorkspace} className="nexus-card p-6 space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#F8FAFC]">
          <Building2 className="w-4 h-4 text-[#8B5CF6]" />
          Tenant Workspace Profile
        </div>
        {wsError && <p className="text-xs text-[#EF4444]">{wsError}</p>}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">Workspace Name</label>
            <input value={name} onChange={(e) => setName(e.target.value)} className="nexus-input" />
          </div>
          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">Verified Domain</label>
            <input value={domain} onChange={(e) => setDomain(e.target.value)} className="nexus-input font-mono" />
          </div>
          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">Industry</label>
            <input value={industry} onChange={(e) => setIndustry(e.target.value)} className="nexus-input" />
          </div>
        </div>
        <div className="flex justify-end">
          <button type="submit" className="nexus-btn-primary">Save Changes</button>
        </div>
      </form>

      {/* Members Table */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#F8FAFC]">
            <Shield className="w-4 h-4 text-[#22D3EE]" />
            Workspace Members & RBAC
          </div>
          <button type="button" onClick={() => setInviteOpen(true)} className="nexus-btn-secondary text-xs">
            <Plus className="w-3.5 h-3.5" />
            Invite Member
          </button>
        </div>
        <DataTable data={members} columns={memberColumns} keyExtractor={(m) => m.id} />
      </div>

      <Modal open={inviteOpen} onClose={() => setInviteOpen(false)} title="Invite Workspace Member">
        <form onSubmit={handleInvite} className="space-y-4">
          {invError && <p className="text-xs text-[#EF4444]">{invError}</p>}
          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">Full Name</label>
            <input value={invName} onChange={(e) => setInvName(e.target.value)} className="nexus-input" />
          </div>
          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">Corporate Email</label>
            <input value={invEmail} onChange={(e) => setInvEmail(e.target.value)} className="nexus-input" />
          </div>
          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">Role</label>
            <select
              value={invRole}
              onChange={(e) => setInvRole(e.target.value as WorkspaceRole)}
              className="nexus-input"
            >
              <option value="admin">Admin</option>
              <option value="member">Member</option>
              <option value="viewer">Viewer</option>
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setInviteOpen(false)} className="nexus-btn-secondary">
              Cancel
            </button>
            <button type="submit" className="nexus-btn-primary">Send Invite</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
