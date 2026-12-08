import crypto from 'crypto';
import type { PaymentConfigStatus, PaymentStatus } from '../types.ts';

function normalizeBeninMsisdn(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.startsWith('229')) return digits;
  return `229${digits}`;
}

export function getPaymentConfigStatus(appBaseUrl: string): PaymentConfigStatus {
  const missingMtnVars: string[] = [];
  if (!process.env.MTN_MOMO_SUBSCRIPTION_KEY?.trim()) missingMtnVars.push('MTN_MOMO_SUBSCRIPTION_KEY');
  if (!process.env.MTN_MOMO_API_USER?.trim()) missingMtnVars.push('MTN_MOMO_API_USER');
  if (!process.env.MTN_MOMO_API_KEY?.trim()) missingMtnVars.push('MTN_MOMO_API_KEY');

  const missingCeltisVars: string[] = [];
  if (!process.env.CELTIS_MONEY_API_URL?.trim()) missingCeltisVars.push('CELTIS_MONEY_API_URL');
  if (!process.env.CELTIS_MONEY_MERCHANT_ID?.trim()) missingCeltisVars.push('CELTIS_MONEY_MERCHANT_ID');
  if (!process.env.CELTIS_MONEY_API_KEY?.trim()) missingCeltisVars.push('CELTIS_MONEY_API_KEY');
  if (!process.env.CELTIS_MONEY_API_SECRET?.trim()) missingCeltisVars.push('CELTIS_MONEY_API_SECRET');

  return {
    mtnMomoConfigured: missingMtnVars.length === 0,
    celtisConfigured: missingCeltisVars.length === 0,
    mtnTargetEnv: process.env.MTN_MOMO_TARGET_ENV?.trim() || 'sandbox',
    missingMtnVars,
    missingCeltisVars,
    callbackBaseUrl: appBaseUrl,
  };
}

async function getMtnMomoToken(): Promise<string> {
  const baseUrl = (process.env.MTN_MOMO_BASE_URL || 'https://sandbox.momodeveloper.mtn.com').replace(/\/$/, '');
  const subscriptionKey = process.env.MTN_MOMO_SUBSCRIPTION_KEY!.trim();
  const apiUser = process.env.MTN_MOMO_API_USER!.trim();
  const apiKey = process.env.MTN_MOMO_API_KEY!.trim();

  const basicAuth = Buffer.from(`${apiUser}:${apiKey}`).toString('base64');
  const response = await fetch(`${baseUrl}/collection/token/`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${basicAuth}`,
      'Ocp-Apim-Subscription-Key': subscriptionKey,
    },
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Échec authentification MTN MoMo (${response.status}): ${body.slice(0, 200)}`);
  }

  const data = (await response.json()) as { access_token?: string };
  if (!data.access_token) {
    throw new Error('Jeton MTN MoMo absent de la réponse API.');
  }
  return data.access_token;
}

export async function initiateMtnMomoPayment(params: {
  orderReference: string;
  amountFcfa: number;
  payerPhone: string;
  callbackUrl: string;
}): Promise<{ providerReference: string; status: PaymentStatus; rawStatus: string; message: string }> {
  const baseUrl = (process.env.MTN_MOMO_BASE_URL || 'https://sandbox.momodeveloper.mtn.com').replace(/\/$/, '');
  const subscriptionKey = process.env.MTN_MOMO_SUBSCRIPTION_KEY!.trim();
  const targetEnv = process.env.MTN_MOMO_TARGET_ENV?.trim() || 'sandbox';
  const callbackUrl = process.env.MTN_MOMO_CALLBACK_URL?.trim() || params.callbackUrl;

  const accessToken = await getMtnMomoToken();
  const referenceId = crypto.randomUUID();
  const msisdn = normalizeBeninMsisdn(params.payerPhone);

  const response = await fetch(`${baseUrl}/collection/v1_0/requesttopay`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'X-Reference-Id': referenceId,
      'X-Target-Environment': targetEnv,
      'Ocp-Apim-Subscription-Key': subscriptionKey,
      'Content-Type': 'application/json',
      ...(callbackUrl ? { 'X-Callback-Url': callbackUrl } : {}),
    },
    body: JSON.stringify({
      amount: String(params.amountFcfa),
      currency: targetEnv === 'sandbox' ? 'EUR' : 'XOF',
      externalId: params.orderReference,
      payer: {
        partyIdType: 'MSISDN',
        partyId: msisdn,
      },
      payerMessage: `Commande CRETE ROYAL ${params.orderReference}`,
      payeeNote: `CRETE ROYAL - ${params.orderReference}`,
    }),
  });

  if (response.status !== 202 && !response.ok) {
    const errText = await response.text();
    throw new Error(`MTN MoMo RequestToPay refusé (${response.status}): ${errText.slice(0, 240)}`);
  }

  return {
    providerReference: referenceId,
    status: 'En attente',
    rawStatus: 'PENDING',
    message: 'Demande de paiement MTN MoMo envoyée sur votre téléphone. Veuillez valider la transaction sur votre mobile.',
  };
}

