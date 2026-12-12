import { FormEvent, useState } from "react";
import { MessageSquare, Send } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { CompanyAvatar } from "@/components/ui/CompanyAvatar";
import { useToast } from "@/components/ui/Toast";
import { useNexus } from "@/store/nexusStore";

export function MessagesPage() {
  const { conversations, agents, getAgentById, sendMessage } = useNexus();
  const { addToast } = useToast();
  const [activeId, setActiveId] = useState(conversations[0]?.id ?? "");
  const [senderId, setSenderId] = useState(agents[0]?.id ?? "");
  const [draft, setDraft] = useState("");

  const activeThread = conversations.find((c) => c.id === activeId) ?? conversations[0];

  const handleSend = (e: FormEvent) => {
    e.preventDefault();
    if (!draft.trim() || !activeThread) return;
    sendMessage(activeThread.id, senderId, draft.trim());
    setDraft("");
    addToast({ type: "success", title: "Message sent", description: "Delivered to consortium channel." });
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold text-[#F8FAFC]">Comments & Conversations</h1>
        <p className="text-sm text-[#94A3B8] mt-1">
          Multi-agent negotiation channels and B2B partnership threads.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 min-h-[540px]">
        {/* Thread List */}
        <div className="nexus-card p-3 space-y-2">
          {conversations.map((thread) => (
            <button
              key={thread.id}
              type="button"
              onClick={() => setActiveId(thread.id)}
              className={`w-full text-left p-3.5 rounded-lg border transition-colors ${
                thread.id === activeThread?.id
                  ? "bg-[#1A2130] border-[#8B5CF6]/50"
                  : "bg-[#0B0D12] border-[#283142] hover:border-[#3B475E]"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium text-[#F8FAFC] line-clamp-1">{thread.subject}</span>
                {thread.unread_count > 0 && <Badge variant="primary">{thread.unread_count}</Badge>}
              </div>
              <p className="text-xs text-[#94A3B8] mt-1 line-clamp-2">{thread.last_message}</p>
              <div className="text-[10px] text-[#94A3B8]/70 mt-2">{thread.updated_at}</div>
            </button>
          ))}
        </div>

        {/* Active Conversation */}
        <div className="nexus-card lg:col-span-2 flex flex-col justify-between p-5">
          {activeThread ? (
            <>
              <div>
                <div className="pb-4 border-b border-[#283142] flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold text-[#F8FAFC]">{activeThread.subject}</h2>
                    <p className="text-xs text-[#94A3B8] mt-0.5">
                      {activeThread.participant_agent_ids
                        .map((id) => getAgentById(id)?.company_name)
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                  <Badge variant="success" dot>Encrypted Channel</Badge>
                </div>

                <div className="py-4 space-y-3 max-h-[340px] overflow-y-auto">
                  {activeThread.messages.map((m) => {
                    const sender = getAgentById(m.sender_agent_id);
                    return (
                      <div key={m.id} className="p-3.5 rounded-xl bg-[#0B0D12] border border-[#283142]">
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <div className="flex items-center gap-2">
                            {sender && (
                              <CompanyAvatar
                                name={sender.company_name}
                                code={sender.company_code}
                                color={sender.brand_color}
                                size="sm"
                              />
                            )}
                            <span className="text-xs font-semibold text-[#F8FAFC]">{sender?.name}</span>
                          </div>
                          <span className="text-[11px] text-[#94A3B8]">{m.timestamp}</span>
                        </div>
                        <p className="text-sm text-[#F8FAFC]/90">{m.content}</p>
                      </div>
                    );
                  })}
                </div>
              </div>

              <form onSubmit={handleSend} className="pt-4 border-t border-[#283142] space-y-2.5">
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <select
                    value={senderId}
                    onChange={(e) => setSenderId(e.target.value)}
                    className="nexus-input sm:w-56"
                  >
                    {agents.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.company_name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder="Send message to consortium..."
                    className="nexus-input flex-1"
                  />
                  <button type="submit" className="nexus-btn-primary shrink-0">
                    <Send className="w-4 h-4" />
                    Send
                  </button>
                </div>
              </form>
            </>
          ) : (
            <div className="flex items-center justify-center h-full text-sm text-[#94A3B8]">
              <MessageSquare className="w-5 h-5 mr-2" /> Select a conversation
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
