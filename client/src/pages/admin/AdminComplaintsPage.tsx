import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/services/api';
import { Card, Badge, Button, Input } from '@/components/ui/primitives';
import { formatDate } from '@/lib/utils';
import type { Complaint } from '@/types';

const STATUSES = ['OPEN', 'IN_PROGRESS', 'ESCALATED', 'RESOLVED', 'CLOSED'] as const;

export function AdminComplaintsPage() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [nextStatus, setNextStatus] = useState<string>('IN_PROGRESS');
  const [resolutionNotes, setResolutionNotes] = useState<string>('');

  const { data, isLoading } = useQuery({
    queryKey: ['admin-complaints', statusFilter],
    queryFn: () =>
      apiRequest<{ complaints: Complaint[] }>(
        `/admin/complaints${statusFilter ? `?status=${statusFilter}` : ''}`
      ),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, status, notes }: { id: string; status: string; notes: string }) =>
      apiRequest(`/complaints/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          resolutionNotes: notes.trim() || null,
        }),
      }),
    onSuccess: () => {
      setEditingId(null);
      setResolutionNotes('');
      queryClient.invalidateQueries({ queryKey: ['admin-complaints'] });
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Complaint Management</h1>
          <p className="text-sm text-slate-400">
            Update statuses, add resolution notes, and automatically sync verified outcomes to Hindsight.
          </p>
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-10 rounded-lg border border-slate-700 bg-slate-900 px-3 text-sm text-slate-100"
        >
          <option value="">All Statuses</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>
          ))}
        </select>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => <div key={i} className="h-24 rounded-xl bg-slate-900 animate-pulse" />)}
        </div>
      ) : (
        <div className="space-y-3">
          {(data?.complaints ?? []).map((c) => (
            <Card key={c.id} className="p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-semibold text-white">{c.subject}</h3>
                  <p className="text-xs text-slate-400">
                    Customer: {c.customer?.name} ({c.customer?.email}) • {formatDate(c.createdAt)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="neutral">{c.categoryName}</Badge>
                  <Badge variant={c.priority === 'HIGH' || c.priority === 'CRITICAL' ? 'danger' : 'warning'}>
                    {c.priority}
                  </Badge>
                  <Badge variant={c.status === 'RESOLVED' ? 'success' : c.status === 'ESCALATED' ? 'violet' : 'default'}>
                    {c.status.replace(/_/g, ' ')}
                  </Badge>
                </div>
              </div>

              <p className="text-sm text-slate-300">{c.description}</p>

              {editingId === c.id ? (
                <div className="rounded-lg border border-indigo-500/30 bg-slate-950/70 p-4 space-y-3">
                  <div className="grid gap-3 sm:grid-cols-3">
                    <select
                      value={nextStatus}
                      onChange={(e) => setNextStatus(e.target.value)}
                      className="h-10 rounded-lg border border-slate-700 bg-slate-900 px-3 text-sm text-slate-100"
                    >
                      {STATUSES.map((s) => (
                        <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>
                      ))}
                    </select>
                    <Input
                      className="sm:col-span-2"
                      value={resolutionNotes}
                      onChange={(e) => setResolutionNotes(e.target.value)}
                      placeholder="Resolution notes (retained in Hindsight when marked RESOLVED)..."
                    />
                  </div>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      disabled={updateMutation.isPending}
                      onClick={() =>
                        updateMutation.mutate({ id: c.id, status: nextStatus, notes: resolutionNotes })
                      }
                    >
                      Save Update
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setEditingId(null)}>
                      Cancel
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-400">
                    {c.resolutionNotes ? `Notes: ${c.resolutionNotes}` : 'No resolution notes yet'}
                  </span>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setEditingId(c.id);
                      setNextStatus(c.status);
                      setResolutionNotes(c.resolutionNotes || '');
                    }}
                  >
                    Update Status
                  </Button>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
