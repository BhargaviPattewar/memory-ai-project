import { useEffect, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { ShieldAlert, Save, Trash2, CheckCircle2, Brain } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { apiRequest, ApiError } from '@/services/api';
import { Card, Button, Input, Badge } from '@/components/ui/primitives';

export function ProfilePage() {
  const { user, refreshUser } = useAuth();
  const [name, setName] = useState(user?.name ?? '');
  const [phone, setPhone] = useState(user?.customerProfile?.phone ?? '');
  const [company, setCompany] = useState(user?.customerProfile?.company ?? '');
  const [preferredContact, setPreferredContact] = useState(
    user?.customerProfile?.preferredContact ?? 'email'
  );
  const [timezone, setTimezone] = useState(user?.customerProfile?.timezone ?? 'UTC');
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      setName(user.name);
      setPhone(user.customerProfile?.phone ?? '');
      setCompany(user.customerProfile?.company ?? '');
      setPreferredContact(user.customerProfile?.preferredContact ?? 'email');
      setTimezone(user.customerProfile?.timezone ?? 'UTC');
    }
  }, [user]);

  const updateMutation = useMutation({
    mutationFn: () =>
      apiRequest('/customers/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          name,
          phone: phone || null,
          company: company || null,
          preferredContact,
          timezone,
        }),
      }),
    onSuccess: async () => {
      await refreshUser();
      setErrorMsg(null);
      setFeedbackMsg('Profile and support preferences updated.');
    },
    onError: (err) => {
      setFeedbackMsg(null);
      setErrorMsg(err instanceof ApiError ? err.message : 'Failed to update profile');
    },
  });

  const deleteDataMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ message: string }>('/customers/data', {
        method: 'DELETE',
      }),
    onSuccess: async (res) => {
      await refreshUser();
      setErrorMsg(null);
      setFeedbackMsg(res.message);
    },
    onError: (err) => {
      setFeedbackMsg(null);
      setErrorMsg(err instanceof ApiError ? err.message : 'Failed to delete personal memory data');
    },
  });

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Profile & Memory Privacy</h1>
        <p className="text-sm text-slate-400">
          Manage your contact preferences and control your Hindsight AI memory bank.
        </p>
      </div>

      {feedbackMsg && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{feedbackMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-300">
          {errorMsg}
        </div>
      )}

      <Card className="p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-white">Personal Information</h2>
          <Badge variant="violet">
            <Brain className="h-3 w-3" />
            Bank: {user?.customerProfile?.hindsightBankId ?? 'Provisioned'}
          </Badge>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            updateMutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">Full Name</label>
              <Input value={name} onChange={(e) => setName(e.target.value)} required />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">Email</label>
              <Input value={user?.email ?? ''} disabled />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">Phone</label>
              <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+1 555-0100" />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">Company</label>
              <Input value={company} onChange={(e) => setCompany(e.target.value)} placeholder="Company name" />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">Preferred Contact</label>
              <select
                value={preferredContact}
                onChange={(e) => setPreferredContact(e.target.value)}
                className="flex h-10 w-full rounded-lg border border-slate-700/80 bg-slate-950/80 px-3 text-sm text-slate-100"
              >
                <option value="email">Email</option>
                <option value="chat">In-App AI Chat</option>
                <option value="phone">Phone</option>
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">Timezone</label>
              <Input value={timezone} onChange={(e) => setTimezone(e.target.value)} />
            </div>
          </div>

          <Button type="submit" disabled={updateMutation.isPending}>
            <Save className="h-4 w-4" />
            {updateMutation.isPending ? 'Saving...' : 'Save Preferences'}
          </Button>
        </form>
      </Card>

      <Card className="border-rose-500/30 bg-rose-950/15 p-6 space-y-3">
        <div className="flex items-center gap-2 text-rose-300">
          <ShieldAlert className="h-5 w-5" />
          <h2 className="text-base font-semibold">Personal Data & Hindsight Memory Deletion</h2>
        </div>
        <p className="text-sm text-slate-300">
          Request deletion of your isolated Hindsight long-term memory bank and personal contact details
          (phone, company, and memory snapshots). Your account login remains active unless deactivated.
        </p>
        <Button
          variant="destructive"
          disabled={deleteDataMutation.isPending}
          onClick={() => {
            if (window.confirm('Delete all stored AI memories and personal profile details?')) {
              deleteDataMutation.mutate();
            }
          }}
        >
          <Trash2 className="h-4 w-4" />
          {deleteDataMutation.isPending ? 'Deleting Memories...' : 'Delete My Stored Personal Data'}
        </Button>
      </Card>
    </div>
  );
}
