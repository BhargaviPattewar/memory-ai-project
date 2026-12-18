import OpenAI from 'openai';
import { z } from 'zod';
import type { Order } from '@prisma/client';
import { env } from '../config/env.js';
import type { RecalledMemory } from './hindsight.service.js';

export const intentAnalysisSchema = z.object({
  intent: z.string().min(1),
  category: z.enum(['delivery', 'billing', 'product_quality', 'technical', 'account', 'general']),
  sentiment: z.enum(['frustrated', 'angry', 'anxious', 'neutral', 'positive']),
  urgency: z.enum(['low', 'medium', 'high', 'critical']),
  entities: z.object({
    orderId: z.string().nullable().default(null),
    product: z.string().nullable().default(null),
  }),
  summary: z.string().min(1),
  requiredAction: z.string().min(1),
});

export type IntentAnalysis = z.infer<typeof intentAnalysisSchema>;

export const generatedSupportPlanSchema = z.object({
  reply: z.string().min(1),
  proposedSolution: z.object({
    title: z.string().min(1),
    description: z.string().min(1),
    strategyType: z.string().min(1),
  }),
  shouldCreateComplaint: z.boolean().default(false),
  complaintSubject: z.string().nullable().default(null),
  escalateOrderNumber: z.string().nullable().default(null),
});

export type GeneratedSupportPlan = z.infer<typeof generatedSupportPlanSchema>;

const COMPANY_SUPPORT_POLICIES = `
MemoryAI Verified Support Policies:
- Never fabricate order numbers, tracking IDs, delivery dates, or refund confirmations.
- Only reference order details explicitly present in the Verified Customer Orders context.
- If a customer reports a delivery delay and no order ID was supplied, check their delayed orders in Verified Customer Orders or ask them to confirm the order number.
- Never repeat a solution strategy that Hindsight memory marks as UNSUCCESSFUL for this customer unless no alternative exists and you acknowledge why.
- Never claim an escalation or refund has been completed unless the backend action confirms it.
- Keep responses concise, empathetic, actionable, and transparent.
`.trim();

class OpenAIService {
  private client: OpenAI | null = null;

  constructor() {
    if (env.OPENAI_API_KEY) {
      this.client = new OpenAI({ apiKey: env.OPENAI_API_KEY });
    }
  }

  public isLiveConfigured(): boolean {
    return Boolean(this.client && env.OPENAI_API_KEY);
  }

  public getStatus() {
    return {
      configured: this.isLiveConfigured(),
      mode: this.isLiveConfigured() ? ('live' as const) : ('mock' as const),
      model: env.OPENAI_MODEL,
    };
  }

  private async withRetry<T>(fn: () => Promise<T>, attempts = 2): Promise<T> {
    let lastErr: unknown;
    for (let i = 0; i < attempts; i++) {
      try {
        return await fn();
      } catch (err: unknown) {
        lastErr = err;
        const status = (err as { status?: number })?.status;
        if (status && status !== 429 && status < 500) {
          throw err;
        }
        if (i < attempts - 1) {
          await new Promise((r) => setTimeout(r, 500 * (i + 1)));
        }
      }
    }
    throw lastErr;
  }

