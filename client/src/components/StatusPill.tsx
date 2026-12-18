import { useQuery } from '@tanstack/react-query';
import { Brain, Sparkles } from 'lucide-react';
import { apiRequest } from '@/services/api';
import { Badge } from '@/components/ui/primitives';

interface MemoryStatusResponse {
  hindsight: { configured: boolean; reachable: boolean; mode: 'live' | 'fallback'; apiVersion?: string };
  openai: { configured: boolean; mode: 'live' | 'mock'; model: string };
}

export function StatusPill() {
  const { data } = useQuery({
    queryKey: ['memory-status'],
    queryFn: () => apiRequest<MemoryStatusResponse>('/memory/status'),
    staleTime: 30_000,
  });

  if (!data) return null;

  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <Badge variant={data.hindsight.mode === 'live' && data.hindsight.reachable ? 'success' : 'violet'}>
        <Brain className="h-3 w-3" />
        Hindsight: {data.hindsight.mode === 'live' && data.hindsight.reachable ? 'Live' : 'Dev Fallback'}
      </Badge>
      <Badge variant={data.openai.mode === 'live' ? 'success' : 'default'}>
        <Sparkles className="h-3 w-3" />
        AI: {data.openai.mode === 'live' ? data.openai.model : 'Dev Mock'}
      </Badge>
    </div>
  );
}
