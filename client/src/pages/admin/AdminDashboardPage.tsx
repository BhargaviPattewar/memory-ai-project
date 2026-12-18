import { useQuery } from '@tanstack/react-query';
import {
  Users,
  MessageSquare,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Sparkles,
  Activity,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  BarChart,
  Bar,
  CartesianGrid,
} from 'recharts';
import { apiRequest } from '@/services/api';
import { Card, Badge } from '@/components/ui/primitives';
import { formatRelativeTime } from '@/lib/utils';

interface AdminDashboardData {
  stats: {
    totalCustomers: number;
    totalConversations: number;
    totalComplaints: number;
    openComplaints: number;
    resolvedComplaints: number;
    successfulResolutions: number;
    failedResolutions: number;
    failedMemoryOps: number;
  };
  recentActivity: {
    recentRegistrations: Array<{ id: string; name: string; email: string; isActive: boolean; createdAt: string }>;
    recentComplaints: Array<{ id: string; subject: string; status: string; priority: string; createdAt: string; customer: { name: string } }>;
    recentConversations: Array<{ id: string; title: string; status: string; lastMessageAt: string; customer: { name: string }; _count: { messages: number } }>;
    recentlyResolved: Array<{ id: string; subject: string; updatedAt: string; customer: { name: string } }>;
  };
}

interface AnalyticsData {
  dailyConversationVolume: Array<{ date: string; conversations: number }>;
  resolutionComparison: Array<{ outcome: string; count: number }>;
}

export function AdminDashboardPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['admin-dashboard'],
    queryFn: () => apiRequest<AdminDashboardData>('/admin/dashboard'),
  });

  const analyticsQuery = useQuery({
    queryKey: ['admin-analytics'],
    queryFn: () => apiRequest<AnalyticsData>('/admin/analytics'),
  });

  if (isLoading || !data) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-8 w-56 rounded bg-slate-800" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 rounded-xl bg-slate-900" />
          ))}
        </div>
      </div>
    );
  }

  const statCards = [
    { label: 'Total Customers', value: data.stats.totalCustomers, icon: Users, color: 'text-indigo-400' },
    { label: 'Total Conversations', value: data.stats.totalConversations, icon: MessageSquare, color: 'text-sky-400' },
    { label: 'Total Complaints', value: data.stats.totalComplaints, icon: AlertTriangle, color: 'text-amber-400' },
    { label: 'Open Complaints', value: data.stats.openComplaints, icon: Activity, color: 'text-rose-400' },
    { label: 'Resolved Complaints', value: data.stats.resolvedComplaints, icon: CheckCircle2, color: 'text-emerald-400' },
    { label: 'Successful Resolutions', value: data.stats.successfulResolutions, icon: Sparkles, color: 'text-violet-400' },
    { label: 'Failed Resolutions', value: data.stats.failedResolutions, icon: XCircle, color: 'text-rose-400' },
    { label: 'Memory Failures', value: data.stats.failedMemoryOps, icon: AlertTriangle, color: 'text-amber-400' },
  ];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-white">Operations Dashboard</h1>
        <p className="text-sm text-slate-400">
          Live metrics computed directly from PostgreSQL records and Hindsight operation logs.
        </p>
      </div>

      {/* Stat Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {statCards.map((s) => (
          <Card key={s.label} className="p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-400">{s.label}</span>
              <s.icon className={`h-4 w-4 ${s.color}`} />
            </div>
            <p className="mt-2 text-2xl font-bold text-white">{s.value}</p>
          </Card>
        ))}
      </div>

      {/* Overview Charts */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="text-sm font-semibold text-white mb-4">Daily Conversation Volume (14d)</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={analyticsQuery.data?.dailyConversationVolume ?? []}>
                <defs>
                  <linearGradient id="convGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#6366f1" stopOpacity={0.5} />
                    <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="date" tick={{ fill: '#94a3b8', fontSize: 11 }} tickFormatter={(v) => String(v).slice(5)} />
                <YAxis allowDecimals={false} tick={{ fill: '#94a3b8', fontSize: 11 }} />
                <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', fontSize: 12 }} />
                <Area type="monotone" dataKey="conversations" stroke="#818cf8" fill="url(#convGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-5">
          <h2 className="text-sm font-semibold text-white mb-4">Solution Resolution Outcomes</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analyticsQuery.data?.resolutionComparison ?? []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="outcome" tick={{ fill: '#94a3b8', fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fill: '#94a3b8', fontSize: 11 }} />
                <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', fontSize: 12 }} />
                <Bar dataKey="count" fill="#8b5cf6" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Recent Activity */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5 space-y-3">
          <h2 className="text-sm font-semibold text-white">Recent Complaints</h2>
          {data.recentActivity.recentComplaints.map((c) => (
            <div key={c.id} className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 p-3 text-xs">
              <div className="min-w-0">
                <p className="truncate font-medium text-white">{c.subject}</p>
                <p className="text-slate-400">
                  {c.customer.name} • {formatRelativeTime(c.createdAt)}
                </p>
              </div>
              <Badge variant={c.status === 'RESOLVED' ? 'success' : c.status === 'ESCALATED' ? 'violet' : 'warning'}>
                {c.status}
              </Badge>
            </div>
          ))}
        </Card>

        <Card className="p-5 space-y-3">
          <h2 className="text-sm font-semibold text-white">Latest Customer Registrations</h2>
          {data.recentActivity.recentRegistrations.map((u) => (
            <div key={u.id} className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 p-3 text-xs">
              <div>
                <p className="font-medium text-white">{u.name}</p>
                <p className="text-slate-400">{u.email}</p>
              </div>
              <span className="text-slate-500">{formatRelativeTime(u.createdAt)}</span>
            </div>
          ))}
        </Card>
      </div>
    </div>
  );
}