export async function checkMtnMomoStatus(
  providerReference: string
): Promise<{ status: PaymentStatus; rawStatus: string; message: string }> {
  const baseUrl = (process.env.MTN_MOMO_BASE_URL || 'https://sandbox.momodeveloper.mtn.com').replace(/\/$/, '');
  const subscriptionKey = process.env.MTN_MOMO_SUBSCRIPTION_KEY!.trim();
  const targetEnv = process.env.MTN_MOMO_TARGET_ENV?.trim() || 'sandbox';

  const accessToken = await getMtnMomoToken();
  const response = await fetch(`${baseUrl}/collection/v1_0/requesttopay/${encodeURIComponent(providerReference)}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'X-Target-Environment': targetEnv,
      'Ocp-Apim-Subscription-Key': subscriptionKey,
    },
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Vérification statut MTN MoMo impossible (${response.status}): ${errText.slice(0, 200)}`);
  }

  const data = (await response.json()) as { status?: string; reason?: string };
  const rawStatus = (data.status || 'PENDING').toUpperCase();

  if (rawStatus === 'SUCCESSFUL') {
    return {
      status: 'Paiement confirmé',
      rawStatus,
      message: 'Paiement MTN Mobile Money confirmé par le prestataire.',
    };
  }
  if (rawStatus === 'FAILED' || rawStatus === 'REJECTED' || rawStatus === 'TIMEOUT') {
    return {
      status: 'Paiement échoué',
      rawStatus,
      message: data.reason || 'La transaction MTN Mobile Money a échoué ou a été annulée.',
    };
  }
  return {
    status: 'En attente',
    rawStatus,
    message: 'En attente de validation sur le téléphone du client.',
  };
}

export async function initiateCeltisPayment(params: {
  orderReference: string;
  amountFcfa: number;
  payerPhone: string;
  callbackUrl: string;
}): Promise<{ providerReference: string; status: PaymentStatus; rawStatus: string; message: string }> {
  const apiUrl = process.env.CELTIS_MONEY_API_URL!.trim().replace(/\/$/, '');
  const merchantId = process.env.CELTIS_MONEY_MERCHANT_ID!.trim();
  const apiKey = process.env.CELTIS_MONEY_API_KEY!.trim();
  const apiSecret = process.env.CELTIS_MONEY_API_SECRET!.trim();

  // Validate outbound URL protocol
  const parsedUrl = new URL(apiUrl);
  if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
    throw new Error('URL API Celtis Money invalide.');
  }

  const transactionRef = `CEL-${params.orderReference}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const msisdn = normalizeBeninMsisdn(params.payerPhone);
  const payload = {
    merchant_id: merchantId,
    reference: transactionRef,
    external_reference: params.orderReference,
    amount: params.amountFcfa,
    currency: 'XOF',
    customer_msisdn: msisdn,
    callback_url: params.callbackUrl,
    description: `Commande CRETE ROYAL ${params.orderReference}`,
  };

  const signature = crypto
    .createHmac('sha256', apiSecret)
    .update(JSON.stringify(payload))
    .digest('hex');

  const response = await fetch(apiUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
      'X-Merchant-Id': merchantId,
      'X-Signature': signature,
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Erreur prestataire Celtis Money (${response.status}): ${errText.slice(0, 240)}`);
  }

  const data = (await response.json()) as {
    transaction_id?: string;
    reference?: string;
    status?: string;
    message?: string;
  };

  return {
    providerReference: data.transaction_id || data.reference || transactionRef,
    status: 'En attente',
    rawStatus: (data.status || 'PENDING').toUpperCase(),
    message:
      data.message ||
      'Demande Celtis Money transmise au prestataire. Veuillez confirmer le paiement sur votre téléphone.',
  };
}

export function verifyCeltisWebhookSignature(rawBody: string, signatureHeader: string | undefined): boolean {
  const secret = process.env.CELTIS_MONEY_WEBHOOK_SECRET?.trim();
  if (!secret || !signatureHeader) return false;
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const expectedBuf = Buffer.from(expected, 'utf8');
  const receivedBuf = Buffer.from(signatureHeader.trim(), 'utf8');
  if (expectedBuf.length !== receivedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
}
