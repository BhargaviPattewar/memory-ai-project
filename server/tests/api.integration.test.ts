import request from 'supertest';
import bcrypt from 'bcryptjs';
import { beforeAll, afterAll, describe, it, expect } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';
import { UserRole } from '@prisma/client';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL =
  'postgresql://postgres:postgres@127.0.0.1:5433/postgres?schema=public&sslmode=disable&connection_limit=1';
process.env.ALLOW_DEV_MOCKS = 'true';

const app = createApp();

describe('MemoryAI Full-Stack API & Cross-Session Memory Integration', () => {
  let customerAToken = '';
  let customerAId = '';
  let customerBToken = '';
  let adminToken = '';
  let session1ConvId = '';
  let complaintId = '';

  beforeAll(async () => {
    await prisma.complaintCategory.upsert({
      where: { slug: 'delivery' },
      update: {},
      create: {
        name: 'Delivery & Shipping',
        slug: 'delivery',
        description: 'Shipping delays and carrier issues',
      },
    });

    const adminHash = await bcrypt.hash('Admin@123456', 10);
    await prisma.user.upsert({
      where: { email: 'admin.test@memoryai.dev' },
      update: {},
      create: {
        email: 'admin.test@memoryai.dev',
        name: 'Test Admin',
        passwordHash: adminHash,
        role: UserRole.ADMIN,
      },
    });
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('registers Customer A, prevents duplicate email, and logs in Admin', async () => {
    const regA = await request(app).post('/api/auth/register').send({
      name: 'Taylor Brooks',
      email: 'taylor@example.com',
      password: 'Password123',
      company: 'Acme Co',
    });

    expect(regA.status).toBe(201);
    expect(regA.body.data.accessToken).toBeTruthy();
    customerAToken = regA.body.data.accessToken;
    customerAId = regA.body.data.user.id;

    // Duplicate email rejected
    const dup = await request(app).post('/api/auth/register').send({
      name: 'Taylor Duplicate',
      email: 'taylor@example.com',
      password: 'Password123',
    });
    expect(dup.status).toBe(409);

    // Register Customer B for isolation checks
    const regB = await request(app).post('/api/auth/register').send({
      name: 'Sam Chen',
      email: 'sam@example.com',
      password: 'Password123',
    });
    expect(regB.status).toBe(201);
    customerBToken = regB.body.data.accessToken;

    // Admin login
    const adminLogin = await request(app).post('/api/auth/login').send({
      email: 'admin.test@memoryai.dev',
      password: 'Admin@123456',
      expectedRole: 'ADMIN',
    });
    expect(adminLogin.status).toBe(200);
    adminToken = adminLogin.body.data.accessToken;
  });

  it('enforces role-based authorization (customer blocked from admin endpoints)', async () => {
    const res = await request(app)
      .get('/api/admin/dashboard')
      .set('Authorization', `Bearer ${customerAToken}`);
    expect(res.status).toBe(403);

    const adminRes = await request(app)
      .get('/api/admin/dashboard')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminRes.status).toBe(200);
    expect(adminRes.body.data.stats.totalCustomers).toBeGreaterThanOrEqual(2);
  });

  it('runs complete cross-session Hindsight memory demo (Session 1 -> Feedback -> Session 2)', async () => {
    // Give Customer A two real orders in PostgreSQL
    await prisma.order.createMany({
      data: [
        {
          orderNumber: 'ORD-5001',
          customerId: customerAId,
          itemSummary: '4K Webcam Pro',
          status: 'DELAYED_IN_TRANSIT',
          carrier: 'UPS',
          trackingNumber: '1Z-5001',
          isDelayed: true,
        },
        {
          orderNumber: 'ORD-5002',
          customerId: customerAId,
          itemSummary: 'Mechanical Desk Pad',
          status: 'DELAYED_IN_TRANSIT',
          carrier: 'FedEx',
          trackingNumber: 'FX-5002',
          isDelayed: true,
        },
      ],
    });

    // SESSION 1: Customer reports delay -> AI offers tracking link
    const s1 = await request(app)
      .post('/api/conversations')
      .set('Authorization', `Bearer ${customerAToken}`)
      .send({ initialMessage: 'My order ORD-5001 is delayed.' });

    expect(s1.status).toBe(201);
    session1ConvId = s1.body.data.conversation.id;
    const trackingSolutionId = s1.body.data.solution.id;
    complaintId = s1.body.data.complaint.id;
    expect(s1.body.data.analysis.intent).toBe('order_delay');
    expect(s1.body.data.aiMessage.content).toContain('ORD-5001');

    // Customer marks tracking link UNRESOLVED
    const fb1 = await request(app)
      .post('/api/feedback')
      .set('Authorization', `Bearer ${customerAToken}`)
      .send({
        conversationId: session1ConvId,
        solutionId: trackingSolutionId,
        rating: 'UNRESOLVED',
        comment: 'The tracking link did not help.',
      });
    expect(fb1.status).toBe(201);
    expect(fb1.body.data.outcome).toBe('UNSUCCESSFUL');
    expect(fb1.body.data.memorySync.retained).toBe(true);

    // Customer requests escalation in Session 1
    const s1Escalate = await request(app)
      .post(`/api/conversations/${session1ConvId}/messages`)
      .set('Authorization', `Bearer ${customerAToken}`)
      .send({ content: 'The tracking link did not help. Please escalate ORD-5001 to the delivery team.' });

    expect(s1Escalate.status).toBe(201);
    const escalationSolutionId = s1Escalate.body.data.solution.id;
    expect(s1Escalate.body.data.solution.strategyType).toBe('delivery_escalation');

    // Customer confirms escalation RESOLVED the issue
    const fb2 = await request(app)
      .post('/api/feedback')
      .set('Authorization', `Bearer ${customerAToken}`)
      .send({
        conversationId: session1ConvId,
        solutionId: escalationSolutionId,
        rating: 'RESOLVED',
        comment: 'Delivery team escalation resolved it quickly.',
      });
    expect(fb2.status).toBe(201);
    expect(fb2.body.data.outcome).toBe('SUCCESSFUL');

    // Mark ORD-5001 delivered so ORD-5002 is the active delayed order
    await prisma.order.update({
      where: { orderNumber: 'ORD-5001' },
      data: { isDelayed: false, status: 'DELIVERED' },
    });

    // SESSION 2 (Brand new conversation): Customer reports new order delay
    const s2 = await request(app)
      .post('/api/conversations')
      .set('Authorization', `Bearer ${customerAToken}`)
      .send({ initialMessage: 'My new order is delayed again.' });

    expect(s2.status).toBe(201);
    expect(s2.body.data.recall.memories.length).toBeGreaterThan(0);
    expect(s2.body.data.aiMessage.content.toLowerCase()).toContain('tracking link');
    expect(s2.body.data.aiMessage.content.toLowerCase()).toContain('escalat');
    expect(s2.body.data.aiMessage.content).toContain('ORD-5002');
    expect(s2.body.data.solution.strategyType).toBe('delivery_escalation');
  });

  it('enforces strict customer data & memory isolation', async () => {
    // Customer B cannot read Customer A's conversation
    const convAttempt = await request(app)
      .get(`/api/conversations/${session1ConvId}`)
      .set('Authorization', `Bearer ${customerBToken}`);
    expect(convAttempt.status).toBe(403);

    // Customer B cannot recall Customer A's Hindsight memories
    const memAttempt = await request(app)
      .post('/api/memory/recall')
      .set('Authorization', `Bearer ${customerBToken}`)
      .send({ customerId: customerAId, query: 'delayed order' });
    expect(memAttempt.status).toBe(403);

    // Customer B's own recall does NOT contain Customer A's ORD-5001 memories
    const ownRecall = await request(app)
      .post('/api/memory/recall')
      .set('Authorization', `Bearer ${customerBToken}`)
      .send({ query: 'ORD-5001 tracking link' });
    expect(ownRecall.status).toBe(200);
    expect(ownRecall.body.data.memories).toHaveLength(0);
  });

  it('allows admin to update complaint status and inspect customer memories', async () => {
    const patchRes = await request(app)
      .patch(`/api/complaints/${complaintId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'RESOLVED', resolutionNotes: 'Confirmed delivery complete.' });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.complaint.status).toBe('RESOLVED');

    const memRes = await request(app)
      .get(`/api/admin/customers/${customerAId}/memories`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(memRes.status).toBe(200);
    expect(memRes.body.data.memories.length).toBeGreaterThan(0);
  });

  it('allows customer to delete their stored Hindsight memory bank', async () => {
    const delRes = await request(app)
      .delete('/api/customers/data')
      .set('Authorization', `Bearer ${customerAToken}`);
    expect(delRes.status).toBe(200);
    expect(delRes.body.data.memoryDeletion.deleted).toBe(true);

    const recallAfterDelete = await request(app)
      .post('/api/memory/recall')
      .set('Authorization', `Bearer ${customerAToken}`)
      .send({ query: 'ORD-5001' });
    expect(recallAfterDelete.status).toBe(200);
    expect(recallAfterDelete.body.data.memories).toHaveLength(0);
  });
});
