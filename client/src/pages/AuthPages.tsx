import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Brain, ShieldCheck, ArrowLeft, AlertCircle, CheckCircle2 } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { apiRequest, ApiError } from '@/services/api';
import { Button, Card, Input } from '@/components/ui/primitives';

const loginSchema = z.object({
  email: z.string().email('Enter a valid email'),
  password: z.string().min(1, 'Password is required'),
});

const registerSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters'),
  email: z.string().email('Enter a valid email'),
  password: z
    .string()
    .min(8, 'At least 8 characters')
    .regex(/[A-Z]/, 'Must include an uppercase letter')
    .regex(/[0-9]/, 'Must include a number'),
  phone: z.string().optional(),
  company: z.string().optional(),
});

function AuthShell({
  title,
  subtitle,
  isAdmin = false,
  children,
}: {
  title: string;
  subtitle: string;
  isAdmin?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-slate-950 px-4 py-12">
      <Link
        to="/"
        className="mb-6 inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-white transition-colors"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to MemoryAI
      </Link>

      <Card className="w-full max-w-md border-slate-800/90 bg-slate-900/80 p-6 sm:p-8 shadow-2xl">
        <div className="mb-6 flex flex-col items-center text-center">
          <div
            className={`mb-3 flex h-11 w-11 items-center justify-center rounded-xl ${
              isAdmin
                ? 'bg-gradient-to-br from-violet-500 to-indigo-600'
                : 'bg-gradient-to-br from-indigo-500 to-violet-600'
            }`}
          >
            {isAdmin ? <ShieldCheck className="h-6 w-6 text-white" /> : <Brain className="h-6 w-6 text-white" />}
          </div>
          <h1 className="text-xl font-bold text-white">{title}</h1>
          <p className="mt-1 text-sm text-slate-400">{subtitle}</p>
        </div>

        {children}
      </Card>
    </div>
  );
}

export function CustomerLoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof loginSchema>>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (values: z.infer<typeof loginSchema>) => {
    setError(null);
    try {
      await login(values.email, values.password, 'CUSTOMER');
      navigate('/dashboard');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Sign in failed');
    }
  };

  return (
    <AuthShell title="Customer Sign In" subtitle="Access your MemoryAI support portal">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        {error && (
          <div className="flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-300">Email</label>
          <Input type="email" placeholder="alex.rivera@example.com" {...register('email')} />
          {errors.email && <p className="mt-1 text-xs text-rose-400">{errors.email.message}</p>}
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label className="text-xs font-medium text-slate-300">Password</label>
            <Link to="/forgot-password" className="text-xs text-indigo-400 hover:text-indigo-300">
              Forgot password?
            </Link>
          </div>
          <Input type="password" placeholder="••••••••" {...register('password')} />
          {errors.password && <p className="mt-1 text-xs text-rose-400">{errors.password.message}</p>}
        </div>

        <Button type="submit" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? 'Signing in...' : 'Sign In'}
        </Button>

        <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3 text-xs text-slate-400 space-y-2">
          <p className="font-medium text-slate-300">Seeded Demo Customer (Cross-Session Memory):</p>
          <div className="flex items-center justify-between gap-2">
            <code className="text-[11px] text-indigo-300">alex.rivera@example.com</code>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                setValue('email', 'alex.rivera@example.com');
                setValue('password', 'Customer@123456');
              }}
            >
              Autofill
            </Button>
          </div>
        </div>

        <p className="text-center text-xs text-slate-400">
          New customer?{' '}
          <Link to="/register" className="text-indigo-400 hover:text-indigo-300 font-medium">
            Create an account
          </Link>
        </p>
      </form>
    </AuthShell>
  );
}

