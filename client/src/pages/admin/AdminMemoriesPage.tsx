import { useQuery } from '@tanstack/react-query';
import { Cpu, AlertTriangle, ShieldCheck } from 'lucide-react';
import { apiRequest } from '@/services/api';
import { Card, Badge } from '@/components/ui/primitives';
import { formatDate } from '@/lib/utils';

interface FailuresData {
  memoryOperations: Array<{
    id: string;
    bankId: string;
    operation: string;
    status: string;
    mode: string;
    queryOrSummary?: string | null;
    errorMessage?: string | null;
    latencyMs?: number | null;
    createdAt: string;
    customer?: { name: string; email: string } | null;
  }>;
  auditLogs: Array<{
    id: string;
    action: string;
    actorRole?: string | null;
    targetType?: string | null;
    targetId?: string | null;
    createdAt: string;
    actor?: { name: string; email: string } | null;
  }>;
}

export function AdminMemoriesPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['admin-failures'],
    queryFn: () => apiRequest<FailuresData>('/admin/failures'),
  });

  if (isLoading || !data) {
    return <div className="h-64 rounded-xl bg-slate-900 animate-pulse" />;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">AI Memory Insights & Operations Log</h1>
        <p className="text-sm text-slate-400">
          Review Hindsight memory operations, fallback/failure events, and administrative audit trails.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Cpu className="h-4 w-4 text-violet-400" />
            <h2 className="text-sm font-semibold text-white">Hindsight Operation & Failure Logs</h2>
          </div>

          {data.memoryOperations.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">No failed or fallback memory operations logged yet.</p>
          ) : (
            <div className="space-y-2.5 max-h-[60vh] overflow-y-auto pr-1">
              {data.memoryOperations.map((op) => (
                <div key={op.id} className="rounded-lg border border-slate-800 bg-slate-950/70 p-3 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Badge variant={op.status === 'FAILED' ? 'danger' : 'violet'}>
                        {op.operation} • {op.status}
                      </Badge>
                      <Badge variant="neutral">{op.mode}</Badge>
                    </div>
                    <span className="text-slate-500">{formatDate(op.createdAt)}</span>
                  </div>
                  <p className="font-mono text-[11px] text-indigo-300">Bank: {op.bankId}</p>
                  {op.queryOrSummary && <p className="text-slate-300">{op.queryOrSummary}</p>}
                  {op.errorMessage && (
                    <p className="flex items-center gap-1 text-rose-400">
                      <AlertTriangle className="h-3 w-3" /> {op.errorMessage}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-5 space-y-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            <h2 className="text-sm font-semibold text-white">Security & Admin Audit Trail</h2>
          </div>

          <div className="space-y-2 max-h-[60vh] overflow-y-auto pr-1">
            {data.auditLogs.map((log) => (
              <div key={log.id} className="rounded-lg border border-slate-800 bg-slate-950/70 p-3 text-xs flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold text-white">{log.action}</p>
                  <p className="text-slate-400 truncate">
                    {log.actor?.name ?? 'System'} ({log.actorRole ?? 'SYSTEM'}) • {log.targetType ?? ''}
                  </p>
                </div>
                <span className="shrink-0 text-[11px] text-slate-500">{formatDate(log.createdAt)}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
