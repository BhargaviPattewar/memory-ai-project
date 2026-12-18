import 'dotenv/config';
import { PrismaClient, UserRole, ComplaintStatus, ComplaintPriority, ConversationStatus, MessageSender, SolutionOutcome, FeedbackRating } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding MemoryAI database...');

  const adminPasswordHash = await bcrypt.hash('Admin@123456', 12);
  const customerPasswordHash = await bcrypt.hash('Customer@123456', 12);

  // 1. Complaint Categories
  const categories = [
    { name: 'Delivery & Shipping', slug: 'delivery', description: 'Delayed packages, lost shipments, carrier escalations' },
    { name: 'Billing & Refunds', slug: 'billing', description: 'Duplicate charges, refund requests, invoice corrections' },
    { name: 'Product Quality', slug: 'product_quality', description: 'Damaged items, missing parts, warranty claims' },
    { name: 'Technical Support', slug: 'technical', description: 'Device setup, firmware, integration issues' },
    { name: 'Account & Access', slug: 'account', description: 'Login issues, profile updates, privacy requests' },
  ];

  const categoryMap = new Map<string, string>();
  for (const cat of categories) {
    const record = await prisma.complaintCategory.upsert({
      where: { slug: cat.slug },
      update: { name: cat.name, description: cat.description, isActive: true },
      create: cat,
    });
    categoryMap.set(cat.slug, record.id);
  }

  // 2. Admin User
  const admin = await prisma.user.upsert({
    where: { email: 'admin@memoryai.dev' },
    update: { name: 'Elena Vance (Admin)', role: UserRole.ADMIN, isActive: true },
    create: {
      email: 'admin@memoryai.dev',
      name: 'Elena Vance (Admin)',
      passwordHash: adminPasswordHash,
      role: UserRole.ADMIN,
      isActive: true,
    },
  });

  // 3. Seeded Demo Customer 1: Alex Rivera
  const alex = await prisma.user.upsert({
    where: { email: 'alex.rivera@example.com' },
    update: { name: 'Alex Rivera', isActive: true },
    create: {
      email: 'alex.rivera@example.com',
      name: 'Alex Rivera',
      passwordHash: customerPasswordHash,
      role: UserRole.CUSTOMER,
      isActive: true,
      customerProfile: {
        create: {
          phone: '+1 (415) 555-0142',
          company: 'Northstar Logistics',
          preferredContact: 'email',
          timezone: 'America/Los_Angeles',
          hindsightBankId: 'memoryai-customer-alex-rivera',
        },
      },
    },
    include: { customerProfile: true },
  });

  // 4. Seeded Demo Customer 2: Maya Patel (for isolation & analytics)
  const maya = await prisma.user.upsert({
    where: { email: 'maya.patel@example.com' },
    update: { name: 'Maya Patel', isActive: true },
    create: {
      email: 'maya.patel@example.com',
      name: 'Maya Patel',
      passwordHash: customerPasswordHash,
      role: UserRole.CUSTOMER,
      isActive: true,
      customerProfile: {
        create: {
          phone: '+1 (212) 555-0188',
          company: 'Studio Meridian',
          preferredContact: 'chat',
          timezone: 'America/New_York',
          hindsightBankId: 'memoryai-customer-maya-patel',
        },
      },
    },
    include: { customerProfile: true },
  });

  // 5. Orders
  const order1042 = await prisma.order.upsert({
    where: { orderNumber: 'ORD-1042' },
    update: {},
    create: {
      orderNumber: 'ORD-1042',
      customerId: alex.id,
      itemSummary: 'Studio Pro Wireless Headphones',
      status: 'DELIVERED',
      carrier: 'UPS',
      trackingNumber: '1Z999AA10123456784',
      estimatedDate: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000),
      isDelayed: false,
      escalatedToTeam: true,
      amountCents: 29900,
    },
  });

  await prisma.order.upsert({
    where: { orderNumber: 'ORD-1089' },
    update: { status: 'DELAYED_IN_TRANSIT', isDelayed: true, escalatedToTeam: false },
    create: {
      orderNumber: 'ORD-1089',
      customerId: alex.id,
      itemSummary: 'UltraWide 34" USB-C Monitor',
      status: 'DELAYED_IN_TRANSIT',
      carrier: 'FedEx',
      trackingNumber: 'FX-884920110',
      estimatedDate: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
      isDelayed: true,
      escalatedToTeam: false,
      amountCents: 64900,
    },
  });

  const order2015 = await prisma.order.upsert({
    where: { orderNumber: 'ORD-2015' },
    update: {},
    create: {
      orderNumber: 'ORD-2015',
      customerId: maya.id,
      itemSummary: 'Ergonomic Mechanical Keyboard',
      status: 'PROCESSING',
      carrier: 'DHL',
      trackingNumber: 'DHL-4490123',
      estimatedDate: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000),
      isDelayed: false,
      escalatedToTeam: false,
      amountCents: 18900,
    },
  });

  // 6. Seed historical conversation & complaint for analytics if none exist yet
  const existingConvCount = await prisma.conversation.count();
  if (existingConvCount === 0) {
    const conv1 = await prisma.conversation.create({
      data: {
        customerId: alex.id,
        title: 'Delayed Order ORD-1042 Resolution',
        status: ConversationStatus.RESOLVED,
        lastMessageAt: new Date(Date.now() - 12 * 24 * 60 * 60 * 1000),
        createdAt: new Date(Date.now() - 12 * 24 * 60 * 60 * 1000),
      },
    });

    const msg1 = await prisma.message.create({
      data: {
        conversationId: conv1.id,
        sender: MessageSender.CUSTOMER,
        content: 'My order ORD-1042 is delayed and has not moved for 4 days.',
        intentData: {
          intent: 'order_delay',
          category: 'delivery',
          sentiment: 'frustrated',
          urgency: 'high',
          entities: { orderId: 'ORD-1042' },
          summary: 'Customer reports delayed order ORD-1042.',
          requiredAction: 'check_order_and_provide_resolution',
        },
        createdAt: new Date(Date.now() - 12 * 24 * 60 * 60 * 1000),
      },
    });

    const msg2 = await prisma.message.create({
      data: {
        conversationId: conv1.id,
        sender: MessageSender.AI,
        content:
          'I checked order ORD-1042 (Studio Pro Wireless Headphones). Here is your UPS tracking reference 1Z999AA10123456784 so you can inspect the latest carrier scan.',
        aiMode: 'seed',
        createdAt: new Date(Date.now() - 12 * 24 * 60 * 60 * 1000 + 5000),
      },
    });

    const solA = await prisma.solution.create({
      data: {
        conversationId: conv1.id,
        messageId: msg2.id,
        title: 'Standard carrier tracking link',
        description: 'Provided UPS tracking link 1Z999AA10123456784 to monitor shipment status.',
        strategyType: 'tracking_link',
        outcome: SolutionOutcome.UNSUCCESSFUL,
      },
    });

    await prisma.feedback.create({
      data: {
        customerId: alex.id,
        conversationId: conv1.id,
        solutionId: solA.id,
        rating: FeedbackRating.UNRESOLVED,
        comment: 'The tracking link did not help — package is still stuck at the sorting hub.',
        memorySynced: true,
      },
    });

    await prisma.message.create({
      data: {
        conversationId: conv1.id,
        sender: MessageSender.CUSTOMER,
        content: 'The tracking link did not help. Please escalate it to the delivery team.',
        intentData: {
          intent: 'delivery_escalation',
          category: 'delivery',
          sentiment: 'frustrated',
          urgency: 'high',
          entities: { orderId: 'ORD-1042' },
          summary: 'Tracking link failed; customer requested delivery team escalation.',
          requiredAction: 'escalate_to_delivery_team',
        },
        createdAt: new Date(Date.now() - 12 * 24 * 60 * 60 * 1000 + 60000),
      },
    });

    const msg4 = await prisma.message.create({
      data: {
        conversationId: conv1.id,
        sender: MessageSender.AI,
        content:
          'I have escalated order ORD-1042 to our Delivery Operations team with priority dispatch investigation. They will coordinate directly with UPS and update your shipment.',
        aiMode: 'seed',
        createdAt: new Date(Date.now() - 12 * 24 * 60 * 60 * 1000 + 65000),
      },
    });

    const complaint1 = await prisma.complaint.create({
      data: {
        customerId: alex.id,
        conversationId: conv1.id,
        categoryId: categoryMap.get('delivery'),
        categoryName: 'Delivery & Shipping',
        orderId: order1042.id,
        subject: 'Order ORD-1042 stuck in UPS transit',
        description: 'Standard tracking link showed no movement for 4 days; escalated to delivery team.',
        priority: ComplaintPriority.HIGH,
        status: ComplaintStatus.RESOLVED,
        assignedAdminId: admin.id,
        resolutionNotes: 'Delivery team intervened with carrier hub; package delivered.',
      },
    });

    const solB = await prisma.solution.create({
      data: {
        conversationId: conv1.id,
        messageId: msg4.id,
        complaintId: complaint1.id,
        title: 'Delivery team escalation',
        description: 'Escalated delayed shipment ORD-1042 directly to Delivery Operations team.',
        strategyType: 'delivery_escalation',
        outcome: SolutionOutcome.SUCCESSFUL,
      },
    });

    await prisma.feedback.create({
      data: {
        customerId: alex.id,
        conversationId: conv1.id,
        solutionId: solB.id,
        rating: FeedbackRating.RESOLVED,
        comment: 'Delivery team escalation worked and my headphones arrived!',
        memorySynced: true,
      },
    });

    // Maya's conversation & complaint
    const conv2 = await prisma.conversation.create({
      data: {
        customerId: maya.id,
        title: 'Invoice billing query on ORD-2015',
        status: ConversationStatus.ACTIVE,
        lastMessageAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
      },
    });

    await prisma.message.create({
      data: {
        conversationId: conv2.id,
        sender: MessageSender.CUSTOMER,
        content: 'Can I get a PDF tax invoice for order ORD-2015? I prefer itemized billing summaries.',
        intentData: {
          intent: 'billing_invoice',
          category: 'billing',
          sentiment: 'neutral',
          urgency: 'low',
          entities: { orderId: 'ORD-2015' },
          summary: 'Customer requests itemized PDF tax invoice for ORD-2015.',
          requiredAction: 'provide_billing_invoice_guidance',
        },
      },
    });

    await prisma.complaint.create({
      data: {
        customerId: maya.id,
        conversationId: conv2.id,
        categoryId: categoryMap.get('billing'),
        categoryName: 'Billing & Refunds',
        orderId: order2015.id,
        subject: 'Itemized PDF tax invoice needed for ORD-2015',
        description: 'Customer requested an itemized billing statement for corporate reimbursement.',
        priority: ComplaintPriority.LOW,
        status: ComplaintStatus.IN_PROGRESS,
        assignedAdminId: admin.id,
      },
    });
  }

  console.log('Database seeded successfully:');
  console.log('  Admin:    admin@memoryai.dev / Admin@123456');
  console.log('  Customer: alex.rivera@example.com / Customer@123456');
  console.log('  Customer: maya.patel@example.com / Customer@123456');
}

main()
  .catch((e) => {
    console.error('Seed error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
