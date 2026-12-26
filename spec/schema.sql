-- ViralReality OS · modelo de datos del primer prototipo (PostgreSQL 16)
-- Tres esquemas = tres niveles de secreto:
--   cuenta  datos personales, borrables. Nunca se copian a eventos.
--   juego   lo que el servidor puede proyectar a jugadores, siempre filtrado por audiencia.
--   verdad  hechos reales del universo. Solo el rol vr_verdad los lee.
begin;

do $$ begin
  if not exists (select from pg_roles where rolname='vr_juego')   then create role vr_juego nologin;   end if;
  if not exists (select from pg_roles where rolname='vr_verdad')  then create role vr_verdad nologin;  end if;
  if not exists (select from pg_roles where rolname='vr_agentes') then create role vr_agentes nologin; end if;
  if not exists (select from pg_roles where rolname='vr_cuenta')  then create role vr_cuenta nologin;  end if;
end $$;

create schema cuenta; create schema juego; create schema verdad;

-- ───────────── cuenta ─────────────
create table cuenta.usuario (
  id uuid primary key default gen_random_uuid(),
  correo text unique,
  declaro_mayoria timestamptz,                                 -- declaración propia; la beta exigirá verificación
  nacimiento_verificado boolean not null default false,
  estado text not null default 'activo' check (estado in ('activo','suspendido','borrado')),
  creado timestamptz not null default now()
);
create table cuenta.sesion (                                    -- se guarda la huella, nunca el valor
  huella text primary key, usuario_id uuid not null references cuenta.usuario, expira timestamptz not null
);
create table cuenta.consentimiento (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references cuenta.usuario,
  tipo text not null check (tipo in ('imagen_propia','voz_propia','produccion_audiovisual','agente_desconectado')),
  alcance jsonb not null default '{}',
  texto_version text not null,
  otorgado timestamptz not null default now(),
  revocado timestamptz
);

-- ───────────── juego: mundo y personajes ─────────────
create table juego.lugar (
  id text primary key, nombre text not null, privado boolean not null default false
);
create table juego.profesion (
  id text primary key, nombre text not null, disciplina text   -- null = sin análisis propio
);
create table juego.personaje (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid references cuenta.usuario,                   -- null = personaje secundario
  nombre text not null,
  edad_ficticia int not null check (edad_ficticia between 18 and 99),
  profesion_id text not null references juego.profesion,
  ficha jsonb not null default '{}',
  rasgos jsonb not null default '{}',                          -- lo observable: calzado, fibra, gremio
  retrato text not null check (retrato ~ '^P[0-9]{3}$'),      -- apariencia del elenco; de ella salen calzado y fibra
  lugar_id text not null references juego.lugar,
  reputacion int not null default 0,
  creado timestamptz not null default now()
);
create unique index un_personaje_vivo_por_usuario on juego.personaje(usuario_id) where usuario_id is not null;

-- ───────────── juego: registro de acontecimientos ─────────────
-- Solo anexar. Contiene ids y datos estructurados, nunca texto libre ni datos personales:
-- el texto libre vive en juego.texto (borrable) y aquí queda su huella.
create table juego.evento (
  seq bigint primary key,                                      -- lo asigna el disparador, dentro del bloqueo
  id uuid not null unique default gen_random_uuid(),
  tipo text not null, version int not null default 1,
  ocurrido timestamptz not null default now(),
  tick_virtual bigint not null,
  actor_id uuid references juego.personaje,
  lugar_id text references juego.lugar,
  caso_id uuid,
  causa_id uuid references juego.evento(id),
  audiencia text not null check (audiencia in ('publica','lugar','equipo','personajes','sistema')),
  datos jsonb not null default '{}',
  hash_previo text not null, hash text not null
);
create table juego.comando (                                   -- respuesta guardada: repetir no duplica
  id uuid not null, personaje_id uuid not null references juego.personaje,
  resultado jsonb, recibido timestamptz not null default now(),
  primary key (personaje_id, id)
);
create table juego.evento_testigo (                            -- quién lo percibió de verdad
  evento_id uuid not null references juego.evento(id),
  personaje_id uuid not null references juego.personaje,
  primary key (evento_id, personaje_id)
);
create table juego.texto (
  id uuid primary key default gen_random_uuid(),
  autor_id uuid references juego.personaje, contenido text, huella text not null,
  moderacion text not null default 'pendiente' check (moderacion in ('pendiente','ok','retenido','borrado')),
  creado timestamptz not null default now()
);

