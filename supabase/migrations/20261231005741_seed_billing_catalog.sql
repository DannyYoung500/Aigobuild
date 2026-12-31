-- Seed published plan catalog and inactive credit packs.
-- Paid checkout is intentionally disabled until providers and webhook signatures are verified.

create unique index if not exists uq_credit_packages_name on public.credit_packages(name);

insert into public.billing_plans (
 id,slug,name,description,sort_order,is_free,is_custom_pricing,is_popular,published,archived,
 currency,price_monthly_cents,price_annual_cents,trial_days,allow_upgrade,allow_downgrade,
 allowed_models,cta_label,badge_label,status_rules,created_by,checkout_enabled
) values
 ('10000000-0000-4000-8000-000000000001','free','Free','20 AI credits each month. No daily cap and no rollover. Auto uses free models only, with no paid fallback.',0,true,false,false,true,false,'USD',0,0,0,true,false,array['gemini-helium']::text[],'Included by default',null,'{"gracePeriodDays":0,"downgradeTiming":"period_end","upgradeTiming":"immediate"}'::jsonb,'system',false),
 ('10000000-0000-4000-8000-000000000002','starter-80','Starter','80 AI credits each month, Free and Standard models, and core builder features. No rollover.',1,false,false,false,true,false,'USD',1200,null,0,true,true,array['gemini-helium','gpt-4o-mini']::text[],'Coming soon','Coming soon','{"gracePeriodDays":7,"downgradeTiming":"period_end","upgradeTiming":"immediate"}'::jsonb,'system',false),
 ('10000000-0000-4000-8000-000000000003','pro-160','Pro','160 AI credits each month, Advanced models, GitHub Sync, and a removable published-site badge. No rollover.',2,false,false,true,true,false,'USD',2500,null,0,true,true,array['gemini-helium','gpt-4o-mini','claude-3-5-sonnet-latest']::text[],'Coming soon','Popular · Coming soon','{"gracePeriodDays":7,"downgradeTiming":"period_end","upgradeTiming":"immediate"}'::jsonb,'system',false),
 ('10000000-0000-4000-8000-000000000004','business-400','Business','400 shared AI credits each month for a five-member team, Advanced models, GitHub Sync, and team controls. No rollover.',3,false,false,false,true,false,'USD',5900,null,0,true,true,array['gemini-helium','gpt-4o-mini','claude-3-5-sonnet-latest']::text[],'Coming soon','Coming soon','{"gracePeriodDays":7,"downgradeTiming":"period_end","upgradeTiming":"immediate"}'::jsonb,'system',false),
 ('10000000-0000-4000-8000-000000000005','enterprise','Enterprise','Custom owner-configured pricing, shared credit pools, model access, badge policy, and GitHub Sync.',4,false,true,false,true,false,'USD',null,null,0,false,false,array['gemini-helium','gpt-4o-mini','claude-3-5-sonnet-latest']::text[],'Contact sales','Custom','{"gracePeriodDays":14,"downgradeTiming":"period_end","upgradeTiming":"immediate"}'::jsonb,'system',false)
on conflict (slug) do update set
 name=excluded.name,description=excluded.description,sort_order=excluded.sort_order,
 is_free=excluded.is_free,is_custom_pricing=excluded.is_custom_pricing,is_popular=excluded.is_popular,
 published=excluded.published,archived=excluded.archived,currency=excluded.currency,
 price_monthly_cents=excluded.price_monthly_cents,price_annual_cents=excluded.price_annual_cents,
 trial_days=0,allow_upgrade=excluded.allow_upgrade,allow_downgrade=excluded.allow_downgrade,
 allowed_models=excluded.allowed_models,cta_label=excluded.cta_label,badge_label=excluded.badge_label,
 status_rules=excluded.status_rules,checkout_enabled=excluded.checkout_enabled,updated_at=now();

delete from public.plan_features
where plan_id in (select id from public.billing_plans where slug in ('free','starter-80','pro-160','business-400','enterprise'));

insert into public.plan_features(plan_id,label,detail,included,sort_order)
select p.id,f.label,f.detail,f.included,f.sort_order
from public.billing_plans p
join (values
 ('free','20 monthly AI credits (no rollover)','Resets monthly; unused credits do not roll over.',true,0),
 ('free','Free models only (no silent paid fallback)','Auto (Groq) is available without paid-model fallback.',true,1),
 ('free','Published-site badge required','Minimal floating pill: Edit with AigoBuild.',true,2),
 ('free','GitHub Sync','Upgrade to Pro to unlock.',false,3),
 ('starter-80','80 monthly AI credits (no rollover)','Resets each billing month.',true,0),
 ('starter-80','Free + Standard AI models','No access to paid-only Advanced models.',true,1),
 ('starter-80','Published-site badge required','Minimal floating pill: Edit with AigoBuild.',true,2),
 ('starter-80','GitHub Sync','Upgrade to Pro to unlock.',false,3),
 ('pro-160','160 monthly AI credits (no rollover)','Resets each billing month.',true,0),
 ('pro-160','Free + Standard + Advanced AI models','Advanced model access included.',true,1),
 ('pro-160','Removable published-site badge','Badge can be disabled for Pro sites.',true,2),
 ('pro-160','GitHub Sync included','Connect and synchronize GitHub repositories.',true,3),
 ('business-400','400 shared monthly AI credits','Shared across the included team wallet; activation waits for team-wallet rollout.',true,0),
 ('business-400','5 included team members','Extra seat pricing is owner-configurable.',true,1),
 ('business-400','Free + Standard + Advanced AI models','Advanced model access included.',true,2),
 ('business-400','Removable published-site badge','Badge can be disabled for Business sites.',true,3),
 ('business-400','GitHub Sync included','Team GitHub Sync.',true,4),
 ('enterprise','Custom shared AI credit allowance','Owner-configurable wallet and limits.',true,0),
 ('enterprise','Owner-configurable model tier access','Model permissions are configured by the platform owner.',true,1),
 ('enterprise','Owner-configurable badge & GitHub Sync policy','Configured per enterprise agreement.',true,2)
) as f(slug,label,detail,included,sort_order) on f.slug=p.slug;

