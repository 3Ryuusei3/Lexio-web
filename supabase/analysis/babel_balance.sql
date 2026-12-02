-- =============================================================================
-- BABEL: análisis para equilibrar cartas y monedas
-- =============================================================================
-- No es una migración: pégalo en el SQL Editor de Supabase y ejecútalo.
-- Lee run_scores (mode = 'babel'); cada partida guarda en details:
--   cards   las cartas con las que acabó   floors  cada piso (monedas, puntos…)
--   breakdown  la puntuación                log     (desde esta versión) qué se
--                                                   ofreció / eligió / compró
-- =============================================================================

-- 1. Resumen general (por dificultad)
select difficulty,
       count(*)                                   as partidas,
       round(avg(level), 2)                       as piso_medio,
       round(100.0 * avg(won::int), 1)            as pct_ganadas,
       round(avg(score))                          as puntos_medios,
       round(avg(duration_ms) / 60000.0, 1)       as minutos_medios
from public.run_scores
where mode = 'babel'
group by difficulty
order by difficulty;

-- 2. Por carta: en cuántas partidas acabó, piso medio, % ganadas y puntos,
--    comparado con la media (delta). Las que suben mucho el piso o el %
--    ganado están fuertes (nerf); las que lo bajan, flojas (buff).
with runs as (
  select id, level, won, score, difficulty, details
  from public.run_scores
  where mode = 'babel' and details ? 'cards'
),
base as (
  select avg(level) as lvl, avg(won::int) as win, avg(score) as pts from runs
),
per_card as (
  select c->>'id' as card,
         coalesce((c->>'upgraded')::boolean, false) as upgraded,
         r.*
  from runs r, jsonb_array_elements(r.details->'cards') c
)
select card,
       count(*)                                         as partidas,
       round(avg(level), 2)                             as piso_medio,
       round(avg(level) - (select lvl from base), 2)    as delta_piso,
       round(100.0 * avg(won::int), 1)                  as pct_ganadas,
       round(100.0 * (avg(won::int) - (select win from base)), 1) as delta_ganadas,
       round(avg(score))                                as puntos_medios,
       round(avg(score) - (select pts from base))       as delta_puntos,
       round(100.0 * avg(upgraded::int), 1)             as pct_mejorada
from per_card
group by card
order by delta_piso desc;

-- 3. Monedas: cuántas se ganan, cuántas sobran al final, cuántas se gastan,
--    y si gastar más se asocia a llegar más alto
with runs as (
  select level, won, score,
         (select coalesce(sum((f->>'coins')::int), 0)
            from jsonb_array_elements(details->'floors') f)        as ganadas,
         coalesce((details->'breakdown'->>'coins')::int, 0) / 5    as sobrantes
  from public.run_scores
  where mode = 'babel' and details ? 'floors'
)
select width_bucket(ganadas - sobrantes, 0, 60, 6)   as tramo_gastado,
       min(ganadas - sobrantes)                       as gastadas_desde,
       max(ganadas - sobrantes)                       as gastadas_hasta,
       count(*)                                       as partidas,
       round(avg(ganadas), 1)                         as ganadas_medias,
       round(avg(sobrantes), 1)                       as sobrantes_medias,
       round(avg(level), 2)                           as piso_medio,
       round(100.0 * avg(won::int), 1)                as pct_ganadas
from runs
group by 1
order by 1;

-- 4. Jefes: % ganado contra cada uno (partidas que llegaron al piso 10)
select details->>'boss' as jefe,
       count(*)                          as partidas,
       round(100.0 * avg(won::int), 1)   as pct_ganadas
from public.run_scores
where mode = 'babel' and level >= 10 and details ? 'boss'
group by 1
order by pct_ganadas;

-- 5. Dónde se pierde: en qué piso acaban las partidas no ganadas
select level as piso, count(*) as partidas
from public.run_scores
where mode = 'babel' and not won
group by level
order by level;

-- 6. (Partidas nuevas, con log) Cartas: veces ofrecida vs elegida
with log as (
  select e
  from public.run_scores r, jsonb_array_elements(r.details->'log') e
  where r.mode = 'babel' and r.details ? 'log'
),
offered as (
  select o as card, count(*) as ofrecida
  from log, jsonb_array_elements_text(e->'offered') o
  where e->>'type' = 'pick'
  group by o
),
picked as (
  select e->>'id' as card, count(*) as elegida
  from log where e->>'type' = 'pick'
  group by 1
)
select o.card, o.ofrecida, coalesce(p.elegida, 0) as elegida,
       round(100.0 * coalesce(p.elegida, 0) / o.ofrecida, 1) as pct_elegida
from offered o left join picked p using (card)
order by pct_elegida desc;

-- 7. (Partidas nuevas, con log) Tienda y eventos: qué se compra / elige
select e->>'type' as tipo, coalesce(e->>'item', e->>'id') as que,
       count(*) as veces, round(avg((e->>'price')::numeric), 1) as precio_medio
from public.run_scores r, jsonb_array_elements(r.details->'log') e
where r.mode = 'babel' and r.details ? 'log' and e->>'type' in ('buy', 'event', 'reroll')
group by 1, 2
order by 1, veces desc;
