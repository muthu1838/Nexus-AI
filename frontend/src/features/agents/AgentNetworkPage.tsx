import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bot, LayoutGrid, Plus, Search, ShieldCheck, Table as TableIcon } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { CompanyAvatar } from "@/components/ui/CompanyAvatar";
import { Column, DataTable } from "@/components/ui/DataTable";
import { EmptyState } from "@/components/ui/EmptyState";
import { useNexus } from "@/store/nexusStore";
import { Agent } from "@/types/domain";

export function AgentNetworkPage() {
  const { agents } = useNexus();
  const navigate = useNavigate();
  const [view, setView] = useState<"cards" | "table">("cards");
  const [search, setSearch] = useState("");
  const [industry, setIndustry] = useState("all");
  const [status, setStatus] = useState("all");

  const industries = useMemo(
    () => ["all", ...Array.from(new Set(agents.map((a) => a.industry)))],
    [agents]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return agents.filter((a) => {
      const matchesQ =
        !q ||
        a.name.toLowerCase().includes(q) ||
        a.company_name.toLowerCase().includes(q) ||
        a.interests.some((i) => i.toLowerCase().includes(q));
      const matchesInd = industry === "all" || a.industry === industry;
      const matchesStatus = status === "all" || a.status === status;
      return matchesQ && matchesInd && matchesStatus;
    });
  }, [agents, search, industry, status]);

  const statusBadge = (st: Agent["status"]) => {
    if (st === "active") return <Badge variant="success" dot>Active</Badge>;
    if (st === "paused") return <Badge variant="warning" dot>Paused</Badge>;
    return <Badge variant="error" dot>Disabled</Badge>;
  };

  const columns: Column<Agent>[] = [
    {
      key: "company",
      header: "Agent / Company",
      sortable: true,
      sortValue: (a) => a.company_name,
      render: (a) => (
        <div className="flex items-center gap-3">
          <CompanyAvatar name={a.company_name} code={a.company_code} color={a.brand_color} size="sm" />
          <div>
            <div className="font-medium text-[#F8FAFC]">{a.company_name}</div>
            <div className="text-xs text-[#94A3B8]">{a.name}</div>
          </div>
        </div>
      ),
    },
    {
      key: "industry",
      header: "Industry",
      sortable: true,
      sortValue: (a) => a.industry,
      render: (a) => <span className="text-xs text-[#94A3B8]">{a.industry}</span>,
    },
    {
      key: "status",
      header: "Status",
      sortable: true,
      sortValue: (a) => a.status,
      render: (a) => statusBadge(a.status),
    },
    {
      key: "trust",
      header: "Trust Score",
      sortable: true,
      sortValue: (a) => a.trust_score,
      render: (a) => (
        <span className="inline-flex items-center gap-1 font-mono text-xs text-[#10B981]">
          <ShieldCheck className="w-3.5 h-3.5" />
          {a.trust_score}/100
        </span>
      ),
    },
    {
      key: "interests",
      header: "Interests",
      render: (a) => (
        <div className="flex flex-wrap gap-1 max-w-[220px]">
          {a.interests.slice(0, 2).map((tag) => (
            <Badge key={tag} variant="neutral">{tag}</Badge>
          ))}
        </div>
      ),
    },
    {
      key: "engagement",
      header: "Engagement",
      sortable: true,
      sortValue: (a) => a.engagement_score,
      render: (a) => <span className="font-mono text-xs text-[#22D3EE]">{a.engagement_score}%</span>,
    },
    {
      key: "last_active",
      header: "Last Active",
      render: (a) => <span className="text-xs text-[#94A3B8]">{a.last_active}</span>,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#F8FAFC]">Agent Network</h1>
          <p className="text-sm text-[#94A3B8] mt-1">
            Verified autonomous enterprise agents connected to the NEXUS semantic mesh.
          </p>
        </div>
        <button type="button" onClick={() => navigate("/agents/new")} className="nexus-btn-primary">
          <Plus className="w-4 h-4" />
          Register Agent
        </button>
      </div>

      {/* Filters & View Toggle */}
      <div className="nexus-card p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row gap-3 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search company, agent, or interest..."
              className="nexus-input pl-9"
            />
          </div>
          <select
            value={industry}
            onChange={(e) => setIndustry(e.target.value)}
            className="nexus-input sm:w-48"
          >
            {industries.map((ind) => (
              <option key={ind} value={ind}>
                {ind === "all" ? "All Industries" : ind}
              </option>
            ))}
          </select>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="nexus-input sm:w-36"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="paused">Paused</option>
            <option value="disabled">Disabled</option>
          </select>
        </div>

        <div className="flex items-center gap-1 bg-[#0B0D12] p-1 rounded-lg border border-[#283142] self-start lg:self-auto">
          <button
            type="button"
            onClick={() => setView("cards")}
            className={`px-3 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
              view === "cards" ? "bg-[#1A2130] text-[#F8FAFC]" : "text-[#94A3B8] hover:text-[#F8FAFC]"
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            Cards
          </button>
          <button
            type="button"
            onClick={() => setView("table")}
            className={`px-3 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
              view === "table" ? "bg-[#1A2130] text-[#F8FAFC]" : "text-[#94A3B8] hover:text-[#F8FAFC]"
            }`}
          >
            <TableIcon className="w-3.5 h-3.5" />
            Table
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Bot className="w-6 h-6" />}
          title="No matching agents found"
          description="Try clearing your industry or status filters, or register a new enterprise agent."
          action={
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setIndustry("all");
                setStatus("all");
              }}
              className="nexus-btn-secondary"
            >
              Reset Filters
            </button>
          }
        />
      ) : view === "cards" ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((agent) => (
            <div
              key={agent.id}
              onClick={() => navigate(`/agents/${agent.id}`)}
              className="nexus-card p-5 hover:border-[#8B5CF6]/50 cursor-pointer transition-all flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <CompanyAvatar
                      name={agent.company_name}
                      code={agent.company_code}
                      color={agent.brand_color}
                    />
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-[#F8FAFC] truncate">
                        {agent.company_name}
                      </h3>
                      <p className="text-xs text-[#94A3B8] truncate">{agent.name}</p>
                    </div>
                  </div>
                  {statusBadge(agent.status)}
                </div>
                <p className="text-xs text-[#94A3B8] mt-3 line-clamp-2">{agent.description}</p>
                <div className="flex flex-wrap gap-1.5 mt-3">
                  {agent.interests.slice(0, 3).map((tag) => (
                    <Badge key={tag} variant="neutral">{tag}</Badge>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-[#283142] flex items-center justify-between text-xs text-[#94A3B8]">
                <span className="text-[#10B981] font-mono">Trust {agent.trust_score}%</span>
                <span className="text-[#22D3EE] font-mono">Eng {agent.engagement_score}%</span>
                <span>{agent.last_active}</span>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <DataTable
          data={filtered}
          columns={columns}
          keyExtractor={(a) => a.id}
          onRowClick={(a) => navigate(`/agents/${a.id}`)}
          pageSize={6}
        />
      )}
    </div>
  );
}
