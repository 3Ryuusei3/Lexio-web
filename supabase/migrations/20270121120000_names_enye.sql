-- =============================================================================
-- La Ñ en los nombres de jugador, de grupo y de clan
-- =============================================================================
-- Solo cambia qué caracteres se aceptan (misma firma). La clave con la que se
-- comparan (name_key) sigue tratando la Ñ como N: PEÑA y PENA son el mismo
-- nombre, así nadie se hace pasar por otro y no hay que tocar las cuentas que
-- ya existen (quien se llame PENA puede pasar a PEÑA cuando quiera, porque su
-- clave no cambia).
-- =============================================================================

begin;

create or replace function public.is_valid_name(p text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(p, '') ~ '^[A-ZÑ0-9_.,!?*#@&+$%~()-]{3,12}$'
     and length(public.name_key(p)) >= 3;
$$;

commit;
