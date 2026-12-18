import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, Plus, CheckCircle2 } from 'lucide-react';
import { apiRequest, ApiError } from '@/services/api';
import { Card, Button, Badge, Input, Textarea } from '@/components/ui/primitives';
import { formatDate } from '@/lib/utils';
import type { Complaint } from '@/types';

export function ComplaintsPage() {
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [categoryName, setCategoryName] = useState('Delivery & Shipping');
  const [priority, setPriority] = useState<'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'>('MEDIUM');
  const [orderNumber, setOrderNumber] = useState('');
  const [error, setError] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['customer-complaints'],
    queryFn: () => apiRequest<{ complaints: Complaint[] }>('/complaints'),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ complaint: Complaint }>('/complaints', {
        method: 'POST',
        body: JSON.stringify({
          subject,
          description,
          categoryName,
          priority,
          orderNumber: orderNumber.trim() || undefined,
        }),
      }),
    onSuccess: () => {
      setShowForm(false);
      setSubject('');
      setDescription('');
      setOrderNumber('');
      setError(null);
      queryClient.invalidateQueries({ queryKey: ['customer-complaints'] });
      queryClient.invalidateQueries({ queryKey: ['customer-dashboard'] });
    },
    onError: (err) => {
      setError(err instanceof ApiError ? err.message : 'Unable to submit complaint');
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    createMutation.mutate();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">My Complaints</h1>
          <p className="text-sm text-slate-400">
            Track support tickets and submit formal complaints linked to your orders.
          </p>
        </div>
        <Button onClick={() => setShowForm(!showForm)}>
          <Plus className="h-4 w-4" /> {showForm ? 'Cancel' : 'Submit Complaint'}
        </Button>
      </div>

      {showForm && (
        <Card className="p-6 border-indigo-500/30">
          <h2 className="text-base font-semibold text-white mb-4">Submit a Formal Complaint</h2>
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
                {error}
              </div>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">Subject</label>
                <Input
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Brief summary of the issue"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Order Number (Optional)
                </label>
                <Input
                  value={orderNumber}
                  onChange={(e) => setOrderNumber(e.target.value)}
                  placeholder="e.g. ORD-1089"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">Category</label>
                <select
                  value={categoryName}
                  onChange={(e) => setCategoryName(e.target.value)}
                  className="flex h-10 w-full rounded-lg border border-slate-700/80 bg-slate-950/80 px-3 text-sm text-slate-100"
                >
                  <option>Delivery & Shipping</option>
                  <option>Billing & Refunds</option>
                  <option>Product Quality</option>
                  <option>Technical Support</option>
                  <option>Account & Access</option>
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">Priority</label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as typeof priority)}
                  className="flex h-10 w-full rounded-lg border border-slate-700/80 bg-slate-950/80 px-3 text-sm text-slate-100"
                >
                  <option value="LOW">Low</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="HIGH">High</option>
                  <option value="CRITICAL">Critical</option>
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">Description</label>
              <Textarea
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe what happened and any steps you already tried..."
              />
            </div>

            <Button type="submit" disabled={createMutation.isPending}>
              {createMutation.isPending ? 'Submitting...' : 'Submit Complaint'}
            </Button>
          </form>
        </Card>
      )}

      {isLoading ? (
        <div className="space-y-3">
          {[1, 2].map((i) => (
            <div key={i} className="h-24 rounded-xl bg-slate-900 animate-pulse" />
          ))}
        </div>
      ) : (data?.complaints.length ?? 0) === 0 ? (
        <Card className="p-8 text-center text-slate-400">
          You haven&apos;t submitted any complaints yet.
        </Card>
      ) : (
        <div className="space-y-3">
          {data?.complaints.map((c) => (
            <Card key={c.id} className="p-5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 text-amber-400" />
                  <h3 className="font-semibold text-white">{c.subject}</h3>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="neutral">{c.categoryName}</Badge>
                  <Badge variant={c.priority === 'CRITICAL' || c.priority === 'HIGH' ? 'danger' : 'warning'}>
                    {c.priority}
                  </Badge>
                  <Badge
                    variant={
                      c.status === 'RESOLVED' || c.status === 'CLOSED'
                        ? 'success'
                        : c.status === 'ESCALATED'
                          ? 'violet'
                          : 'default'
                    }
                  >
                    {c.status.replace(/_/g, ' ')}
                  </Badge>
                </div>
              </div>
              <p className="text-sm text-slate-300">{c.description}</p>
              {c.resolutionNotes && (
                <div className="flex items-start gap-2 rounded-lg border border-emerald-500/25 bg-emerald-500/10 p-3 text-xs text-emerald-300">
                  <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>
                    <strong>Resolution:</strong> {c.resolutionNotes}
                  </span>
                </div>
              )}
              <div className="flex flex-wrap gap-4 text-[11px] text-slate-500">
                <span>Created: {formatDate(c.createdAt)}</span>
                {c.order && <span className="font-mono text-indigo-300">Order: {c.order.orderNumber}</span>}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