export function RegisterPage() {
  const { register: registerUser } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof registerSchema>>({
    resolver: zodResolver(registerSchema),
  });

  const onSubmit = async (values: z.infer<typeof registerSchema>) => {
    setError(null);
    try {
      await registerUser(values);
      navigate('/dashboard');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Registration failed');
    }
  };

  return (
    <AuthShell title="Create Customer Account" subtitle="Start getting support that remembers your context">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        {error && (
          <div className="flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-300">Full Name</label>
          <Input placeholder="Jordan Lee" {...register('name')} />
          {errors.name && <p className="mt-1 text-xs text-rose-400">{errors.name.message}</p>}
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-300">Email</label>
          <Input type="email" placeholder="jordan@company.com" {...register('email')} />
          {errors.email && <p className="mt-1 text-xs text-rose-400">{errors.email.message}</p>}
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-300">Password</label>
          <Input type="password" placeholder="Min 8 chars, 1 uppercase, 1 number" {...register('password')} />
          {errors.password && <p className="mt-1 text-xs text-rose-400">{errors.password.message}</p>}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">Company (Optional)</label>
            <Input placeholder="Acme Inc" {...register('company')} />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">Phone (Optional)</label>
            <Input placeholder="+1 555-0199" {...register('phone')} />
          </div>
        </div>

        <Button type="submit" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? 'Creating Account...' : 'Create Account'}
        </Button>

        <p className="text-center text-xs text-slate-400">
          Already registered?{' '}
          <Link to="/login" className="text-indigo-400 hover:text-indigo-300 font-medium">
            Sign in
          </Link>
        </p>
      </form>
    </AuthShell>
  );
}

export function AdminLoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof loginSchema>>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (values: z.infer<typeof loginSchema>) => {
    setError(null);
    try {
      await login(values.email, values.password, 'ADMIN');
      navigate('/admin/dashboard');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Admin login failed');
    }
  };

  return (
    <AuthShell title="Administrator Portal" subtitle="Protected operations & Hindsight oversight" isAdmin>
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        {error && (
          <div className="flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-300">Admin Email</label>
          <Input type="email" placeholder="admin@memoryai.dev" {...register('email')} />
          {errors.email && <p className="mt-1 text-xs text-rose-400">{errors.email.message}</p>}
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-300">Password</label>
          <Input type="password" placeholder="••••••••" {...register('password')} />
          {errors.password && <p className="mt-1 text-xs text-rose-400">{errors.password.message}</p>}
        </div>

        <Button type="submit" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? 'Verifying...' : 'Sign In as Admin'}
        </Button>

        <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3 text-xs text-slate-400 space-y-2">
          <p className="font-medium text-slate-300">Seeded Admin Account:</p>
          <div className="flex items-center justify-between gap-2">
            <code className="text-[11px] text-violet-300">admin@memoryai.dev</code>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                setValue('email', 'admin@memoryai.dev');
                setValue('password', 'Admin@123456');
              }}
            >
              Autofill
            </Button>
          </div>
        </div>
      </form>
    </AuthShell>
  );
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<{ message: string; token?: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<{ message: string; devResetToken?: string }>('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
        skipAuthRefresh: true,
      });
      setStatus({ message: data.message, token: data.devResetToken });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to send reset request');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell title="Reset Your Password" subtitle="Enter your account email to request a reset token">
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
            {error}
          </div>
        )}
        {status && (
          <div className="space-y-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-300">
            <div className="flex items-center gap-1.5 font-medium">
              <CheckCircle2 className="h-4 w-4" />
              {status.message}
            </div>
            {status.token && (
              <div className="pt-1">
                <p className="text-slate-300 mb-1">Dev reset link:</p>
                <Link
                  to={`/reset-password?token=${status.token}`}
                  className="text-indigo-300 underline break-all"
                >
                  Continue to Reset Password
                </Link>
              </div>
            )}
          </div>
        )}
        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-300">Email</label>
          <Input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
          />
        </div>
        <Button type="submit" className="w-full" disabled={loading}>
          {loading ? 'Sending...' : 'Request Password Reset'}
        </Button>
        <p className="text-center text-xs text-slate-400">
          <Link to="/login" className="text-indigo-400 hover:text-indigo-300">
            Back to Sign In
          </Link>
        </p>
      </form>
    </AuthShell>
  );
}

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [token, setToken] = useState(searchParams.get('token') || '');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await apiRequest('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token, password }),
        skipAuthRefresh: true,
      });
      setSuccess(true);
      setTimeout(() => navigate('/login'), 1500);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Password reset failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell title="Choose New Password" subtitle="Set a new password for your MemoryAI account">
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
            {error}
          </div>
        )}
        {success && (
          <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-300">
            Password updated! Redirecting to login...
          </div>
        )}
        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-300">Reset Token</label>
          <Input required value={token} onChange={(e) => setToken(e.target.value)} />
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-300">New Password</label>
          <Input
            type="password"
            required
            placeholder="Min 8 chars, 1 uppercase, 1 number"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        <Button type="submit" className="w-full" disabled={loading}>
          {loading ? 'Updating...' : 'Update Password'}
        </Button>
      </form>
    </AuthShell>
  );
}