  public async analyzeCustomerQuery(message: string): Promise<{
    analysis: IntentAnalysis;
    mode: 'live' | 'mock';
  }> {
    if (this.client) {
      try {
        const completion = await this.withRetry(() =>
          this.client!.chat.completions.create({
            model: env.OPENAI_MODEL,
            temperature: 0.1,
            response_format: { type: 'json_object' },
            messages: [
              {
                role: 'system',
                content: `You are an AI query-understanding engine for MemoryAI customer support.
Analyze the customer message and return ONLY valid JSON matching this schema:
{
  "intent": "snake_case_intent (e.g. order_delay, delivery_escalation, billing_refund, product_defect, account_issue, general_inquiry)",
  "category": "one of: delivery | billing | product_quality | technical | account | general",
  "sentiment": "one of: frustrated | angry | anxious | neutral | positive",
  "urgency": "one of: low | medium | high | critical",
  "entities": {
    "orderId": "extracted order number like ORD-1089 or null",
    "product": "extracted product name or null"
  },
  "summary": "concise 1-sentence factual summary",
  "requiredAction": "snake_case recommended next action"
}`,
              },
              { role: 'user', content: message },
            ],
          })
        );

        const raw = completion.choices[0]?.message?.content ?? '{}';
        const parsed = intentAnalysisSchema.safeParse(JSON.parse(raw));
        if (parsed.success) {
          return { analysis: parsed.data, mode: 'live' };
        }
      } catch (err) {
        console.error('[OpenAIService] analyzeCustomerQuery failed:', err);
        if (!env.ALLOW_DEV_MOCKS) {
          throw err;
        }
      }
    }

    return {
      analysis: this.deterministicAnalyze(message),
      mode: 'mock',
    };
  }

  public async generateSupportResponse(params: {
    customerName: string;
    message: string;
    analysis: IntentAnalysis;
    memories: RecalledMemory[];
    orders: Order[];
    recentMessages: Array<{ sender: string; content: string }>;
  }): Promise<{
    plan: GeneratedSupportPlan;
    mode: 'live' | 'mock';
  }> {
    if (this.client) {
      try {
        const memoryContext =
          params.memories.length > 0
            ? params.memories
                .map((m, idx) => `${idx + 1}. [${m.type ?? 'memory'}] ${m.text}`)
                .join('\n')
            : 'No relevant historical memories found for this customer.';

        const orderContext =
          params.orders.length > 0
            ? params.orders
                .map(
                  (o) =>
                    `- ${o.orderNumber}: "${o.itemSummary}" | status=${o.status} | carrier=${o.carrier ?? 'N/A'} | tracking=${o.trackingNumber ?? 'N/A'} | delayed=${o.isDelayed} | escalatedToTeam=${o.escalatedToTeam}`
                )
                .join('\n')
            : 'No orders found on file for this customer.';

        const historyContext = params.recentMessages
          .slice(-6)
          .map((m) => `${m.sender}: ${m.content}`)
          .join('\n');

        const completion = await this.withRetry(() =>
          this.client!.chat.completions.create({
            model: env.OPENAI_MODEL,
            temperature: 0.3,
            response_format: { type: 'json_object' },
            messages: [
              {
                role: 'system',
                content: `You are MemoryAI, an empathetic senior AI customer support specialist.
${COMPANY_SUPPORT_POLICIES}

Return ONLY valid JSON matching this schema:
{
  "reply": "Personalized customer response referencing relevant verified history and next steps.",
  "proposedSolution": {
    "title": "Short 3-6 word solution title",
    "description": "1-sentence description of the solution offered",
    "strategyType": "snake_case strategy identifier (e.g. delivery_escalation, tracking_link, billing_review, product_replacement, order_clarification)"
  },
  "shouldCreateComplaint": true or false,
  "complaintSubject": "Short complaint subject if shouldCreateComplaint is true, otherwise null",
  "escalateOrderNumber": "Order number from Verified Orders ONLY if immediate delivery team escalation is warranted now, otherwise null"
}`,
              },
              {
                role: 'user',
                content: `Customer Name: ${params.customerName}
Current Message: ${params.message}

Structured Query Analysis:
${JSON.stringify(params.analysis, null, 2)}

Retrieved Hindsight Long-Term Memories:
${memoryContext}

Verified Customer Orders (Live Database):
${orderContext}

Recent Conversation Messages:
${historyContext || 'New conversation'}`,
              },
            ],
          })
        );

        const raw = completion.choices[0]?.message?.content ?? '{}';
        const parsed = generatedSupportPlanSchema.safeParse(JSON.parse(raw));
        if (parsed.success) {
          return { plan: parsed.data, mode: 'live' };
        }
      } catch (err) {
        console.error('[OpenAIService] generateSupportResponse failed:', err);
        if (!env.ALLOW_DEV_MOCKS) {
          throw err;
        }
      }
    }

    return {
      plan: this.deterministicGenerate(params),
      mode: 'mock',
    };
  }

