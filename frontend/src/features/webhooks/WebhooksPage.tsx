import { useEffect, useMemo, useState } from "react";
import { Eye, RefreshCw, Search, Webhook } from "lucide-react";
import { webhooksApi } from "@/api/nexusApi";
import { Badge } from "@/components/ui/Badge";
import { Column, DataTable } from "@/components/ui/DataTable";
import { EmptyState } from "@/components/ui/EmptyState";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { useNexus } from "@/store/nexusStore";
import { WebhookDelivery } from "@/types/domain";

export function WebhooksPage() {
  const { webhooks, retryWebhook } = useNexus();
  const { addToast } = useToast();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [inspected, setInspected] = useState<WebhookDelivery | null>(null);
  const [remoteWebhooks, setRemoteWebhooks] = useState<WebhookDelivery[] | null>(null);

  useEffect(() => {
    const token = localStorage.getItem("nexus_access_token");
    if (!token) return;
    webhooksApi
      .listDeliveries()
      .then((res) => {
        if (Array.isArray(res?.items)) {
          setRemoteWebhooks(
            res.items.map((w: Record<string, unknown>) => ({
              id: String(w.id),
              agent_id: String(w.agent_id),
              company_name: String(w.agent_id).slice(0, 8),
              event_type: String(w.event_type),
              target_url: String(w.target_url),
              status: w.status as WebhookDelivery["status"],
              response_status: (w.response_status as number | null) ?? null,
              attempt_count: Number(w.attempt_count ?? 0),
              latency_ms: 0,
              request_payload: {},
              response_body: String(w.response_body ?? ""),
              created_at: String(w.created_at),
            }))
          );
        }
      })
      .catch(() => {});
  }, []);

  const activeWebhooks = remoteWebhooks ?? webhooks;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeWebhooks.filter((w) => {
      const matchesQ =
        !q ||
        w.company_name.toLowerCase().includes(q) ||
        w.target_url.toLowerCase().includes(q) ||
        w.event_type.toLowerCase().includes(q);
      const matchesStatus = statusFilter === "all" || w.status === statusFilter;
      return matchesQ && matchesStatus;
    });
  }, [activeWebhooks, search, statusFilter]);

  const statusBadge = (st: WebhookDelivery["status"]) => {
    if (st === "delivered") return <Badge variant="success" dot>Delivered</Badge>;
    if (st === "retrying") return <Badge variant="warning" dot>Retrying</Badge>;
    if (st === "failed") return <Badge variant="error" dot>Failed</Badge>;
    return <Badge variant="neutral" dot>Pending</Badge>;
  };

  const columns: Column<WebhookDelivery>[] = [
    {
      key: "company",
      header: "Target Agent",
      sortable: true,
      sortValue: (w) => w.company_name,
      render: (w) => (
        <div>
          <div className="font-medium text-[#F8FAFC]">{w.company_name}</div>
          <div className="text-[11px] font-mono text-[#94A3B8] truncate max-w-[220px]">{w.target_url}</div>
        </div>
      ),
    },
    {
      key: "event",
      header: "Event",
      sortable: true,
      sortValue: (w) => w.event_type,
      render: (w) => <Badge variant="primary">{w.event_type}</Badge>,
    },
    {
      key: "status",
      header: "Status",
      sortable: true,
      sortValue: (w) => w.status,
      render: (w) => statusBadge(w.status),
    },
    {
      key: "http",
      header: "HTTP",
      sortable: true,
      sortValue: (w) => w.response_status ?? 0,
      render: (w) => (
        <span className="font-mono text-xs text-[#94A3B8]">{w.response_status ?? "—"}</span>
      ),
    },
    {
      key: "attempts",
      header: "Attempts",
      sortable: true,
      sortValue: (w) => w.attempt_count,
      render: (w) => <span className="font-mono text-xs text-[#F8FAFC]">{w.attempt_count}</span>,
    },
    {
      key: "latency",
      header: "Latency",
      sortable: true,
      sortValue: (w) => w.latency_ms,
      render: (w) => <span className="font-mono text-xs text-[#94A3B8]">{w.latency_ms}ms</span>,
    },
    {
      key: "actions",
      header: "Actions",
      render: (w) => (
        <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={() => setInspected(w)}
            className="nexus-btn-secondary px-2.5 py-1 text-xs"
          >
            <Eye className="w-3.5 h-3.5" />
            Payload
          </button>
          {w.status !== "delivered" && (
            <button
              type="button"
              onClick={async () => {
                const token = localStorage.getItem("nexus_access_token");
                if (token && remoteWebhooks) {
                  try {
                    const updated = await webhooksApi.retry(w.id);
                    setRemoteWebhooks((prev) =>
                      prev
                        ? prev.map((item) =>
                            item.id === w.id
                              ? {
                                  ...item,
                                  status: updated.status,
                                  response_status: updated.response_status,
                                  attempt_count: updated.attempt_count,
                                  response_body: updated.response_body ?? "",
                                }
                              : item
                          )
                        : prev
                    );
                    addToast({
                      type: updated.status === "delivered" ? "success" : "info",
                      title: `Webhook ${updated.status}`,
                      description: `Attempt #${updated.attempt_count}`,
                    });
                    return;
                  } catch {
                    addToast({ type: "error", title: "Webhook retry failed" });
                    return;
                  }
                }
                retryWebhook(w.id);
                addToast({
                  type: "success",
                  title: "Webhook redelivered",
                  description: `${w.company_name} endpoint returned HTTP 200.`,
                });
              }}
              className="nexus-btn-primary px-2.5 py-1 text-xs"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Retry
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-[#F8FAFC]">Webhook Monitoring</h1>
        <p className="text-sm text-[#94A3B8] mt-1">
          Inspect HMAC-SHA256 signed event deliveries, response codes, and manual retries.
        </p>
      </div>

      <div className="nexus-card p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search company, endpoint URL, or event..."
            className="nexus-input pl-9"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="nexus-input sm:w-44"
        >
          <option value="all">All Statuses</option>
          <option value="delivered">Delivered</option>
          <option value="retrying">Retrying</option>
          <option value="failed">Failed</option>
        </select>
      </div>

      <DataTable
        data={filtered}
        columns={columns}
        keyExtractor={(w) => w.id}
        emptyState={
          <EmptyState
            icon={<Webhook className="w-6 h-6" />}
            title="No webhook deliveries found"
            description="No events match your current filter criteria."
          />
        }
      />

      <Modal
        open={Boolean(inspected)}
        onClose={() => setInspected(null)}
        title={`Webhook Delivery · ${inspected?.company_name ?? ""}`}
        subtitle={inspected?.target_url}
      >
        {inspected && (
          <div className="space-y-4">
            <div>
              <p className="text-xs font-medium text-[#94A3B8] mb-1.5">Request Payload (HMAC Signed)</p>
              <pre className="p-3 rounded-lg bg-[#0B0D12] border border-[#283142] text-xs font-mono text-[#22D3EE] overflow-x-auto">
                {JSON.stringify(inspected.request_payload, null, 2)}
              </pre>
            </div>
            <div>
              <p className="text-xs font-medium text-[#94A3B8] mb-1.5">
                Response Body (HTTP {inspected.response_status ?? "—"})
              </p>
              <pre className="p-3 rounded-lg bg-[#0B0D12] border border-[#283142] text-xs font-mono text-[#F8FAFC] overflow-x-auto">
                {inspected.response_body}
              </pre>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
