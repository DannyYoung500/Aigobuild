-- Server-only billing service access. The API verifies user/owner permissions before using the service role.
grant usage on schema public to service_role;
grant select,insert,update,delete on
 public.billing_plans,
 public.plan_features,
 public.plan_entitlements,
 public.billing_customers,
 public.subscriptions,
 public.subscription_items,
 public.credit_packages,
 public.coupons,
 public.coupon_redemptions,
 public.payment_transactions,
 public.invoices,
 public.payment_methods,
 public.usage_balances,
 public.usage_transactions,
 public.payment_provider_settings,
 public.billing_events,
 public.billing_settings,
 public.billing_notifications
to service_role;