create function juego.encadenar() returns trigger language plpgsql as $$
begin
  perform pg_advisory_xact_lock(7201);                         -- una cadena, un orden
  -- seq se asigna aquí y no con identity: identity reparte números antes del bloqueo y desordena la cadena.
  select seq + 1, hash into new.seq, new.hash_previo from juego.evento order by seq desc limit 1;
  new.seq := coalesce(new.seq, 1);
  new.hash_previo := coalesce(new.hash_previo, 'genesis');
  new.hash := encode(sha256(convert_to(concat_ws('|', new.hash_previo, new.seq, new.id, new.tipo, new.version,
    extract(epoch from new.ocurrido), new.tick_virtual, new.actor_id, new.lugar_id, new.caso_id,
    new.causa_id, new.audiencia, new.datos::text), 'UTF8')), 'hex');
  return new;
end $$;
create trigger evento_encadenar before insert on juego.evento for each row execute function juego.encadenar();

create function juego.solo_anexar() returns trigger language plpgsql as $$
begin raise exception 'VR_SOLO_ANEXAR: % no admite %', tg_table_name, tg_op; end $$;
create trigger evento_inmutable before update or delete or truncate on juego.evento
  for each statement execute function juego.solo_anexar();

-- ───────────── juego: expedientes y equipos ─────────────
create table juego.caso (
  id uuid primary key default gen_random_uuid(),
  codigo text not null unique, categoria text not null,
  lugar_id text not null references juego.lugar,
  tick_apertura bigint not null,
  dificultad int not null check (dificultad between 1 and 5),  -- depende solo de la categoría: no delata encubrimientos
  estado text not null default 'convocatoria' check (estado in
    ('convocatoria','activo','acusacion','juicio','cerrado_condena','cerrado_absolucion','frio')),
  activado timestamptz, proxima_evaluacion timestamptz
);
alter table juego.evento add foreign key (caso_id) references juego.caso;
create unique index personaje_nombre on juego.personaje (lower(nombre));   -- nadie puede hacerse pasar por otro
create unique index personaje_por_usuario on juego.personaje (usuario_id);
create index evento_por_caso on juego.evento(caso_id, seq);
create table juego.plaza (
  id uuid primary key default gen_random_uuid(),
  caso_id uuid not null references juego.caso,
  profesion_id text not null references juego.profesion,
  obligatoria boolean not null default true,
  ocupante_id uuid references juego.personaje, ocupada timestamptz
);
create unique index una_plaza_por_personaje_y_caso on juego.plaza(caso_id, ocupante_id) where ocupante_id is not null;

