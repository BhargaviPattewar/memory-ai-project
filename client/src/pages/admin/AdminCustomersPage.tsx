import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Search, Brain, UserCheck, UserX, Sparkles } from 'lucide-react';
import { apiRequest } from '@/services/api';
import { Card, Input, Button, Badge } from '@/components/ui/primitives';
import { formatDate } from '@/lib/utils';
import type { RecalledMemoryItem } from '@/types';

interface AdminCustomerRow {
  id: string;
  email: string;
  name: string;
  isActive: boolean;
  createdAt: string;
  customerProfile?: {
    hindsightBankId: string;
    company?: string | null;
    preferredContact: string;
  } | null;
  _count: {
    conversations: number;
    complaints: number;
    orders: number;
    feedbacks: number;
  };
}

interface CustomerMemoriesData {
  customer: { id: string; name: string; email: string };
  bankId: string;
  mode: string;
  memories: RecalledMemoryItem[];
  reflection: string;
}

export function AdminCustomersPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const customersQuery = useQuery({
    queryKey: ['admin-customers', search],
    queryFn: () =>
      apiRequest<{ customers: AdminCustomerRow[] }>(
        `/admin/customers${search ? `?search=${encodeURIComponent(search)}` : ''}`
      ),
  });

  const memoriesQuery = useQuery({
    queryKey: ['admin-customer-memories', selectedId],
    queryFn: () => apiRequest<CustomerMemoriesData>(`/admin/customers/${selectedId}/memories`),
    enabled: Boolean(selectedId),
  });

  const toggleStatusMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      apiRequest(`/admin/customers/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-customers'] });
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Customer Management</h1>
          <p className="text-sm text-slate-400">
            Search customers, manage account status, and inspect isolated Hindsight memory banks.
          </p>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-3 h-4 w-4 text-slate-500" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name or email..."
            className="pl-9"
          />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7 space-y-3">
          {(customersQuery.data?.customers ?? []).map((cust) => (
            <Card
              key={cust.id}
              className={`p-4 transition-colors ${
                selectedId === cust.id ? 'border-indigo-500/50 bg-indigo-950/20' : ''
              }`}
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="font-semibold text-white">{cust.name}</p>
                    <Badge variant={cust.isActive ? 'success' : 'danger'}>
                      {cust.isActive ? 'Active' : 'Deactivated'}
                    </Badge>
                  </div>
                  <p className="text-xs text-slate-400">{cust.email}</p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    {cust._count.conversations} chats • {cust._count.complaints} complaints •{' '}
                    {cust._count.orders} orders • Joined {formatDate(cust.createdAt)}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setSelectedId(cust.id)}
                  >
                    <Brain className="h-3.5 w-3.5 text-violet-400" />
                    Inspect Memories
                  </Button>
                  <Button
                    size="sm"
                    variant={cust.isActive ? 'outline' : 'default'}
                    disabled={toggleStatusMutation.isPending}
                    onClick={() =>
                      toggleStatusMutation.mutate({ id: cust.id, isActive: !cust.isActive })
                    }
                  >
                    {cust.isActive ? (
                      <>
                        <UserX className="h-3.5 w-3.5 text-rose-400" /> Deactivate
                      </>
                    ) : (
                      <>
                        <UserCheck className="h-3.5 w-3.5" /> Activate
                      </>
                    )}
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>

        {/* Memory Inspection Panel */}
        <Card className="lg:col-span-5 p-5 space-y-4 h-fit">
          {!selectedId ? (
            <div className="py-12 text-center text-sm text-slate-400">
              Select a customer to inspect their Hindsight memory bank and AI reflection summary.
            </div>
          ) : memoriesQuery.isLoading ? (
            <div className="py-12 text-center text-sm text-slate-400">Loading memory bank...</div>
          ) : memoriesQuery.data ? (
            <>
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div>
                  <h2 className="font-semibold text-white">{memoriesQuery.data.customer.name}</h2>
                  <p className="font-mono text-[11px] text-slate-400">
                    Bank: {memoriesQuery.data.bankId}
                  </p>
                </div>
                <Badge variant={memoriesQuery.data.mode === 'live' ? 'success' : 'violet'}>
                  {memoriesQuery.data.mode}
                </Badge>
              </div>

              <div className="rounded-lg border border-indigo-500/25 bg-indigo-500/10 p-3 text-xs space-y-1">
                <p className="flex items-center gap-1.5 font-semibold text-indigo-300">
                  <Sparkles className="h-3.5 w-3.5" /> Hindsight Reflection Summary
                </p>
                <p className="whitespace-pre-wrap text-slate-300 leading-relaxed">
                  {memoriesQuery.data.reflection}
                </p>
              </div>

              <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                <p className="text-xs font-medium text-slate-400">
                  Stored Memory Units ({memoriesQuery.data.memories.length})
                </p>
                {memoriesQuery.data.memories.length === 0 ? (
                  <p className="text-xs text-slate-500">No memories stored for this customer yet.</p>
                ) : (
                  memoriesQuery.data.memories.map((mem, i) => (
                    <div
                      key={mem.id || i}
                      className="rounded-lg border border-slate-800 bg-slate-950/70 p-3 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between">
                        <Badge variant="neutral">{mem.type || 'memory'}</Badge>
                        {mem.occurredAt && (
                          <span className="text-[10px] text-slate-500">{formatDate(mem.occurredAt)}</span>
                        )}
                      </div>
                      <p className="text-slate-200">{mem.text}</p>
                    </div>
                  ))
                )}
              </div>
            </>
          ) : null}
        </Card>
      </div>
    </div>
  );
}
