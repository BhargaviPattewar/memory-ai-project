import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Send,
  Plus,
  Brain,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  ThumbsUp,
  ThumbsDown,
  MinusCircle,
  MessageSquare,
} from 'lucide-react';
import { apiRequest, ApiError } from '@/services/api';
import { Button, Card, Badge, Input } from '@/components/ui/primitives';
import { cn, formatDate, formatRelativeTime } from '@/lib/utils';
import type { ChatMessage, Conversation, SolutionItem } from '@/types';

function SolutionFeedbackBar({
  conversationId,
  solution,
  onSubmitted,
}: {
  conversationId: string;
  solution: SolutionItem;
  onSubmitted: () => void;
}) {
  const [comment, setComment] = useState('');
  const [showComment, setShowComment] = useState(false);

  const mutation = useMutation({
    mutationFn: (rating: 'RESOLVED' | 'PARTIALLY_RESOLVED' | 'UNRESOLVED') =>
      apiRequest<{ memorySync: { retained: boolean; mode: string } }>('/feedback', {
        method: 'POST',
        body: JSON.stringify({
          conversationId,
          solutionId: solution.id,
          rating,
          comment: comment.trim() || undefined,
        }),
      }),
    onSuccess: () => {
      setShowComment(false);
      onSubmitted();
    },
  });

  const alreadySubmitted = solution.feedbacks && solution.feedbacks.length > 0;
  const existing = alreadySubmitted ? solution.feedbacks![0] : null;

  if (existing) {
    return (
      <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs text-slate-300">
        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
        <span>
          Feedback recorded:{' '}
          <strong className="text-white">{existing.rating.replace(/_/g, ' ')}</strong>
        </span>
        {existing.memorySynced && (
          <Badge variant="violet" className="ml-auto">
            <Brain className="h-3 w-3" /> Saved to Hindsight
          </Badge>
        )}
      </div>
    );
  }

  return (
    <div className="mt-3 rounded-lg border border-indigo-500/25 bg-slate-950/75 p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-medium text-slate-200">
          Did this solution resolve your issue?
        </p>
        <button
          type="button"
          onClick={() => setShowComment(!showComment)}
          className="text-[11px] text-indigo-400 hover:text-indigo-300"
        >
          {showComment ? 'Hide note' : '+ Add optional note'}
        </button>
      </div>

      {showComment && (
        <Input
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder="Optional note (e.g. Tracking link did not help)..."
          className="h-8 text-xs"
        />
      )}

      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="secondary"
          disabled={mutation.isPending}
          onClick={() => mutation.mutate('RESOLVED')}
          className="h-7 text-xs border-emerald-500/30 hover:bg-emerald-500/20"
        >
          <ThumbsUp className="h-3 w-3 text-emerald-400" />
          Yes, resolved
        </Button>
        <Button
          size="sm"
          variant="secondary"
          disabled={mutation.isPending}
          onClick={() => mutation.mutate('PARTIALLY_RESOLVED')}
          className="h-7 text-xs border-amber-500/30 hover:bg-amber-500/20"
        >
          <MinusCircle className="h-3 w-3 text-amber-400" />
          Partially resolved
        </Button>
        <Button
          size="sm"
          variant="secondary"
          disabled={mutation.isPending}
          onClick={() => mutation.mutate('UNRESOLVED')}
          className="h-7 text-xs border-rose-500/30 hover:bg-rose-500/20"
        >
          <ThumbsDown className="h-3 w-3 text-rose-400" />
          No, still facing the issue
        </Button>
      </div>
      {mutation.isError && (
        <p className="text-xs text-rose-400">
          {mutation.error instanceof ApiError ? mutation.error.message : 'Failed to save feedback'}
        </p>
      )}
    </div>
  );
}

