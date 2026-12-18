import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  MessageSquare,
  AlertCircle,
  Package,
  CheckCircle2,
  ArrowRight,
  Plus,
  Clock,
} from 'lucide-react';
import { apiRequest } from '@/services/api';
import { useAuth } from '@/context/AuthContext';
import { Card, Button, Badge } from '@/components/ui/primitives';
import { formatRelativeTime } from '@/lib/utils';
import type { Complaint, Conversation, OrderItem } from '@/types';

interface DashboardData {
  stats: {
    conversationsCount: number;
    complaintsCount: number;
    openComplaintsCount: number;
    resolvedComplaintsCount: number;
    ordersCount: number;
  };
  orders: OrderItem[];
  recentConversations: Conversation[];
  recentComplaints: Complaint[];
}

export function CustomerDashboardPage() {
  const { user } = useAuth();
  const { data, isLoading } = useQuery({
    queryKey: ['customer-dashboard'],
    queryFn: () => apiRequest<DashboardData>('/customers/dashboard'),
  });

  if (isLoading || !data) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-8 w-64 rounded bg-slate-800" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-xl bg-slate-900" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Welcome back, {user?.name.split(' ')[0]}</h1>
          <p className="mt-1 text-sm text-slate-400">
            MemoryAI remembers your previous resolutions and order context across sessions.
          </p>
        </div>
        <Link to="/chat">
          <Button>
            <Plus className="h-4 w-4" />
            New Support Chat
          </Button>
        </Link>
      </div>

      {/* Stat Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Conversations', value: data.stats.conversationsCount, icon: MessageSquare, color: 'text-indigo-400' },
          { label: 'Active Orders', value: data.stats.ordersCount, icon: Package, color: 'text-sky-400' },
          { label: 'Open Complaints', value: data.stats.openComplaintsCount, icon: AlertCircle, color: 'text-amber-400' },
          { label: 'Resolved Issues', value: data.stats.resolvedComplaintsCount, icon: CheckCircle2, color: 'text-emerald-400' },
        ].map((stat) => (
          <Card key={stat.label} className="p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-400">{stat.label}</span>
              <stat.icon className={`h-4 w-4 ${stat.color}`} />
            </div>
            <p className="mt-2 text-2xl font-bold text-white">{stat.value}</p>
          </Card>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Live Orders */}
        <Card className="lg:col-span-6 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-white">Your Orders</h2>
            <Badge variant="neutral">{data.orders.length} total</Badge>
          </div>
          <div className="space-y-3">
            {data.orders.length === 0 ? (
              <p className="text-sm text-slate-400">No orders on file.</p>
            ) : (
              data.orders.map((order) => (
                <div
                  key={order.id}
                  className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 p-3.5"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-indigo-300">
                        {order.orderNumber}
                      </span>
                      <Badge
                        variant={
                          order.escalatedToTeam
                            ? 'violet'
                            : order.isDelayed
                              ? 'warning'
                              : order.status === 'DELIVERED'
                                ? 'success'
                                : 'neutral'
                        }
                      >
                        {order.status.replace(/_/g, ' ')}
                      </Badge>
                    </div>
                    <p className="mt-1 truncate text-sm text-slate-200">{order.itemSummary}</p>
                    <p className="text-xs text-slate-500">
                      {order.carrier ?? 'Carrier'} • {order.trackingNumber ?? 'No tracking'}
                    </p>
                  </div>
                  {order.isDelayed && (
                    <Link to={`/chat?prompt=${encodeURIComponent(`My order ${order.orderNumber} is delayed.`)}`}>
                      <Button variant="secondary" size="sm">Get Help</Button>
                    </Link>
                  )}
                </div>
              ))
            )}
          </div>
        </Card>

        {/* Recent Conversations */}
        <Card className="lg:col-span-6 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-white">Recent Conversations</h2>
            <Link to="/conversations" className="text-xs text-indigo-400 hover:text-indigo-300 inline-flex items-center gap-1">
              View all <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
          <div className="space-y-3">
            {data.recentConversations.length === 0 ? (
              <p className="text-sm text-slate-400">No conversations yet. Start an AI support chat!</p>
            ) : (
              data.recentConversations.map((conv) => (
                <Link
                  key={conv.id}
                  to={`/chat/${conv.id}`}
                  className="block rounded-lg border border-slate-800 bg-slate-950/60 p-3.5 hover:border-indigo-500/40 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-sm font-medium text-white">{conv.title}</p>
                    <Badge variant={conv.status === 'RESOLVED' ? 'success' : conv.status === 'ESCALATED' ? 'violet' : 'default'}>
                      {conv.status}
                    </Badge>
                  </div>
                  <div className="mt-1.5 flex items-center gap-3 text-xs text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3" /> {formatRelativeTime(conv.lastMessageAt)}
                    </span>
                    <span>{conv._count?.messages ?? 0} messages</span>
                  </div>
                </Link>
              ))
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
