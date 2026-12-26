import type { Route } from '@contracts/edu-crm.ts';

export interface OutboundPayload {
  route: Route;
  toPlaintext: string;
  masked: string;
  text: string;
}

export interface SendResult {
  status: 'queued' | 'connected' | 'sent' | 'failed';
  simulated: boolean;
}

export interface ChannelAdapter {
  send(payload: OutboundPayload): Promise<SendResult>;
}

/** The site's own address, for links sent outside the app. */
export const publicUrl = () => process.env.PUBLIC_URL ?? (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : '');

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
