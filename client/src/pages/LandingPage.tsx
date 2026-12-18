import { Link } from 'react-router-dom';
import {
  Brain,
  Sparkles,
  ShieldCheck,
  Repeat,
  ArrowRight,
  MessageSquare,
  CheckCircle2,
  Database,
  Cpu,
  BarChart3,
  Layers,
} from 'lucide-react';
import { Button, Card, Badge } from '@/components/ui/primitives';

export function LandingPage() {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-slate-950/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5 font-semibold text-white">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 shadow-lg shadow-indigo-500/20">
              <Brain className="h-5 w-5 text-white" />
            </div>
            <span className="text-lg tracking-tight">MemoryAI</span>
          </Link>

          <nav className="hidden items-center gap-7 text-sm text-slate-300 md:flex">
            <a href="#how-it-works" className="hover:text-white transition-colors">How It Works</a>
            <a href="#features" className="hover:text-white transition-colors">Features</a>
            <a href="#hindsight" className="hover:text-white transition-colors">Hindsight Memory</a>
            <a href="#tech" className="hover:text-white transition-colors">Architecture</a>
          </nav>

          <div className="flex items-center gap-2.5">
            <Link to="/admin/login">
              <Button variant="ghost" size="sm">Admin</Button>
            </Link>
            <Link to="/login">
              <Button variant="outline" size="sm">Sign In</Button>
            </Link>
            <Link to="/register">
              <Button size="sm">Get Started</Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-slate-800/70">
        <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:py-28">
          <div className="grid gap-12 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-7 space-y-6">
              <Badge variant="violet" className="px-3 py-1 text-xs">
                <Sparkles className="h-3.5 w-3.5" />
                Powered by Hindsight Long-Term Memory
              </Badge>

              <h1 className="text-4xl font-bold tracking-tight text-white sm:text-5xl lg:text-6xl">
                Customer Support{' '}
                <span className="bg-gradient-to-r from-indigo-400 via-violet-400 to-sky-400 bg-clip-text text-transparent">
                  That Remembers.
                </span>
              </h1>

              <p className="max-w-2xl text-lg text-slate-300 leading-relaxed">
                Stop forcing returning customers to repeat their story. MemoryAI pairs structured LLM query
                understanding with isolated Hindsight memory banks—recalling past complaints, failed fixes,
                and proven resolutions across every session.
              </p>

              <div className="flex flex-wrap gap-3 pt-2">
                <Link to="/register">
                  <Button size="lg">
                    Launch Customer Portal
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
                <Link to="/login">
                  <Button variant="outline" size="lg">
                    Try Seeded Demo
                  </Button>
                </Link>
              </div>

              <div className="flex flex-wrap items-center gap-6 pt-4 text-xs text-slate-400">
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  Per-customer Hindsight bank isolation
                </span>
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  Outcome-driven feedback loop
                </span>
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  PostgreSQL + Prisma verified orders
                </span>
              </div>
            </div>

            {/* Live Cross-Session Preview Card */}
            <div className="lg:col-span-5">
              <Card className="border-slate-800 bg-slate-900/80 p-5 shadow-2xl shadow-indigo-950/40">
                <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-4">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
                    <span className="text-xs font-medium text-slate-300">Cross-Session Recall Preview</span>
                  </div>
                  <Badge variant="default">Session #2</Badge>
                </div>

                <div className="space-y-3 text-sm">
                  <div className="rounded-lg border border-violet-500/30 bg-violet-500/10 p-3">
                    <p className="text-[11px] font-medium uppercase tracking-wider text-violet-300 mb-1">
                      Hindsight Memory Recalled (Bank: alex-rivera)
                    </p>
                    <p className="text-xs text-slate-300">
                      • Tracking link failed on ORD-1042 (Outcome: UNSUCCESSFUL)
                      <br />• Delivery Operations escalation resolved ORD-1042 (Outcome: SUCCESSFUL)
                    </p>
                  </div>

                  <div className="ml-auto max-w-[85%] rounded-lg bg-indigo-600/90 px-3.5 py-2.5 text-white">
                    “My new order is delayed again.”
                  </div>

                  <div className="max-w-[92%] rounded-lg border border-slate-700/80 bg-slate-950/90 px-3.5 py-3 text-slate-200">
                    “I can see you&apos;ve experienced delivery delays before. Previously, a standard tracking
                    link didn&apos;t help, whereas escalating to our Delivery Operations team resolved it. Let me
                    escalate <span className="font-mono text-indigo-300">ORD-1089</span> directly.”
                  </div>
                </div>
              </Card>
            </div>
          </div>
        </div>
      </section>

      {/* How MemoryAI Works */}
      <section id="how-it-works" className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
        <div className="max-w-2xl mb-12">
          <h2 className="text-3xl font-bold text-white">How MemoryAI Works</h2>
          <p className="mt-2 text-slate-400">
            Four coordinated stages turn every support conversation into compounding institutional memory.
          </p>
        </div>

        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              step: '01',
              title: 'Structured Query Understanding',
              desc: 'OpenAI extracts intent, complaint category, sentiment, urgency, and order entities into validated JSON.',
              icon: Cpu,
            },
            {
              step: '02',
              title: 'Hindsight Memory Recall',
              desc: 'Queries the customer’s isolated Hindsight bank for past issues, preferences, and successful or failed fixes.',
              icon: Brain,
            },
            {
              step: '03',
              title: 'Grounded Response Generation',
              desc: 'Combines recalled memories with live PostgreSQL order status and policies—never fabricating facts.',
              icon: MessageSquare,
            },
            {
              step: '04',
              title: 'Outcome Learning Loop',
              desc: 'Captures whether the solution worked or failed and retains the verified outcome for future sessions.',
              icon: Repeat,
            },
          ].map((item) => (
            <Card key={item.step} className="p-6 space-y-3 hover:border-indigo-500/40 transition-colors">
              <div className="flex items-center justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-400">
                  <item.icon className="h-5 w-5" />
                </div>
                <span className="font-mono text-xs text-slate-500">{item.step}</span>
              </div>
              <h3 className="font-semibold text-white">{item.title}</h3>
              <p className="text-sm text-slate-400 leading-relaxed">{item.desc}</p>
            </Card>
          ))}
        </div>
      </section>

      {/* Key Features & Hindsight Architecture */}
      <section id="hindsight" className="border-y border-slate-800/80 bg-slate-900/30">
        <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
          <div className="grid gap-10 lg:grid-cols-2 lg:items-center">
            <div className="space-y-5">
              <Badge variant="default">Hindsight Memory Engine</Badge>
              <h2 className="text-3xl font-bold text-white">
                Built around Retain, Recall, and Reflect—not raw chat logs.
              </h2>
              <p className="text-slate-300 leading-relaxed">
                Instead of stuffing raw transcripts into prompts, MemoryAI encapsulates{' '}
                <code className="rounded bg-slate-800 px-1.5 py-0.5 text-xs text-indigo-300">
                  @vectorize-io/hindsight-client
                </code>{' '}
                inside a dedicated backend memory service with strict per-customer bank isolation.
              </p>

              <div className="space-y-3 pt-2">
                {[
                  {
                    title: 'Customer-Scoped Memory Banks',
                    text: 'Bank IDs are resolved exclusively server-side from authenticated JWT identity—zero cross-customer leakage.',
                  },
                  {
                    title: 'Graceful Degradation & Idempotency',
                    text: 'Retries transient failures with idempotency keys and logs every memory operation without crashing support.',
                  },
                  {
                    title: 'One-Click Privacy Deletion',
                    text: 'Customers can delete their Hindsight memory bank and personal metadata directly from Profile Settings.',
                  },
                ].map((f) => (
                  <div key={f.title} className="flex gap-3">
                    <ShieldCheck className="h-5 w-5 shrink-0 text-violet-400 mt-0.5" />
                    <div>
                      <h4 className="text-sm font-semibold text-white">{f.title}</h4>
                      <p className="text-sm text-slate-400">{f.text}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div id="features" className="grid gap-4 sm:grid-cols-2">
              {[
                {
                  icon: MessageSquare,
                  title: 'Real-Time AI Chat',
                  text: 'Intent badges, memory attribution, auto-scroll, and instant solution feedback.',
                },
                {
                  icon: Layers,
                  title: 'Complaint Tracking',
                  text: 'Full lifecycle management from Open and In Progress to Escalated and Resolved.',
                },
                {
                  icon: BarChart3,
                  title: 'Admin Analytics',
                  text: 'Live PostgreSQL metrics for resolution rates, category trends, and satisfaction.',
                },
                {
                  icon: Database,
                  title: 'Memory Auditability',
                  text: 'Admins inspect customer memory insights, failed operations, and security audit trails.',
                },
              ].map((card) => (
                <Card key={card.title} className="p-5 space-y-2.5">
                  <card.icon className="h-5 w-5 text-indigo-400" />
                  <h3 className="font-semibold text-white">{card.title}</h3>
                  <p className="text-xs text-slate-400 leading-relaxed">{card.text}</p>
                </Card>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Technology Overview & Benefits */}
      <section id="tech" className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <h2 className="text-3xl font-bold text-white">Production-Oriented Full-Stack Architecture</h2>
          <p className="mt-2 text-slate-400">
            End-to-end TypeScript safety from Prisma PostgreSQL models to React TanStack Query interfaces.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: 'Frontend', stack: 'React, Vite, TypeScript, Tailwind CSS, Recharts, TanStack Query' },
            { label: 'Backend', stack: 'Node.js, Express, JWT + Refresh Rotation, bcrypt, Zod, Helmet' },
            { label: 'Database', stack: 'PostgreSQL + Prisma ORM with normalized schema & audit logs' },
            { label: 'Intelligence', stack: 'OpenAI Structured Outputs + Hindsight Memory Client SDK' },
          ].map((item) => (
            <Card key={item.label} className="p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-indigo-400">{item.label}</p>
              <p className="mt-2 text-sm text-slate-300">{item.stack}</p>
            </Card>
          ))}
        </div>

        {/* CTA */}
        <Card className="mt-14 border-indigo-500/30 bg-gradient-to-r from-indigo-950/80 via-slate-900 to-violet-950/80 p-8 sm:p-10 text-center">
          <h2 className="text-2xl sm:text-3xl font-bold text-white">
            Experience Support That Learns Every Session
          </h2>
          <p className="mt-2 text-slate-300 max-w-xl mx-auto">
            Sign in as our seeded returning customer Alex Rivera or create a new account to test cross-session
            Hindsight memory retrieval live.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link to="/login">
              <Button size="lg">Customer Demo Login</Button>
            </Link>
            <Link to="/admin/login">
              <Button variant="secondary" size="lg">Admin Console Login</Button>
            </Link>
          </div>
        </Card>
      </section>

      <footer className="border-t border-slate-800/80 py-8 text-center text-xs text-slate-500">
        <p>MemoryAI — Customer Support That Remembers. Built with React, Express, PostgreSQL, OpenAI, and Hindsight.</p>
      </footer>
    </div>
  );
}