insert into public.plan_entitlements (
 plan_id,monthly_ai_credits,daily_ai_limit,max_projects,storage_limit_mb,
 ai_generation_limit,image_generation_limit,max_team_members,
 credits_per_build,credits_per_chat,credits_per_image,credit_expiration_days,
 reset_schedule,priority_processing,custom_integrations,extra_limits
)
select p.id,e.monthly_ai_credits,e.daily_ai_limit,e.max_projects,e.storage_limit_mb,
 e.ai_generation_limit,e.image_generation_limit,e.max_team_members,
 5,1,2,null,'monthly',e.priority_processing,e.custom_integrations,e.extra_limits
from public.billing_plans p
join (values
 ('free',20,null::integer,3,500,null::integer,null::integer,1,false,false,'{"publishedBadgeRequired":true,"githubSyncIncluded":false,"modelTier":"free","rolloverMonths":0,"hosting":{"maxSites":2,"bandwidthMb":5120,"storageMb":500,"productionDeploymentsPerDay":10,"ssl":true,"backupRetentionDays":7,"uptimeCheckMinutes":5,"hostingLogsRetentionDays":7,"analyticsRetentionDays":7,"deploymentHistoryDays":7,"buildTimeoutMinutes":10}}'::jsonb),
 ('starter-80',80,null::integer,10,500,null::integer,null::integer,1,false,false,'{"publishedBadgeRequired":true,"githubSyncIncluded":false,"modelTier":"standard","rolloverMonths":0,"hosting":{"buildTimeoutMinutes":20}}'::jsonb),
 ('pro-160',160,null::integer,40,2048,null::integer,null::integer,1,true,false,'{"publishedBadgeRequired":false,"githubSyncIncluded":true,"modelTier":"advanced","rolloverMonths":0,"hosting":{"buildTimeoutMinutes":20}}'::jsonb),
 ('business-400',400,null::integer,null::integer,10240,null::integer,null::integer,5,true,true,'{"publishedBadgeRequired":false,"githubSyncIncluded":true,"modelTier":"advanced","rolloverMonths":0,"sharedCreditWallet":true,"sharedWalletStatus":"pending","extraSeatPriceCents":null}'::jsonb),
 ('enterprise',null::integer,null::integer,null::integer,null::integer,null::integer,null::integer,null::integer,true,true,'{"publishedBadgeRequired":null,"githubSyncIncluded":null,"modelTier":"owner_configurable","rolloverMonths":0,"sharedCreditWallet":true,"extraSeatPriceCents":null}'::jsonb)
) as e(slug,monthly_ai_credits,daily_ai_limit,max_projects,storage_limit_mb,ai_generation_limit,image_generation_limit,max_team_members,priority_processing,custom_integrations,extra_limits)
on e.slug=p.slug
on conflict(plan_id) do update set
 monthly_ai_credits=excluded.monthly_ai_credits,daily_ai_limit=excluded.daily_ai_limit,
 max_projects=excluded.max_projects,storage_limit_mb=excluded.storage_limit_mb,
 ai_generation_limit=excluded.ai_generation_limit,image_generation_limit=excluded.image_generation_limit,
 max_team_members=excluded.max_team_members,credits_per_build=excluded.credits_per_build,
 credits_per_chat=excluded.credits_per_chat,credits_per_image=excluded.credits_per_image,
 credit_expiration_days=excluded.credit_expiration_days,reset_schedule=excluded.reset_schedule,
 priority_processing=excluded.priority_processing,custom_integrations=excluded.custom_integrations,
 extra_limits=excluded.extra_limits,updated_at=now();

insert into public.credit_packages(name,description,credits,price_cents,currency,expiration_days,active,sort_order)
values
 ('40 Credits Pack (Proposed)','Proposed extra credit top-up. Not available until payment checkout is enabled.',40,1000,'USD',null,false,0),
 ('80 Credits Pack (Proposed)','Proposed extra credit top-up. Not available until payment checkout is enabled.',80,1800,'USD',null,false,1),
 ('160 Credits Pack (Proposed)','Proposed extra credit top-up. Not available until payment checkout is enabled.',160,3200,'USD',null,false,2)
on conflict (name) do update set
 description=excluded.description,credits=excluded.credits,price_cents=excluded.price_cents,
 currency=excluded.currency,expiration_days=excluded.expiration_days,active=false,sort_order=excluded.sort_order;

update public.billing_settings
set default_currency='USD',supported_currencies=array['USD','NGN','GBP','EUR']::text[],
 tax_enabled=false,tax_rate_percent=0,credit_reset_policy='monthly',updated_at=now()
where id=1;
