import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { MessageSquare, Plus, ArrowRight } from 'lucide-react';
import { apiRequest } from '@/services/api';
import { Card, Button, Badge } from '@/components/ui/primitives';
import { formatDate } from '@/lib/utils';
import type { Conversation } from '@/types';

export function ConversationsPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['conversations'],
    queryFn: () => apiRequest<{ conversations: Conversation[] }>('/conversations'),
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Conversation History</h1>
          <p className="text-sm text-slate-400">Continue any past support session or start a fresh one.</p>
        </div>
        <Link to="/chat">
          <Button>
            <Plus className="h-4 w-4" /> New Conversation
          </Button>
        </Link>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-20 rounded-xl bg-slate-900 animate-pulse" />
          ))}
        </div>
      ) : (data?.conversations.length ?? 0) === 0 ? (
        <Card className="p-8 text-center text-slate-400">
          No support conversations yet. Start a chat to get personalized help.
        </Card>
      ) : (
        <div className="space-y-3">
          {data?.conversations.map((conv) => (
            <Card key={conv.id} className="p-4 hover:border-indigo-500/40 transition-colors">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2.5">
                    <MessageSquare className="h-4 w-4 text-indigo-400 shrink-0" />
                    <h3 className="truncate font-semibold text-white">{conv.title}</h3>
                    <Badge variant={conv.status === 'RESOLVED' ? 'success' : conv.status === 'ESCALATED' ? 'violet' : 'default'}>
                      {conv.status}
                    </Badge>
                  </div>
                  {conv.messages?.[0] && (
                    <p className="truncate text-xs text-slate-400 pl-6">
                      Last message: {conv.messages[0].content}
                    </p>
                  )}
                  <p className="text-[11px] text-slate-500 pl-6">
                    Updated {formatDate(conv.lastMessageAt)} • {conv._count?.messages ?? 0} messages
                  </p>
                </div>
                <Link to={`/chat/${conv.id}`}>
                  <Button variant="secondary" size="sm">
                    Open Chat <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </Link>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