  private deterministicAnalyze(message: string): IntentAnalysis {
    const lower = message.toLowerCase();
    const orderMatch = message.match(/\b(ORD-\d+)\b/i);
    const orderId = orderMatch ? orderMatch[1].toUpperCase() : null;

    let category: IntentAnalysis['category'] = 'general';
    let intent = 'general_support';
    let requiredAction = 'provide_general_assistance';

    if (
      lower.includes('escalat') ||
      (lower.includes('tracking') && (lower.includes('not help') || lower.includes("didn't")))
    ) {
      category = 'delivery';
      intent = 'delivery_escalation';
      requiredAction = 'escalate_to_delivery_team';
    } else if (
      lower.includes('delay') ||
      lower.includes('late') ||
      lower.includes('shipping') ||
      lower.includes('order') ||
      lower.includes('package') ||
      lower.includes('delivery')
    ) {
      category = 'delivery';
      intent = 'order_delay';
      requiredAction = 'check_order_and_provide_resolution';
    } else if (
      lower.includes('refund') ||
      lower.includes('charge') ||
      lower.includes('invoice') ||
      lower.includes('billing') ||
      lower.includes('payment')
    ) {
      category = 'billing';
      intent = 'billing_issue';
      requiredAction = 'review_billing_and_invoice';
    } else if (
      lower.includes('broken') ||
      lower.includes('damaged') ||
      lower.includes('defect') ||
      lower.includes('quality')
    ) {
      category = 'product_quality';
      intent = 'product_defect';
      requiredAction = 'initiate_quality_replacement';
    } else if (
      lower.includes('login') ||
      lower.includes('password') ||
      lower.includes('account') ||
      lower.includes('profile')
    ) {
      category = 'account';
      intent = 'account_access';
      requiredAction = 'assist_account_access';
    } else if (
      lower.includes('error') ||
      lower.includes('bug') ||
      lower.includes('setup') ||
      lower.includes('connect')
    ) {
      category = 'technical';
      intent = 'technical_support';
      requiredAction = 'troubleshoot_technical_issue';
    }

    let sentiment: IntentAnalysis['sentiment'] = 'neutral';
    if (lower.includes('again') || lower.includes('second time') || lower.includes('still') || lower.includes('not help') || lower.includes('frustrat')) {
      sentiment = 'frustrated';
    } else if (lower.includes('unacceptable') || lower.includes('terrible') || lower.includes('angry')) {
      sentiment = 'angry';
    } else if (lower.includes('worried') || lower.includes('urgent')) {
      sentiment = 'anxious';
    } else if (lower.includes('thank') || lower.includes('great') || lower.includes('worked')) {
      sentiment = 'positive';
    }

    let urgency: IntentAnalysis['urgency'] = 'medium';
    if (lower.includes('urgent') || lower.includes('critical') || lower.includes('escalat')) {
      urgency = 'critical';
    } else if (sentiment === 'frustrated' || sentiment === 'angry' || lower.includes('again') || lower.includes('delay')) {
      urgency = 'high';
    } else if (category === 'general' || sentiment === 'positive') {
      urgency = 'low';
    }

    return {
      intent,
      category,
      sentiment,
      urgency,
      entities: { orderId, product: null },
      summary: `Customer query classified as ${intent} (${category}, ${urgency} urgency).`,
      requiredAction,
    };
  }

