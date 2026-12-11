-- Sugerencias y palabras desde una cuenta: las inserta también 'authenticated'.
--
-- La tabla requests solo dejaba insertar a 'anon' (la política de antes de
-- las cuentas). Con la sesión iniciada la petición va como 'authenticated' y
-- RLS la rechazaba: «Error al enviar la solicitud». Solo insertar: leer y
-- editar sigue siendo desde el panel de Supabase.
begin;

grant insert on public.requests to anon, authenticated;

-- (si el id sale de una secuencia, también hace falta poder usarla)
do $$
declare seq text := pg_get_serial_sequence('public.requests', 'id');
begin
  if seq is not null then
    execute format('grant usage, select on sequence %s to anon, authenticated', seq);
  end if;
end $$;

drop policy if exists "Players insert requests" on public.requests;
create policy "Players insert requests"
  on public.requests
  for insert
  to anon, authenticated
  with check (true);

commit;