create table juego.evidencia (                                 -- rastro ya descubierto por alguien
  id uuid primary key default gen_random_uuid(),
  caso_id uuid not null references juego.caso,
  rastro_ref uuid not null, disciplina text not null,
  descubierta_por uuid not null references juego.personaje,
  analizada_por uuid references juego.personaje,
  lectura jsonb,                                               -- lo que el análisis permite afirmar
  compartida boolean not null default false,                   -- el especialista decide compartir
  unique (caso_id, rastro_ref, descubierta_por)
);
create table juego.testimonio (
  id uuid primary key default gen_random_uuid(),
  caso_id uuid not null references juego.caso, declarante_id uuid not null references juego.personaje,
  afirmacion jsonb not null, texto_id uuid references juego.texto
);
create table juego.hipotesis (
  id uuid primary key default gen_random_uuid(),
  caso_id uuid not null references juego.caso, autor_id uuid not null references juego.personaje,
  enunciado jsonb not null, estado text not null default 'abierta' check (estado in ('abierta','sostenida','descartada'))
);
create table juego.hipotesis_evidencia (
  hipotesis_id uuid references juego.hipotesis, evidencia_id uuid references juego.evidencia,
  relacion text not null check (relacion in ('apoya','contradice')), primary key (hipotesis_id, evidencia_id)
);
create table juego.evaluacion_72h (
  id uuid primary key default gen_random_uuid(),
  caso_id uuid not null references juego.caso, periodo int not null,
  puntuacion jsonb not null, medidas jsonb not null default '[]', hecha timestamptz not null default now(),
  unique (caso_id, periodo)                                    -- un reinicio no evalúa dos veces
);
create table juego.acusacion (
  id uuid primary key default gen_random_uuid(),
  caso_id uuid not null references juego.caso, acusado_id uuid not null references juego.personaje,
  fiscal_id uuid not null references juego.personaje, evidencias uuid[] not null check (cardinality(evidencias) >= 1),
  resultado text check (resultado in ('condena','absolucion')), resuelta timestamptz
);
create unique index una_acusacion_viva on juego.acusacion(caso_id) where resultado is null;
create table juego.voto_jurado (
  acusacion_id uuid references juego.acusacion, jurado_id uuid references juego.personaje,
  voto text check (voto in ('condena','absolucion')),          -- null = convocado, aún sin votar
  convocado timestamptz not null default now(),
  primary key (acusacion_id, jurado_id)
);

-- ───────────── juego: gasto de IA ─────────────
create table juego.ia_presupuesto (
  ambito text primary key, limite_microusd bigint not null check (limite_microusd >= 0),
  reservado_microusd bigint not null default 0 check (reservado_microusd >= 0),
  constraint tope check (reservado_microusd <= limite_microusd)
);
create table juego.ia_llamada (
  id uuid primary key default gen_random_uuid(), agente text not null, ambito text not null references juego.ia_presupuesto,
  modelo text not null, tokens_entrada int, tokens_salida int, costo_microusd bigint, creado timestamptz not null default now()
);

-- ───────────── verdad ─────────────
create table verdad.rol_secreto (
  personaje_id uuid primary key references juego.personaje, rol text not null check (rol in ('antagonista')),
  cautela int not null default 10 check (cautela >= 0)
);
create table verdad.oferta (                                    -- papel secreto ofrecido en privado
  personaje_id uuid primary key references juego.personaje, creada timestamptz not null, vence timestamptz not null,
  aceptada boolean
);
create table verdad.incidente (
  id uuid primary key default gen_random_uuid(),
  autor_id uuid not null references juego.personaje, caso_id uuid unique references juego.caso,
  categoria text not null, decisiones jsonb not null, reglas_version text not null,
  semilla text not null, compromiso text not null,             -- sha256 de semilla y entrada; se publica al abrir
  comando_id uuid not null, descubrir_en timestamptz not null, desclasificado timestamptz,
  unique (autor_id, comando_id),
  ocurrido timestamptz not null default now()
);
create table verdad.rastro (
  id uuid primary key default gen_random_uuid(),
  incidente_id uuid not null references verdad.incidente,
  tipo text not null, disciplina text not null, lugar_id text not null references juego.lugar,
  hecho jsonb not null, calidad int not null check (calidad between 0 and 100),
  encubierto boolean not null default false
);
create trigger incidente_inmutable before delete or truncate on verdad.incidente
  for each statement execute function juego.solo_anexar();

-- El caso solo se activa con todas las plazas obligatorias cubiertas.
create function juego.ocupar_plaza(p_plaza uuid, p_personaje uuid,
  p_ahora timestamptz default now(), p_periodo interval default '72 hours') returns text  -- null | ocupada | activado
