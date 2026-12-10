begin;

alter table public.chartview_profiles
  add column birth_name text check (
    birth_name = btrim(birth_name) and char_length(birth_name) between 1 and 80
  );

do $$
declare
  old_constraint name;
begin
  select conname into strict old_constraint
  from pg_constraint
  where conrelid = 'public.chartview_profiles'::regclass
    and contype = 'c'
    and pg_get_constraintdef(oid) like '%(birth_date IS NULL) = (birth_time IS NULL)%';

  execute format('alter table public.chartview_profiles drop constraint %I', old_constraint);
end;
$$;

alter table public.chartview_profiles
  add constraint chartview_birth_details_require_date
  check (birth_date is not null or (birth_name is null and birth_time is null));

grant update (birth_name) on public.chartview_profiles to authenticated;

commit;
