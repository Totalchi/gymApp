-- Deze functies controleren zelf al wie je bent. Zonder login hoeven ze
-- helemaal niet aanroepbaar te zijn. Veilig om opnieuw uit te voeren.
revoke execute on function public.assign_routine(uuid, uuid) from public, anon;
revoke execute on function public.coach_client_push_subs(uuid) from public, anon;
revoke execute on function public.pair_push_subs(uuid) from public, anon;
grant execute on function public.assign_routine(uuid, uuid) to authenticated, service_role;
grant execute on function public.coach_client_push_subs(uuid) to authenticated, service_role;
grant execute on function public.pair_push_subs(uuid) to authenticated, service_role;
-- Draait alleen als trigger bij een nieuwe registratie.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