  private deterministicGenerate(params: {
    customerName: string;
    message: string;
    analysis: IntentAnalysis;
    memories: RecalledMemory[];
    orders: Order[];
  }): GeneratedSupportPlan {
    const firstName = params.customerName.split(' ')[0] || 'there';
    const lower = params.message.toLowerCase();

    const memoryTexts = params.memories.map((m) => m.text.toLowerCase()).join(' ');
    const trackingPreviouslyFailed =
      memoryTexts.includes('tracking') &&
      (memoryTexts.includes('unsuccessful') || memoryTexts.includes('did not help'));
    const escalationPreviouslyWorked =
      memoryTexts.includes('escalat') && memoryTexts.includes('successful');

    const requestedOrderId = params.analysis.entities.orderId;
    const matchedOrder =
      (requestedOrderId
        ? params.orders.find((o) => o.orderNumber.toUpperCase() === requestedOrderId.toUpperCase())
        : undefined) ?? params.orders.find((o) => o.isDelayed);

    if (params.analysis.category === 'delivery') {
      // Explicit escalation request or Hindsight shows tracking failed & escalation worked before
      if (params.analysis.intent === 'delivery_escalation') {
        if (matchedOrder) {
          return {
            reply: `I hear how frustrating this delay is, ${firstName}. I am escalating order ${matchedOrder.orderNumber} (${matchedOrder.itemSummary}, ${matchedOrder.carrier ?? 'carrier'}) directly to our Delivery Operations team now so they can intervene with the carrier hub and prioritize delivery.`,
            proposedSolution: {
              title: 'Delivery team escalation',
              description: `Escalated ${matchedOrder.orderNumber} directly to Delivery Operations for carrier intervention.`,
              strategyType: 'delivery_escalation',
            },
            shouldCreateComplaint: true,
            complaintSubject: `Escalated delivery delay for ${matchedOrder.orderNumber}`,
            escalateOrderNumber: matchedOrder.orderNumber,
          };
        }

        return {
          reply: `I can escalate this to our Delivery Operations team right away, ${firstName}. Could you share the specific order number (for example, ORD-1089) so I can attach the shipment to the escalation ticket?`,
          proposedSolution: {
            title: 'Order verification for escalation',
            description: 'Requested order number to dispatch a Delivery Operations escalation.',
            strategyType: 'order_clarification',
          },
          shouldCreateComplaint: true,
          complaintSubject: 'Delivery escalation requested (awaiting order number)',
          escalateOrderNumber: null,
        };
      }

      // Returning customer with Hindsight memory of failed tracking link + successful escalation
      if (trackingPreviouslyFailed && escalationPreviouslyWorked) {
        if (matchedOrder) {
          return {
            reply: `Hi ${firstName}, I can see you've experienced delivery delays before. Previously, a standard tracking link didn't resolve the issue for you, whereas escalating directly to our Delivery Operations team did. Looking at your live orders, ${matchedOrder.orderNumber} (${matchedOrder.itemSummary}) is currently marked "${matchedOrder.status}" with ${matchedOrder.carrier ?? 'the carrier'} (tracking ${matchedOrder.trackingNumber ?? 'pending'}). Rather than sending another tracking link, I recommend escalating ${matchedOrder.orderNumber} directly to our Delivery Operations team—would you like me to submit that priority escalation now, or confirm if this is about a different order?`,
            proposedSolution: {
              title: 'Priority delivery team escalation',
              description: `Recommended direct Delivery Operations escalation for ${matchedOrder.orderNumber} based on past resolution history.`,
              strategyType: 'delivery_escalation',
            },
            shouldCreateComplaint: true,
            complaintSubject: `Recurring delivery delay on ${matchedOrder.orderNumber}`,
            escalateOrderNumber: null,
          };
        }

        return {
          reply: `Hi ${firstName}, I can see you've experienced delivery delays before—previously a standard tracking link didn't help, and escalating to our delivery team resolved it. I don't currently see an active delayed order flagged on your account. Could you share the new order number so I can check its live status and escalate it if needed?`,
          proposedSolution: {
            title: 'Order lookup for priority escalation',
            description: 'Acknowledged past escalation success and requested order number to inspect live status.',
            strategyType: 'order_clarification',
          },
          shouldCreateComplaint: true,
          complaintSubject: 'Recurring delivery delay inquiry',
          escalateOrderNumber: null,
        };
      }

      // First-time delay complaint (no failed tracking memory yet)
      if (matchedOrder) {
        return {
          reply: `I'm sorry about the delay with order ${matchedOrder.orderNumber} (${matchedOrder.itemSummary}), ${firstName}. It is currently listed as "${matchedOrder.status}" via ${matchedOrder.carrier ?? 'our carrier'}${matchedOrder.trackingNumber ? ` with tracking reference ${matchedOrder.trackingNumber}` : ''}. Please check that tracking status first—or let me know if the shipment appears stuck so I can escalate it to our Delivery Operations team.`,
          proposedSolution: {
            title: 'Standard carrier tracking check',
            description: `Shared live order status and carrier tracking ${matchedOrder.trackingNumber ?? ''} for ${matchedOrder.orderNumber}.`,
            strategyType: 'tracking_link',
          },
          shouldCreateComplaint: true,
          complaintSubject: `Delivery delay reported for ${matchedOrder.orderNumber}`,
          escalateOrderNumber: null,
        };
      }

      return {
        reply: `I'd be glad to look into your delayed order, ${firstName}. Could you share your order number (for example, ORD-1089) so I can check the live shipment status in our system?`,
        proposedSolution: {
          title: 'Order number verification',
          description: 'Requested order ID to inspect live carrier status.',
          strategyType: 'order_clarification',
        },
        shouldCreateComplaint: false,
        complaintSubject: null,
        escalateOrderNumber: null,
      };
    }

    if (params.analysis.category === 'billing') {
      const memoryNote =
        params.memories.length > 0
          ? ` Based on your account history (${params.memories[0].text}), I'll make sure we align with your billing preferences.`
          : '';
      return {
        reply: `I've reviewed your billing request, ${firstName}.${memoryNote} I've opened a billing review note for our finance support queue and can confirm details for ${matchedOrder ? matchedOrder.orderNumber : 'your recent order'}. Could you confirm the invoice or charge date you'd like us to inspect?`,
        proposedSolution: {
          title: 'Billing & invoice review',
          description: 'Initiated billing verification against customer order records.',
          strategyType: 'billing_review',
        },
        shouldCreateComplaint: true,
        complaintSubject: `Billing inquiry${matchedOrder ? ` for ${matchedOrder.orderNumber}` : ''}`,
        escalateOrderNumber: null,
      };
    }

    if (params.analysis.category === 'product_quality') {
      return {
        reply: `I'm sorry to hear about the product condition issue, ${firstName}. I've logged a Product Quality ticket so our warranty team can review a replacement or return label once you confirm the affected order number and item condition.`,
        proposedSolution: {
          title: 'Product quality warranty review',
          description: 'Created a quality inspection ticket for replacement eligibility.',
          strategyType: 'product_replacement',
        },
        shouldCreateComplaint: true,
        complaintSubject: 'Product quality / defect report',
        escalateOrderNumber: null,
      };
    }

    return {
      reply: `Thanks for reaching out, ${firstName}. ${params.memories.length > 0 ? `I found ${params.memories.length} relevant note(s) from your previous support history so you don't have to repeat yourself. ` : ''}${lower.includes('thank') ? "You're very welcome! Let me know if anything else comes up." : 'Could you share a bit more detail about what you need help with today so I can point you to the fastest resolution?'}`,
      proposedSolution: {
        title: 'Personalized support guidance',
        description: 'Provided context-aware support response using available customer history.',
        strategyType: 'general_guidance',
      },
      shouldCreateComplaint: false,
      complaintSubject: null,
      escalateOrderNumber: null,
    };
  }
}

export const openaiService = new OpenAIService();
