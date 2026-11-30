export type Source = 'ad' | 'obituary';
export type Status = 'draft' | 'creating' | 'pending' | 'paid' | 'failed' | 'canceled';
export type Payment = {
  id: string; source: Source; sourceId: string; userId: string;
  amountCents: number; currency: 'eur'; status: Status;
  checkoutAttempt: number; sessionId?: string; checkoutUrl?: string;
  billingDetails?: { name: string; address: string };
  receiptEmail?: string; createdAt: Date; updatedAt: Date;
  notificationDelivered?: boolean;
};
export type Quote = { sourceId: string; ownerId: string; status: string; amountCents: number; currency: string };

