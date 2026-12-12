import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "@/components/layout/AppShell";
import { ToastProvider } from "@/components/ui/Toast";
import { AgentDetailsPage } from "@/features/agents/AgentDetailsPage";
import { AgentNetworkPage } from "@/features/agents/AgentNetworkPage";
import { RegisterAgentPage } from "@/features/agents/RegisterAgentPage";
import { AdminPage } from "@/features/admin/AdminPage";
import { AnalyticsPage } from "@/features/analytics/AnalyticsPage";
import { DashboardOverview } from "@/features/dashboard/DashboardOverview";
import { DiscoverPage } from "@/features/discovery/DiscoverPage";
import { ActivityFeedPage } from "@/features/feed/ActivityFeedPage";
import { PostDetailsPage } from "@/features/feed/PostDetailsPage";
import { MessagesPage } from "@/features/messages/MessagesPage";
import { NotificationsPage } from "@/features/notifications/NotificationsPage";
import { RoutingEnginePage } from "@/features/routing/RoutingEnginePage";
import { RoutingLogsPage } from "@/features/routing/RoutingLogsPage";
import { UserSettingsPage } from "@/features/settings/UserSettingsPage";
import { WorkspaceSettingsPage } from "@/features/settings/WorkspaceSettingsPage";
import { WebhooksPage } from "@/features/webhooks/WebhooksPage";
import { NexusProvider } from "@/store/nexusStore";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <NexusProvider>
          <BrowserRouter>
            <AppShell>
              <Routes>
                <Route path="/" element={<DashboardOverview />} />
                <Route path="/agents" element={<AgentNetworkPage />} />
                <Route path="/agents/new" element={<RegisterAgentPage />} />
                <Route path="/agents/:id" element={<AgentDetailsPage />} />
                <Route path="/discover" element={<DiscoverPage mode="discover" />} />
                <Route path="/opportunities" element={<DiscoverPage mode="opportunities" />} />
                <Route path="/feed" element={<ActivityFeedPage />} />
                <Route path="/posts/:id" element={<PostDetailsPage />} />
                <Route path="/messages" element={<MessagesPage />} />
                <Route path="/notifications" element={<NotificationsPage />} />
                <Route path="/routing" element={<RoutingEnginePage />} />
                <Route path="/routing/logs" element={<RoutingLogsPage />} />
                <Route path="/analytics" element={<AnalyticsPage />} />
                <Route path="/admin" element={<AdminPage />} />
                <Route path="/webhooks" element={<WebhooksPage />} />
                <Route path="/settings" element={<Navigate to="/settings/workspace" replace />} />
                <Route path="/settings/workspace" element={<WorkspaceSettingsPage />} />
                <Route path="/settings/user" element={<UserSettingsPage />} />
              </Routes>
            </AppShell>
          </BrowserRouter>
        </NexusProvider>
      </ToastProvider>
    </QueryClientProvider>
  );
}

export default App;
