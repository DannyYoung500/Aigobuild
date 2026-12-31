import { getSupabaseAdminClient } from './supabaseAdmin.ts';

export interface CreditWalletSummary {
  user_id: string;
  available_credits: number;
  reserved_credits: number;
  promotional_credits: number;
  subscription_credits: number;
  purchased_credits: number;
}

export interface CreditReservationResult {
  ok: boolean;
  code?: string;
  error?: string;
  deduplicated?: boolean;
  reservation_id?: string;
  reserved_credits?: number;
  max_retries?: number;
  status?: string;
  available_credits?: number;
  required_credits?: number;
  wallet?: CreditWalletSummary;
}

function requireAdmin() {
  const client = getSupabaseAdminClient();
  if (!client) throw new Error('The Supabase server secret is not configured. Credit operations are unavailable.');
  return client;
}

function unwrap<T>(data: unknown, error: { message?: string } | null): T {
  if (error) throw new Error(error.message || 'Supabase credit operation failed.');
  if (data === null || data === undefined) throw new Error('Supabase returned an empty credit operation result.');
  return data as T;
}

export async function grantUserCredits(input: {
  userId: string;
  bucketType: 'promotional' | 'subscription' | 'purchased';
  sourceType: 'welcome' | 'plan_allowance' | 'credit_purchase' | 'owner_grant' | 'refund' | 'campaign' | 'other';
  idempotencyKey: string;
  credits: number;
  expiresAt?: string | null;
  sourceReference?: string | null;
  description?: string;
  metadata?: Record<string, unknown>;
}): Promise<{ ok: boolean; deduplicated?: boolean; lot_id?: string; wallet?: CreditWalletSummary }> {
  const { data, error } = await requireAdmin().rpc('grant_user_credits', {
    p_user_id: input.userId,
    p_bucket_type: input.bucketType,
    p_source_type: input.sourceType,
    p_idempotency_key: input.idempotencyKey,
    p_credits: input.credits,
    p_expires_at: input.expiresAt ?? null,
    p_source_reference: input.sourceReference ?? null,
    p_description: input.description ?? '',
    p_metadata: input.metadata ?? {},
  });
  return unwrap(data, error);
}

export async function getUserCreditWalletSummary(userId: string): Promise<CreditWalletSummary> {
  const { data, error } = await requireAdmin().rpc('credit_wallet_summary', { p_user_id: userId });
  return unwrap(data, error);
}

export async function reserveUserCredits(input: {
  userId: string;
  idempotencyKey: string;
  amount: number;
  operationType: 'build' | 'edit' | 'chat' | 'fix_error' | 'image_gen' | 'video_gen';
  complexity: string;
  model: string;
  maxRetries: number;
  reason: string;
}): Promise<CreditReservationResult> {
  const { data, error } = await requireAdmin().rpc('reserve_user_credits', {
    p_user_id: input.userId,
    p_idempotency_key: input.idempotencyKey,
    p_amount: input.amount,
    p_operation_type: input.operationType,
    p_complexity: input.complexity,
    p_model: input.model,
    p_max_retries: input.maxRetries,
    p_reason: input.reason,
  });
  return unwrap(data, error);
}

export async function settleUserCreditReservation(input: {
  reservationId: string;
  actualCredits?: number;
  status?: 'settled' | 'failed_attempt_charged';
  description?: string;
}): Promise<{ ok: boolean; charged_credits?: number; released_credits?: number; expired_credits?: number; wallet?: CreditWalletSummary }> {
  const { data, error } = await requireAdmin().rpc('settle_user_credit_reservation', {
    p_reservation_id: input.reservationId,
    p_actual_credits: input.actualCredits ?? null,
    p_status: input.status ?? 'settled',
    p_description: input.description ?? '',
  });
  return unwrap(data, error);
}

export async function releaseUserCreditReservation(reservationId: string, reason: string) {
  const { data, error } = await requireAdmin().rpc('release_user_credit_reservation', {
    p_reservation_id: reservationId,
    p_reason: reason,
  });
  return unwrap<{ ok: boolean; released_credits?: number; expired_credits?: number; wallet?: CreditWalletSummary }>(data, error);
}

export async function failUserCreditReservation(input: {
  reservationId: string;
  aiAttempted: boolean;
  reason: string;
}) {
  const { data, error } = await requireAdmin().rpc('fail_user_credit_reservation', {
    p_reservation_id: input.reservationId,
    p_ai_attempted: input.aiAttempted,
    p_reason: input.reason,
  });
  return unwrap<{ action: string; retries_remaining: number; charged_credits?: number; result?: unknown }>(data, error);
}

export async function getUserCreditReservation(reservationId: string, userId: string): Promise<{ id: string; user_id: string; status: string } | null> {
  const { data, error } = await requireAdmin()
    .from('credit_reservations')
    .select('id,user_id,status')
    .eq('id', reservationId)
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw new Error(error.message || 'Unable to verify credit reservation ownership.');
  return data as { id: string; user_id: string; status: string } | null;
}

export async function listUserCreditLedger(userId: string, limit = 100) {
  const { data, error } = await requireAdmin().rpc('list_user_credit_ledger', {
    p_user_id: userId,
    p_limit: limit,
  });
  return unwrap<Array<Record<string, unknown>>>(data, error);
}
