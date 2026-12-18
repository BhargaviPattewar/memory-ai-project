import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { MessageSquare, Brain } from 'lucide-react';
import { apiRequest } from '@/services/api';
import { Card, Badge } from '@/components/ui/primitives';
import { formatDate } from '@/lib/utils';
import type { Conversation } from '@/types';

export function AdminConversationsPage() {
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const listQuery = useQuery({
    queryKey: ['admin-conversations'],
    queryFn: () => apiRequest<{ conversations: Conversation[] }>('/admin/conversations'),
  });

  const detailQuery = useQuery({
    queryKey: ['admin-conversation-detail', selectedId],
    queryFn: () => apiRequest<{ conversation: Conversation }>(`/conversations/${selectedId}`),
    enabled: Boolean(selectedId),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Conversation Monitoring</h1>
        <p className="text-sm text-slate-400">
          Inspect customer support sessions, AI-generated replies, and recalled Hindsight memories.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-5 space-y-2.5">
          {(listQuery.data?.conversations ?? []).map((conv) => (
            <Card
              key={conv.id}
              onClick={() => setSelectedId(conv.id)}
              className={`cursor-pointer p-4 transition-colors ${
                selectedId === conv.id ? 'border-indigo-500/50 bg-indigo-950/20' : 'hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="truncate font-semibold text-sm text-white">{conv.title}</p>
                <Badge variant={conv.status === 'RESOLVED' ? 'success' : 'default'}>{conv.status}</Badge>
              </div>
              <p className="mt-1 text-xs text-slate-400">
                {conv.customer?.name} ({conv.customer?.email})
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                {conv._count?.messages ?? 0} messages • {formatDate(conv.lastMessageAt)}
              </p>
            </Card>
          ))}
        </div>

        <Card className="lg:col-span-7 p-5">
          {!selectedId ? (
            <div className="flex flex-col items-center justify-center py-16 text-slate-400 text-sm">
              <MessageSquare className="h-8 w-8 mb-2 text-slate-600" />
              Select a conversation to inspect AI messages and memory context.
            </div>
          ) : detailQuery.isLoading ? (
            <p className="text-sm text-slate-400">Loading transcript...</p>
          ) : (
            <div className="space-y-4 max-h-[70vh] overflow-y-auto pr-1">
              {(detailQuery.data?.conversation.messages ?? []).map((m) => (
                <div
                  key={m.id}
                  className={`rounded-lg border p-3.5 text-sm ${
                    m.sender === 'CUSTOMER'
                      ? 'border-indigo-500/30 bg-indigo-950/25'
                      : 'border-slate-800 bg-slate-950/70'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs text-slate-400 mb-1.5">
                    <span className="font-semibold text-white">{m.sender}</span>
                    <span>{formatDate(m.createdAt)}</span>
                  </div>
                  <p className="text-slate-200 whitespace-pre-wrap">{m.content}</p>
                  {Array.isArray(m.retrievedMemories) && m.retrievedMemories.length > 0 && (
                    <div className="mt-2 rounded bg-violet-500/10 border border-violet-500/25 p-2 text-xs text-violet-200">
                      <span className="inline-flex items-center gap-1 font-medium">
                        <Brain className="h-3 w-3" /> Recalled {m.retrievedMemories.length} memories
                      </span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
