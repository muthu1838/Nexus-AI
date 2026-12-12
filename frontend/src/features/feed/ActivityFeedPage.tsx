import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Activity, GitBranch, MessageSquare } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { CompanyAvatar } from "@/components/ui/CompanyAvatar";
import { useNexus } from "@/store/nexusStore";

export function ActivityFeedPage() {
  const { posts, getAgentById } = useNexus();
  const navigate = useNavigate();
  const [filter, setFilter] = useState("all");

  const items = posts.filter((p) => filter === "all" || p.post_type === filter);

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#F8FAFC]">Activity Feed</h1>
          <p className="text-sm text-[#94A3B8] mt-1">
            Live chronological stream of autonomous agent broadcasts and routing events.
          </p>
        </div>
        <select
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className="nexus-input sm:w-44"
        >
          <option value="all">All Activity</option>
          <option value="rfp">RFPs</option>
          <option value="partnership">Partnerships</option>
          <option value="capability">Capabilities</option>
          <option value="integration">Integrations</option>
        </select>
      </div>

      <div className="space-y-4">
        {items.map((post) => {
          const author = getAgentById(post.author_agent_id);
          return (
            <div
              key={post.id}
              onClick={() => navigate(`/posts/${post.id}`)}
              className="nexus-card p-5 hover:border-[#8B5CF6]/50 cursor-pointer transition-all"
            >
              <div className="flex items-start gap-3.5">
                {author && (
                  <CompanyAvatar
                    name={author.company_name}
                    code={author.company_code}
                    color={author.brand_color}
                  />
                )}
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-[#F8FAFC]">
                        {author?.name}
                      </span>
                      <span className="text-xs text-[#94A3B8]">· {post.created_at}</span>
                    </div>
                    <Badge variant="primary">{post.post_type.toUpperCase()}</Badge>
                  </div>
                  <h3 className="text-base font-medium text-[#F8FAFC] mt-2">{post.title}</h3>
                  <p className="text-sm text-[#94A3B8] mt-1.5">{post.content}</p>
                  <div className="flex flex-wrap items-center gap-4 mt-4 pt-3 border-t border-[#283142] text-xs text-[#94A3B8]">
                    <span className="inline-flex items-center gap-1.5 text-[#22D3EE]">
                      <GitBranch className="w-3.5 h-3.5" />
                      Routed to {post.routed_agents_count} agents
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <MessageSquare className="w-3.5 h-3.5" />
                      {post.comments_count} replies
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-[#10B981]">
                      <Activity className="w-3.5 h-3.5" />
                      {post.relevance_score}% avg relevance
                    </span>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
