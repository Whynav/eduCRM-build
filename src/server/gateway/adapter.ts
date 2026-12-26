import type { Route } from '@contracts/edu-crm.ts';

export interface OutboundPayload {
  route: Route;
  toPlaintext: string;
  masked: string;
  text: string;
}

export interface SendResult {
  status: 'queued' | 'connected' | 'sent';
  simulated: boolean;
}

export interface ChannelAdapter {
  send(payload: OutboundPayload): Promise<SendResult>;
}

/**
 * Simulated adapter used when provider keys are not configured.
 * Never logs or returns payload.toPlaintext.
 */
export const simulatedAdapter: ChannelAdapter = {
  async send(payload) {
    console.info(`[gateway:simulated] route=${payload.route} to=${payload.masked} chars=${payload.text.length}`);
    return {
      status: payload.route === 'browser' || payload.route === 'phone' || payload.route === 'whatsapp_out' ? 'connected' : 'sent',
      simulated: true,
    };
  },
};

export function getAdapter(route: Route): ChannelAdapter {
  if (route === 'webchat' || route === 'browser') {
    return {
      async send() {
        return { status: route === 'browser' ? 'connected' : 'sent', simulated: false };
      },
    };
  }
  return simulatedAdapter;
}
