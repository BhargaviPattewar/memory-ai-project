import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Tag } from 'lucide-react';
import { apiRequest, ApiError } from '@/services/api';
import { Card, Button, Input, Badge } from '@/components/ui/primitives';

interface CategoryRow {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  isActive: boolean;
  _count: { complaints: number };
}

export function AdminSettingsPage() {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);

  const { data } = useQuery({
    queryKey: ['admin-categories'],
    queryFn: () => apiRequest<{ categories: CategoryRow[] }>('/admin/categories'),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiRequest('/admin/categories', {
        method: 'POST',
        body: JSON.stringify({ name, description: description || undefined }),
      }),
    onSuccess: () => {
      setName('');
      setDescription('');
      setError(null);
      queryClient.invalidateQueries({ queryKey: ['admin-categories'] });
    },
    onError: (err) => {
      setError(err instanceof ApiError ? err.message : 'Unable to create category');
    },
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      apiRequest(`/admin/categories/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-categories'] });
    },
  });

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Complaint Categories & Settings</h1>
        <p className="text-sm text-slate-400">
          Manage supported complaint categories used for AI triage and admin workflows.
        </p>
      </div>

      <Card className="p-5">
        <h2 className="text-sm font-semibold text-white mb-3">Add Complaint Category</h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createMutation.mutate();
          }}
          className="grid gap-3 sm:grid-cols-3"
        >
          <Input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Category name"
          />
          <Input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Short description"
          />
          <Button type="submit" disabled={createMutation.isPending}>
            <Plus className="h-4 w-4" /> Add Category
          </Button>
        </form>
        {error && <p className="mt-2 text-xs text-rose-400">{error}</p>}
      </Card>

      <Card className="p-5 space-y-3">
        <h2 className="text-sm font-semibold text-white">Configured Categories</h2>
        {(data?.categories ?? []).map((cat) => (
          <div
            key={cat.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-800 bg-slate-950/70 p-3.5"
          >
            <div className="space-y-0.5">
              <div className="flex items-center gap-2">
                <Tag className="h-3.5 w-3.5 text-indigo-400" />
                <span className="font-medium text-sm text-white">{cat.name}</span>
                <Badge variant={cat.isActive ? 'success' : 'neutral'}>
                  {cat.isActive ? 'Active' : 'Disabled'}
                </Badge>
              </div>
              {cat.description && <p className="text-xs text-slate-400">{cat.description}</p>}
            </div>

            <div className="flex items-center gap-3">
              <span className="text-xs text-slate-400">{cat._count.complaints} complaints</span>
              <Button
                size="sm"
                variant="outline"
                onClick={() => toggleMutation.mutate({ id: cat.id, isActive: !cat.isActive })}
              >
                {cat.isActive ? 'Disable' : 'Enable'}
              </Button>
            </div>
          </div>
        ))}
      </Card>
    </div>
  );
}