language plpgsql security definer set search_path = '' as $$
declare v_caso uuid; v_prof text;
begin
  select caso_id, profesion_id into v_caso, v_prof from juego.plaza where id = p_plaza;
  perform 1 from juego.caso where id = v_caso for no key update;  -- serializa plazas; no choca con las FK de eventos
  if not exists (select from juego.personaje where id = p_personaje and profesion_id = v_prof) then
    raise exception 'VR_PROFESION_NO_VALIDA';
  end if;
  update juego.plaza set ocupante_id = p_personaje, ocupada = p_ahora where id = p_plaza and ocupante_id is null;
  if not found then return null; end if;
  update juego.caso set estado='activo', activado=p_ahora, proxima_evaluacion=p_ahora+p_periodo
   where id = v_caso and estado in ('convocatoria','frio')
     and not exists (select from juego.plaza where caso_id=v_caso and obligatoria and ocupante_id is null);
  return case when found then 'activado' else 'ocupada' end;
end $$;

-- El motor de verdad abre el expediente sin poder escribir en las tablas del juego.
create sequence juego.caso_numero;
create function juego.abrir_caso(p_categoria text, p_lugar text, p_tick bigint, p_dificultad int, p_plazas text[])
returns table (caso_id uuid, codigo text) language plpgsql security definer set search_path = '' as $$
begin
  insert into juego.caso as c (codigo, categoria, lugar_id, tick_apertura, dificultad)
   values ('VR-' || lpad(nextval('juego.caso_numero')::text, 4, '0'), p_categoria, p_lugar, p_tick, p_dificultad)
   returning c.id, c.codigo into caso_id, codigo;
  insert into juego.plaza (caso_id, profesion_id) select abrir_caso.caso_id, unnest(p_plazas);
  return next;
end $$;

-- Reserva atómica: o cabe en el tope o no hay llamada.
create function juego.ia_reservar(p_ambito text, p_monto bigint) returns boolean
language sql security definer set search_path = '' as $$
  with r as (update juego.ia_presupuesto set reservado_microusd = reservado_microusd + p_monto
   where ambito = p_ambito and p_monto > 0 and reservado_microusd + p_monto <= limite_microusd returning 1)
  select exists (select from r);
$$;

-- Única vía por la que un agente de IA ve el mundo: eventos públicos.
create view juego.contexto_agentes as
  select seq, tipo, tick_virtual, actor_id, lugar_id, caso_id, datos from juego.evento where audiencia = 'publica';

-- ───────────── permisos: denegar por defecto ─────────────
revoke all on schema cuenta, juego, verdad from public;
grant usage on schema cuenta to vr_cuenta;
grant select, insert on cuenta.usuario, cuenta.sesion to vr_cuenta;
grant update (expira) on cuenta.sesion to vr_cuenta;
revoke all on all functions in schema juego from public;
grant usage on schema juego to vr_juego, vr_verdad, vr_agentes;
grant usage on schema verdad to vr_verdad;
grant select, insert, update on all tables in schema juego to vr_juego;
revoke update on juego.evento, juego.evento_testigo from vr_juego;
grant select, insert on juego.evento to vr_verdad;
grant select on juego.lugar, juego.personaje, juego.caso to vr_verdad;
grant select, insert on all tables in schema verdad to vr_verdad;
grant update (cautela) on verdad.rol_secreto to vr_verdad;
grant update (aceptada, creada, vence) on verdad.oferta to vr_verdad;
grant update (caso_id, desclasificado) on verdad.incidente to vr_verdad;  -- autor, semilla y decisiones son inmutables
grant execute on function juego.ocupar_plaza, juego.ia_reservar, juego.encadenar to vr_juego;
grant execute on function juego.encadenar, juego.abrir_caso to vr_verdad;
grant select on juego.contexto_agentes to vr_agentes;
commit;
