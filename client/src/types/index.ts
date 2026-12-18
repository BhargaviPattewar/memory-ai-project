export type UserRole = 'CUSTOMER' | 'ADMIN';

export interface User {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  isActive: boolean;
  createdAt: string;
  customerProfile?: {
    id: string;
    phone?: string | null;
    company?: string | null;
    preferredContact: string;
    timezone: string;
    hindsightBankId: string;
    dataDeletionRequestedAt?: string | null;
  } | null;
}

export interface AuthResponse {
  user: User;
  accessToken: string;
}

export interface IntentAnalysis {
  intent: string;
  category: string;
  sentiment: string;
  urgency: 'low' | 'medium' | 'high' | 'critical';
  entities: {
    orderId?: string | null;
    product?: string | null;
    [key: string]: unknown;
  };
  summary: string;
  requiredAction: string;
}

export interface RecalledMemoryItem {
  id?: string;
  text: string;
  type?: string;
  context?: string;
  occurredAt?: string;
  score?: number;
}

export interface SolutionItem {
  id: string;
  conversationId: string;
  messageId?: string | null;
  complaintId?: string | null;
  title: string;
  description: string;
  strategyType: string;
  outcome: 'PENDING' | 'SUCCESSFUL' | 'PARTIAL' | 'UNSUCCESSFUL';
  createdAt: string;
  feedbacks?: FeedbackItem[];
}

export interface FeedbackItem {
  id: string;
  customerId: string;
  conversationId: string;
  solutionId: string;
  rating: 'RESOLVED' | 'PARTIALLY_RESOLVED' | 'UNRESOLVED';
  comment?: string | null;
  memorySynced: boolean;
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  sender: 'CUSTOMER' | 'AI' | 'SYSTEM';
  content: string;
  intentData?: IntentAnalysis | null;
  retrievedMemories?: RecalledMemoryItem[] | null;
  aiMode?: string | null;
  createdAt: string;
  solutions?: SolutionItem[];
}

export interface Conversation {
  id: string;
  customerId: string;
  title: string;
  status: 'ACTIVE' | 'RESOLVED' | 'ESCALATED' | 'CLOSED';
  lastMessageAt: string;
  createdAt: string;
  updatedAt: string;
  messages?: ChatMessage[];
  customer?: {
    id: string;
    name: string;
    email: string;
  };
  _count?: {
    messages: number;
    complaints: number;
  };
}

export interface Complaint {
  id: string;
  customerId: string;
  conversationId?: string | null;
  categoryId?: string | null;
  categoryName: string;
  orderId?: string | null;
  subject: string;
  description: string;
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  status: 'OPEN' | 'IN_PROGRESS' | 'ESCALATED' | 'RESOLVED' | 'CLOSED';
  assignedAdminId?: string | null;
  resolutionNotes?: string | null;
  createdAt: string;
  updatedAt: string;
  customer?: {
    id: string;
    name: string;
    email: string;
  };
  assignedAdmin?: {
    id: string;
    name: string;
    email: string;
  } | null;
  order?: OrderItem | null;
}

export interface OrderItem {
  id: string;
  orderNumber: string;
  itemSummary: string;
  status: string;
  carrier?: string | null;
  trackingNumber?: string | null;
  estimatedDate?: string | null;
  isDelayed: boolean;
  escalatedToTeam: boolean;
  amountCents: number;
  createdAt: string;
}

export interface SystemStatus {
  status: string;
  database: { connected: boolean };
  openai: { configured: boolean; mode: 'live' | 'mock'; model: string };
  hindsight: { configured: boolean; reachable: boolean; mode: 'live' | 'fallback'; baseUrl?: string };
}
