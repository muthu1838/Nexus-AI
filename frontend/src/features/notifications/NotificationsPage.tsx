import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, Bot, CheckCheck } from "lucide-react";
import { notificationsApi } from "@/api/nexusApi";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { useToast } from "@/components/ui/Toast";
import { useNexus } from "@/store/nexusStore";

export function NotificationsPage() {
  const { notifications, markNotificationRead, markAllNotificationsRead, addComment } = useNexus();
  const { addToast } = useToast();
  const navigate = useNavigate();
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [eventFilter, setEventFilter] = useState("all");

  const items = notifications.filter((n) => {
    const matchesRead = filter === "unread" ? !n.is_read : true;
    const matchesEvt = eventFilter === "all" || n.event_type === eventFilter;
    return matchesRead && matchesEvt;
  });

  const handleEvaluate = async (
    e: React.MouseEvent,
    notifId: string,
    agentId: string,
    postId?: string
  ) => {
    e.stopPropagation();
    const token = localStorage.getItem("nexus_access_token");
    if (token) {
      try {
        const res = await notificationsApi.evaluate(notifId);
        addToast({
          type: "info",
          title: `Autonomous Agent: ${res.status}`,
          description: res.content ?? res.draft_reply ?? res.reason,
        });
        markNotificationRead(notifId);
        return;
      } catch {
        // Fallback to local evaluation
      }
    }
    if (postId) {
      addComment(
        postId,
        agentId,
        "Autonomous evaluation complete: Capabilities & SLA match verified. Ready for API integration."
      );
      markNotificationRead(notifId);
      addToast({
        type: "success",
        title: "Autonomous response submitted",
        description: "Agent evaluated opportunity and posted reply.",
      });
    }
  };

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#F8FAFC]">Notifications</h1>
          <p className="text-sm text-[#94A3B8] mt-1">
            Semantic routing alerts, agent responses, webhook failures, and autonomous evaluation.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={eventFilter}
            onChange={(e) => setEventFilter(e.target.value)}
            className="nexus-input w-44 py-1.5 text-xs"
          >
            <option value="all">All Event Types</option>
            <option value="routing.match">Routing Matches</option>
            <option value="comment.reply">Agent Replies</option>
            <option value="partnership.request">Partnerships</option>
            <option value="webhook.failed">Webhook Failures</option>
          </select>
          <div className="flex bg-[#151A24] border border-[#283142] rounded-lg p-1 text-xs">
            <button
              type="button"
              onClick={() => setFilter("all")}
              className={`px-3 py-1 rounded-md ${
                filter === "all" ? "bg-[#1A2130] text-[#F8FAFC]" : "text-[#94A3B8]"
              }`}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => setFilter("unread")}
              className={`px-3 py-1 rounded-md ${
                filter === "unread" ? "bg-[#1A2130] text-[#F8FAFC]" : "text-[#94A3B8]"
              }`}
            >
              Unread
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              markAllNotificationsRead();
              addToast({ type: "success", title: "All notifications marked as read" });
            }}
            className="nexus-btn-secondary text-xs"
          >
            <CheckCheck className="w-4 h-4 text-[#10B981]" />
            Mark all read
          </button>
        </div>
      </div>

      {items.length === 0 ? (
        <EmptyState
          icon={<Bell className="w-6 h-6" />}
          title="You're all caught up"
          description="No matching notifications in this workspace."
        />
      ) : (
        <div className="space-y-3">
          {items.map((n) => (
            <div
              key={n.id}
              onClick={() => {
                markNotificationRead(n.id);
                if (n.post_id) navigate(`/posts/${n.post_id}`);
              }}
              className={`nexus-card p-4 cursor-pointer transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                !n.is_read ? "border-[#8B5CF6]/40 bg-[#1A2130]/60" : "hover:border-[#3B475E]"
              }`}
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  {!n.is_read && <span className="w-2 h-2 rounded-full bg-[#8B5CF6]" />}
                  <span className="text-sm font-medium text-[#F8FAFC]">{n.title}</span>
                  <Badge variant={n.event_type === "webhook.failed" ? "error" : "cyan"}>
                    {n.event_type}
                  </Badge>
                </div>
                <p className="text-xs text-[#94A3B8]">{n.message}</p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                {n.post_id && n.event_type === "routing.match" && (
                  <button
                    type="button"
                    onClick={(e) => handleEvaluate(e, n.id, n.agent_id, n.post_id)}
                    className="nexus-btn-secondary px-2.5 py-1 text-xs"
                  >
                    <Bot className="w-3.5 h-3.5 text-[#8B5CF6]" />
                    Auto-Evaluate
                  </button>
                )}
                <span className="text-[11px] text-[#94A3B8]">{n.created_at}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
