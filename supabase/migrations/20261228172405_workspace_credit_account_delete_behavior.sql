-- Allow deletion of unused workspaces while preserving financial/usage history.
alter table public.workspace_credit_accounts
  drop constraint if exists workspace_credit_accounts_workspace_id_fkey;
alter table public.workspace_credit_accounts
  add constraint workspace_credit_accounts_workspace_id_fkey
  foreign key (workspace_id) references public.workspaces(id) on delete cascade;
