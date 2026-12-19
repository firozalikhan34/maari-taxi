const templateEnv: Record<string, string> = {
  otp: 'WHATSAPP_TEMPLATE_OTP',
  ride_confirmed: 'WHATSAPP_TEMPLATE_RIDE_CONFIRMED',
  ride_completed: 'WHATSAPP_TEMPLATE_RIDE_COMPLETED',
  admin_message: 'WHATSAPP_TEMPLATE_ADMIN_MESSAGE',
};

export function whatsappConfigured(): boolean {
  return Boolean(process.env.WHATSAPP_ACCESS_TOKEN?.trim() && /^\d+$/.test(process.env.WHATSAPP_PHONE_NUMBER_ID?.trim() || ''));
}

export function whatsappOtpEnabled(): boolean {
  return process.env.WHATSAPP_OTP_ENABLED === '1';
}

export function whatsappTemplateName(event: keyof typeof templateEnv): string {
  return process.env[templateEnv[event]]?.trim() || '';
}

export async function sendWhatsAppTemplate(phone: string, event: keyof typeof templateEnv, values: Array<string | number>): Promise<{ messageId: string; status: 'accepted_by_meta' }> {
  if (!whatsappConfigured()) throw new Error('WhatsApp Cloud API is not configured.');
  const template = whatsappTemplateName(event);
  if (!/^[a-z0-9_]+$/.test(template)) throw new Error(`WhatsApp ${event} template is not configured.`);
  let to = phone.replace(/\D/g, '');
  if (to.length === 10) to = `91${to}`;
  if (!/^[1-9]\d{9,14}$/.test(to)) throw new Error('Invalid WhatsApp recipient number.');
  const version = process.env.WHATSAPP_API_VERSION?.trim() || 'v27.0';
  if (!/^v\d+\.\d+$/.test(version)) throw new Error('Invalid WhatsApp API version.');
  const graphBase = process.env.NODE_ENV !== 'production' && process.env.WHATSAPP_TEST_GRAPH_BASE_URL
    ? process.env.WHATSAPP_TEST_GRAPH_BASE_URL.replace(/\/+$/, '')
    : 'https://graph.facebook.com';
  const response = await fetch(`${graphBase}/${version}/${process.env.WHATSAPP_PHONE_NUMBER_ID!.trim()}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.WHATSAPP_ACCESS_TOKEN!.trim()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp', to, type: 'template',
      template: {
        name: template,
        language: { code: process.env.WHATSAPP_TEMPLATE_LANGUAGE?.trim() || 'en_US' },
        components: [
          { type: 'body', parameters: values.map((value) => ({ type: 'text', text: String(value) })) },
          ...(event === 'otp' ? [{
            type: 'button', sub_type: 'url', index: '0',
            parameters: [{ type: 'text', text: String(values[0]) }],
          }] : []),
        ],
      },
    }),
    signal: AbortSignal.timeout(12000),
  });
  const data = await response.json().catch(() => ({})) as { messages?: Array<{ id?: string }>; error?: { message?: string } };
  if (!response.ok || !data.messages?.[0]?.id) throw new Error(`WhatsApp API error (${response.status}): ${data.error?.message || 'Meta did not accept the message.'}`);
  return { messageId: data.messages[0].id, status: 'accepted_by_meta' };
}

export function whatsappFareSummary(fare: Record<string, unknown>): string {
  const labels: Record<string, string> = {
    baseFare: 'Base', distanceCharge: 'Distance', hourlyCharge: 'Hours', driverAllowance: 'Driver allowance',
    nightCharge: 'Night', tollTax: 'Toll', gstAmount: 'GST', discountAmount: 'Discount',
  };
  return Object.entries(labels)
    .filter(([key]) => Number(fare[key] || 0) > 0)
    .map(([key, label]) => `${label} Rs ${Number(fare[key]).toLocaleString('en-IN')}`)
    .join(', ') || 'Fare as shown in booking';
}
