-- Supabase projects may explicitly grant new functions to anon via default
-- privileges, so revoking PUBLIC alone is not sufficient.
revoke execute on function public.claim_profile_handle(text, boolean) from anon;