export function ChatPage() {
  const { id } = useParams<{ id?: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [input, setInput] = useState(searchParams.get('prompt') || '');
  const [lastFailedMessage, setLastFailedMessage] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const conversationsQuery = useQuery({
    queryKey: ['conversations'],
    queryFn: () => apiRequest<{ conversations: Conversation[] }>('/conversations'),
  });

  const activeConversationQuery = useQuery({
    queryKey: ['conversation', id],
    queryFn: () => apiRequest<{ conversation: Conversation }>(`/conversations/${id}`),
    enabled: Boolean(id),
  });

  const sendMutation = useMutation({
    mutationFn: async (content: string) => {
      if (!id) {
        return apiRequest<{ conversation: Conversation }>('/conversations', {
          method: 'POST',
          body: JSON.stringify({ initialMessage: content }),
        });
      }
      return apiRequest<{ conversation: Conversation }>(`/conversations/${id}/messages`, {
        method: 'POST',
        body: JSON.stringify({ content }),
      });
    },
    onSuccess: (data) => {
      setLastFailedMessage(null);
      setInput('');
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
      if (!id && data.conversation?.id) {
        navigate(`/chat/${data.conversation.id}`, { replace: true });
      } else {
        queryClient.invalidateQueries({ queryKey: ['conversation', id] });
      }
    },
    onError: (_err, content) => {
      setLastFailedMessage(content);
    },
  });

  const messages: ChatMessage[] = activeConversationQuery.data?.conversation?.messages ?? [];

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, sendMutation.isPending]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || sendMutation.isPending) return;
    sendMutation.mutate(trimmed);
  };

  return (
    <div className="grid h-[calc(100vh-8.5rem)] gap-4 lg:grid-cols-12">
      {/* Conversation History Sidebar */}
      <Card className="hidden lg:flex lg:col-span-4 xl:col-span-3 flex-col overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-800 p-4">
          <h2 className="text-sm font-semibold text-white">Conversations</h2>
          <Button size="sm" onClick={() => navigate('/chat')}>
            <Plus className="h-3.5 w-3.5" />
            New Chat
          </Button>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
          {(conversationsQuery.data?.conversations ?? []).map((conv) => (
            <button
              key={conv.id}
              onClick={() => navigate(`/chat/${conv.id}`)}
              className={cn(
                'w-full text-left rounded-lg border p-3 transition-colors',
                conv.id === id
                  ? 'border-indigo-500/40 bg-indigo-500/15'
                  : 'border-transparent hover:bg-slate-800/60'
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="truncate text-xs font-medium text-white">{conv.title}</p>
                <span className="shrink-0 text-[10px] text-slate-500">
                  {formatRelativeTime(conv.lastMessageAt)}
                </span>
              </div>
              <div className="mt-1 flex items-center gap-2 text-[11px] text-slate-400">
                <Badge variant="neutral" className="text-[10px] px-1.5 py-0">
                  {conv.status}
                </Badge>
                <span>{conv._count?.messages ?? 0} msgs</span>
              </div>
            </button>
          ))}
        </div>
      </Card>

      {/* Active Chat Panel */}
      <Card className="lg:col-span-8 xl:col-span-9 flex flex-col overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <div className="min-w-0">
            <h1 className="truncate text-base font-semibold text-white">
              {id
                ? activeConversationQuery.data?.conversation?.title ?? 'Support Conversation'
                : 'New AI Support Conversation'}
            </h1>
            <p className="text-xs text-slate-400">
              AI retrieves your Hindsight long-term memory and live order records automatically.
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="lg:hidden"
            onClick={() => navigate('/chat')}
          >
            <Plus className="h-3.5 w-3.5" /> New
          </Button>
        </div>

        {/* Messages Feed */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {!id && messages.length === 0 && !sendMutation.isPending && (
            <div className="mx-auto max-w-lg py-10 text-center space-y-4">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-400">
                <MessageSquare className="h-6 w-6" />
              </div>
              <h2 className="text-lg font-semibold text-white">How can MemoryAI help you today?</h2>
              <p className="text-sm text-slate-400">
                Try sending a message about an order delay, billing question, or recurring issue to see
                cross-session Hindsight memory retrieval in action.
              </p>
              <div className="flex flex-wrap justify-center gap-2 pt-2">
                {[
                  'My new order is delayed again.',
                  'The tracking link did not help. Please escalate it.',
                  'I need an invoice copy for my recent order.',
                ].map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => setInput(sample)}
                    className="rounded-full border border-slate-700/80 bg-slate-900 px-3 py-1.5 text-xs text-slate-300 hover:border-indigo-500/50 hover:text-white transition-colors"
                  >
                    {sample}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((msg) => {
            const isCustomer = msg.sender === 'CUSTOMER';
            const memories = Array.isArray(msg.retrievedMemories) ? msg.retrievedMemories : [];

            return (
              <div
                key={msg.id}
                className={cn('flex flex-col gap-1.5', isCustomer ? 'items-end' : 'items-start')}
              >
                <div className="flex items-center gap-2 text-[11px] text-slate-500">
                  <span>{isCustomer ? 'You' : 'MemoryAI Support'}</span>
                  <span>•</span>
                  <span>{formatDate(msg.createdAt)}</span>
                  {msg.aiMode && !isCustomer && (
                    <Badge variant="neutral" className="text-[10px] px-1.5 py-0">
                      {msg.aiMode === 'live' ? 'OpenAI Live' : msg.aiMode === 'seed' ? 'Historical' : 'Dev AI'}
                    </Badge>
                  )}
                </div>

                {/* Recalled Hindsight Memories attached to AI reply */}
                {!isCustomer && memories.length > 0 && (
                  <div className="max-w-2xl rounded-lg border border-violet-500/30 bg-violet-500/10 p-3 text-xs space-y-1">
                    <div className="flex items-center gap-1.5 font-medium text-violet-300">
                      <Brain className="h-3.5 w-3.5" />
                      Recalled {memories.length} Hindsight {memories.length === 1 ? 'Memory' : 'Memories'}
                    </div>
                    <ul className="space-y-1 text-slate-300 list-disc pl-4">
                      {memories.slice(0, 3).map((mem, idx) => (
                        <li key={mem.id || idx}>{mem.text}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div
                  className={cn(
                    'max-w-2xl rounded-2xl px-4 py-3 text-sm leading-relaxed',
                    isCustomer
                      ? 'bg-indigo-600 text-white rounded-br-sm'
                      : 'border border-slate-800 bg-slate-900/90 text-slate-100 rounded-bl-sm'
                  )}
                >
                  <p className="whitespace-pre-wrap">{msg.content}</p>

                  {/* Intent classification pill on customer message */}
                  {isCustomer && msg.intentData && (
                    <div className="mt-2 flex flex-wrap gap-1.5 border-t border-indigo-400/30 pt-2 text-[10px] text-indigo-100">
                      <span className="rounded bg-indigo-500/50 px-1.5 py-0.5">
                        intent: {msg.intentData.intent}
                      </span>
                      <span className="rounded bg-indigo-500/50 px-1.5 py-0.5">
                        urgency: {msg.intentData.urgency}
                      </span>
                      <span className="rounded bg-indigo-500/50 px-1.5 py-0.5">
                        sentiment: {msg.intentData.sentiment}
                      </span>
                    </div>
                  )}

                  {/* Feedback prompt on AI solutions */}
                  {!isCustomer &&
                    msg.solutions?.map((sol) => (
                      <SolutionFeedbackBar
                        key={sol.id}
                        conversationId={msg.conversationId}
                        solution={sol}
                        onSubmitted={() =>
                          queryClient.invalidateQueries({ queryKey: ['conversation', id] })
                        }
                      />
                    ))}
                </div>
              </div>
            );
          })}

          {/* Typing / Processing Indicator */}
          {sendMutation.isPending && (
            <div className="flex items-start gap-2">
              <div className="rounded-2xl rounded-bl-sm border border-slate-800 bg-slate-900/90 px-4 py-3 text-xs text-slate-300 flex items-center gap-2">
                <Sparkles className="h-3.5 w-3.5 animate-pulse text-indigo-400" />
                <span>MemoryAI is analyzing intent, recalling Hindsight memories, and drafting a response...</span>
              </div>
            </div>
          )}

          {/* Error & Retry State */}
          {sendMutation.isError && lastFailedMessage && (
            <div className="flex items-center justify-between gap-3 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>
                  {sendMutation.error instanceof ApiError
                    ? sendMutation.error.message
                    : 'Failed to send message.'}
                </span>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() => sendMutation.mutate(lastFailedMessage)}
              >
                <RefreshCw className="h-3 w-3" /> Retry
              </Button>
            </div>
          )}

          <div ref={bottomRef} />
        </div>

        {/* Message Input Bar */}
        <form
          onSubmit={handleSubmit}
          className="border-t border-slate-800 bg-slate-900/60 p-3 sm:p-4 flex items-center gap-2.5"
        >
          <Input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Describe your issue or ask a follow-up question..."
            disabled={sendMutation.isPending}
            className="flex-1"
          />
          <Button type="submit" disabled={!input.trim() || sendMutation.isPending}>
            <Send className="h-4 w-4" />
            <span className="hidden sm:inline">Send</span>
          </Button>
        </form>
      </Card>
    </div>
  );
}
