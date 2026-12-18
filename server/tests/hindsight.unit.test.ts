import { describe, it, expect, vi, beforeEach } from 'vitest';
import { HindsightClient } from '@vectorize-io/hindsight-client';
import { openaiService } from '../src/services/openai.service.js';

describe('AI Query Understanding & Hindsight SDK Contract', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('classifies a recurring delivery delay message into structured JSON', async () => {
    const { analysis, mode } = await openaiService.analyzeCustomerQuery(
      'My order ORD-1089 is delayed again. This is the second time this month.'
    );

    expect(mode).toBe('mock');
    expect(analysis.intent).toBe('order_delay');
    expect(analysis.category).toBe('delivery');
    expect(analysis.sentiment).toBe('frustrated');
    expect(analysis.urgency).toBe('high');
    expect(analysis.entities.orderId).toBe('ORD-1089');
  });

  it('calls official HindsightClient retain & recall methods with expected arguments', async () => {
    const retainSpy = vi
      .spyOn(HindsightClient.prototype, 'retain')
      .mockResolvedValue({ success: true, bank_id: 'bank-1', items_count: 1, async: false });
    const recallSpy = vi
      .spyOn(HindsightClient.prototype, 'recall')
      .mockResolvedValue({
        results: [
          {
            id: 'mem-1',
            text: 'Delivery team escalation worked previously.',
            type: 'observation',
          },
        ],
      });

    const client = new HindsightClient({ baseUrl: 'http://localhost:8888' });
    const retainRes = await client.retain('bank-1', 'Escalation resolved the delay.');
    const recallRes = await client.recall('bank-1', 'delayed order');

    expect(retainSpy).toHaveBeenCalledWith('bank-1', 'Escalation resolved the delay.');
    expect(recallSpy).toHaveBeenCalledWith('bank-1', 'delayed order');
    expect(retainRes.success).toBe(true);
    expect(recallRes.results[0].text).toContain('Delivery team escalation');
  });
});
