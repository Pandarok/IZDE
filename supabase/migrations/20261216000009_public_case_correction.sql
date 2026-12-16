-- A signed-in user may suggest a correction to an actively published case.
-- Only the coordinator reads/processes other users' requests; the case itself
-- remains protected by its original owner/coordinator policies.
create policy "clarification_requests: по опубликованной ориентировке"
  on public.clarification_requests for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and resolved_at is null
    and resolved_by is null
    and exists (
      select 1 from public.published_cases p
      where p.case_id = clarification_requests.case_id
    )
  );
