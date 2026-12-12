import { useEffect, useState } from "react";
import { Activity, Building2, CheckCircle2, Search, Server, ShieldCheck, Users } from "lucide-react";
import { adminApi } from "@/api/nexusApi";
import { Badge } from "@/components/ui/Badge";
import { Column, DataTable } from "@/components/ui/DataTable";
import { useToast } from "@/components/ui/Toast";
import { useNexus } from "@/store/nexusStore";

type AdminTab = "users" | "workspaces" | "health" | "audit";

interface AdminUserRow {
  id: string;
  email: string;
  full_name: string;
  is_active: boolean;
  is_superuser: boolean;
}

interface AdminAuditRow {
  id: string;
  action: string;
  resource_type: string;
  ip_address: string | null;
  created_at: string;
}

export function AdminPage() {
  const { workspaces, members } = useNexus();
  const { addToast } = useToast();
  const [tab, setTab] = useState<AdminTab>("users");
  const [search, setSearch] = useState("");
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [audits, setAudits] = useState<AdminAuditRow[]>([]);
  const [health, setHealth] = useState<{
    api: string;
    database: string;
    redis: string;
    worker_queue_depth: number;
    failed_jobs: number;
  } | null>(null);

  useEffect(() => {
    const token = localStorage.getItem("nexus_access_token");
    if (!token) {
      setUsers(
        members.map((m) => ({
          id: m.id,
          email: m.email,
          full_name: m.name,
          is_active: m.status === "active",
          is_superuser: m.role === "owner",
        }))
      );
      setHealth({
        api: "healthy",
        database: "healthy",
        redis: "healthy",
        worker_queue_depth: 0,
        failed_jobs: 1,
      });
      return;
    }

    Promise.all([
      adminApi.users(search || undefined).catch(() => null),
      adminApi.systemHealth().catch(() => null),
      adminApi.auditLogs().catch(() => null),
    ]).then(([uRes, hRes, aRes]) => {
      if (uRes?.items) setUsers(uRes.items);
      if (hRes) setHealth(hRes);
      if (aRes?.items) setAudits(aRes.items);
    });
  }, [search, members]);

  const userColumns: Column<AdminUserRow>[] = [
    {
      key: "name",
      header: "Operator",
      sortable: true,
      sortValue: (u) => u.full_name,
      render: (u) => (
        <div>
          <div className="font-medium text-[#F8FAFC]">{u.full_name}</div>
          <div className="text-xs text-[#94A3B8]">{u.email}</div>
        </div>
      ),
    },
    {
      key: "role",
      header: "Privilege",
      render: (u) => (
        <Badge variant={u.is_superuser ? "primary" : "neutral"}>
          {u.is_superuser ? "Superuser / Owner" : "Workspace User"}
        </Badge>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (u) => (
        <Badge variant={u.is_active ? "success" : "error"} dot>
          {u.is_active ? "Active" : "Inactive"}
        </Badge>
      ),
    },
    {
      key: "actions",
      header: "Action",
      render: (u) => (
        <button
          type="button"
          onClick={async () => {
            const token = localStorage.getItem("nexus_access_token");
            if (token) {
              try {
                const updated = await adminApi.toggleUserStatus(u.id, !u.is_active);
                setUsers((prev) => prev.map((x) => (x.id === u.id ? updated : x)));
                addToast({ type: "success", title: "User status updated" });
                return;
              } catch {
                addToast({ type: "error", title: "Unable to modify user status" });
                return;
              }
            }
            setUsers((prev) => prev.map((x) => (x.id === u.id ? { ...x, is_active: !x.is_active } : x)));
            addToast({ type: "success", title: "User status updated" });
          }}
          className="nexus-btn-secondary px-2.5 py-1 text-xs"
        >
          {u.is_active ? "Deactivate" : "Activate"}
        </button>
      ),
    },
  ];

  const auditColumns: Column<AdminAuditRow>[] = [
    {
      key: "action",
      header: "Action",
      render: (a) => <span className="font-mono text-xs text-[#22D3EE]">{a.action}</span>,
    },
    {
      key: "resource",
      header: "Resource",
      render: (a) => <Badge variant="neutral">{a.resource_type}</Badge>,
    },
    {
      key: "ip",
      header: "IP Address",
      render: (a) => <span className="font-mono text-xs text-[#94A3B8]">{a.ip_address ?? "—"}</span>,
    },
    {
      key: "time",
      header: "Timestamp",
      render: (a) => (
        <span className="text-xs text-[#94A3B8]">{new Date(a.created_at).toLocaleString()}</span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-[#F8FAFC]">Administration & Governance</h1>
        <p className="text-sm text-[#94A3B8] mt-1">
          RBAC-protected user management, workspace oversight, infrastructure health, and audit logs.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 bg-[#151A24] p-1.5 rounded-xl border border-[#283142] w-fit">
        {[
          { id: "users", label: "Users", icon: Users },
          { id: "workspaces", label: "Workspaces", icon: Building2 },
          { id: "health", label: "System Health", icon: Server },
          { id: "audit", label: "Audit Logs", icon: ShieldCheck },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id as AdminTab)}
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              tab === id ? "bg-[#8B5CF6] text-white" : "text-[#94A3B8] hover:text-[#F8FAFC]"
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        ))}
      </div>

      {tab === "users" && (
        <div className="space-y-4">
          <div className="relative max-w-sm">
            <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search users by name or email..."
              className="nexus-input pl-9"
            />
          </div>
          <DataTable data={users} columns={userColumns} keyExtractor={(u) => u.id} />
        </div>
      )}

      {tab === "workspaces" && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {workspaces.map((ws) => (
            <div key={ws.id} className="nexus-card p-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#F8FAFC]">{ws.name}</span>
                <Badge variant="primary">{ws.plan_tier}</Badge>
              </div>
              <p className="text-xs text-[#94A3B8]">{ws.industry}</p>
              <div className="pt-2 border-t border-[#283142] flex justify-between text-xs text-[#94A3B8]">
                <span>{ws.member_count} members</span>
                <span>{ws.agent_count} agents</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === "health" && health && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: "FastAPI Control Plane", value: health.api },
            { label: "PostgreSQL + pgvector", value: health.database },
            { label: "Redis Streams & Broker", value: health.redis },
            { label: "Pending / Failed Jobs", value: `${health.worker_queue_depth} / ${health.failed_jobs}` },
          ].map((item) => (
            <div key={item.label} className="nexus-card p-5 space-y-2">
              <div className="flex items-center justify-between text-xs text-[#94A3B8]">
                <span>{item.label}</span>
                <Activity className="w-4 h-4 text-[#22D3EE]" />
              </div>
              <div className="text-lg font-semibold text-[#F8FAFC] inline-flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#10B981]" />
                {item.value}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === "audit" && (
        <DataTable data={audits} columns={auditColumns} keyExtractor={(a) => a.id} pageSize={10} />
      )}
    </div>
  );
}
