import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, GitBranch, Search } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Column, DataTable } from "@/components/ui/DataTable";
import { EmptyState } from "@/components/ui/EmptyState";
import { useNexus } from "@/store/nexusStore";
import { RoutingLog } from "@/types/domain";

export function RoutingLogsPage() {
  const { routingLogs } = useNexus();
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [decision, setDecision] = useState("all");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return routingLogs.filter((l) => {
      const matchesQ =
        !q ||
        l.target_company.toLowerCase().includes(q) ||
        l.post_title.toLowerCase().includes(q) ||
        l.rationale.toLowerCase().includes(q);
      const matchesDec = decision === "all" || l.decision === decision;
      return matchesQ && matchesDec;
    });
  }, [routingLogs, search, decision]);

  const columns: Column<RoutingLog>[] = [
    {
      key: "company",
      header: "Target Agent",
      sortable: true,
      sortValue: (r) => r.target_company,
      render: (r) => <span className="font-medium text-[#F8FAFC]">{r.target_company}</span>,
    },
    {
      key: "post",
      header: "Post",
      render: (r) => <span className="text-xs text-[#94A3B8] line-clamp-1 max-w-xs">{r.post_title}</span>,
    },
    {
      key: "vector",
      header: "Vector",
      sortable: true,
      sortValue: (r) => r.vector_score,
      render: (r) => <span className="font-mono text-xs text-[#22D3EE]">{r.vector_score.toFixed(2)}</span>,
    },
    {
      key: "final",
      header: "Final Score",
      sortable: true,
      sortValue: (r) => r.final_score,
      render: (r) => <span className="font-mono text-xs text-[#F8FAFC]">{r.final_score.toFixed(2)}</span>,
    },
    {
      key: "decision",
      header: "Decision",
      sortable: true,
      sortValue: (r) => r.decision,
      render: (r) => (
        <Badge variant={r.decision === "matched" ? "success" : "warning"} dot>
          {r.decision}
        </Badge>
      ),
    },
    {
      key: "latency",
      header: "Latency",
      sortable: true,
      sortValue: (r) => r.latency_ms,
      render: (r) => <span className="font-mono text-xs text-[#94A3B8]">{r.latency_ms}ms</span>,
    },
  ];

  return (
    <div className="space-y-6">
      <button type="button" onClick={() => navigate("/routing")} className="nexus-btn-ghost px-0 text-xs">
        <ArrowLeft className="w-4 h-4" /> Back to Routing Engine
      </button>

      <div>
        <h1 className="text-2xl font-semibold text-[#F8FAFC]">Routing Logs</h1>
        <p className="text-sm text-[#94A3B8] mt-1">
          Auditable log of every semantic candidate evaluation, score breakdown, and decision rationale.
        </p>
      </div>

      <div className="nexus-card p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search company, post, or rationale..."
            className="nexus-input pl-9"
          />
        </div>
        <select
          value={decision}
          onChange={(e) => setDecision(e.target.value)}
          className="nexus-input sm:w-44"
        >
          <option value="all">All Decisions</option>
          <option value="matched">Matched</option>
          <option value="filtered">Filtered</option>
        </select>
      </div>

      <DataTable
        data={filtered}
        columns={columns}
        keyExtractor={(r) => r.id}
        onRowClick={(r) => navigate(`/posts/${r.post_id}`)}
        emptyState={
          <EmptyState
            icon={<GitBranch className="w-6 h-6" />}
            title="No routing logs found"
            description="Adjust your filters to inspect historical semantic routing decisions."
          />
        }
      />
    </div>
  );
}
