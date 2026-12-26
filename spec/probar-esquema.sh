#!/usr/bin/env bash
# Comprueba las invariantes del modelo de datos en una base desechable.
# Uso: PGHOST=… PGUSER=… ./spec/probar-esquema.sh   (necesita permiso para crear bases y roles)
set -euo pipefail
cd "$(dirname "$0")"
DB="vr_prueba_$$"; createdb "$DB"; trap 'dropdb --force "$DB"' EXIT
Q() { psql -XqAt -v ON_ERROR_STOP=1 -d "$DB" -c "$1"; }
n=0; mal=0
ok()  { n=$((n+1)); if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "MAL  $1 (esperado '$2', obtenido '$3')"; mal=1; fi; }
no()  { n=$((n+1)); local s; if s=$(Q "$2" 2>&1); then echo "MAL  $1 (se permitió)"; mal=1
        elif [[ "$s" == *"$3"* ]]; then echo "ok   $1"; else echo "MAL  $1 (otro error: $s)"; mal=1; fi; }
psql -Xq -v ON_ERROR_STOP=1 -d "$DB" -f schema.sql
Q "insert into juego.lugar values ('plaza','Plaza Central',false),('museo','Museo',false);
insert into juego.profesion values ('detective','Detective','presencia'),('forense','Forense','materia'),('ciudadano','Ciudadano',null);
insert into cuenta.usuario(id) select ('00000000-0000-0000-0000-00000000000'||g)::uuid from generate_series(1,4) g;
insert into juego.personaje(id,usuario_id,nombre,edad_ficticia,profesion_id,lugar_id,retrato)
 select ('10000000-0000-0000-0000-00000000000'||g)::uuid,('00000000-0000-0000-0000-00000000000'||g)::uuid,'P'||g,30,
 (array['detective','detective','forense','ciudadano'])[g],'plaza','P00'||g from generate_series(1,4) g;
insert into juego.caso(id,codigo,categoria,lugar_id,tick_apertura,dificultad) values ('20000000-0000-0000-0000-000000000001','VR-1','sustraccion','museo',1,2);
insert into juego.plaza(id,caso_id,profesion_id) values ('30000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','detective'),('30000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000001','forense');
insert into verdad.incidente(autor_id,caso_id,categoria,decisiones,reglas_version,semilla,compromiso,comando_id,descubrir_en) values ('10000000-0000-0000-0000-000000000004','20000000-0000-0000-0000-000000000001','sustraccion','{}','1','s','c',gen_random_uuid(),now());
insert into juego.ia_presupuesto values ('dia',1000,0);"
EV="insert into juego.evento(tipo,tick_virtual,audiencia,datos,hash_previo,hash)"

Q "set role vr_juego; $EV values ('a',1,'publica','{\"x\":1}','falso','falso'),('b',2,'sistema','{\"s\":1}','','')"
ok "el servidor ignora un hash falso y encadena" t "$(Q "select a.hash=b.hash_previo and a.hash<>'falso' and a.hash_previo='genesis' from juego.evento a, juego.evento b where a.tipo='a' and b.tipo='b'")"
no "el rol de juego no puede editar un evento"  "set role vr_juego; update juego.evento set tipo='z'" "permission denied"
no "ni el dueño puede editar un evento"         "update juego.evento set tipo='z'" VR_SOLO_ANEXAR
no "ni el dueño puede borrar eventos"           "delete from juego.evento" VR_SOLO_ANEXAR
no "ni vaciar la tabla"                         "truncate juego.evento cascade" VR_SOLO_ANEXAR
no "el rol de juego no lee la verdad"           "set role vr_juego; select autor_id from verdad.incidente" "permission denied"
no "los agentes de IA no leen la verdad"        "set role vr_agentes; select * from verdad.incidente" "permission denied"
no "los agentes de IA no leen eventos directos" "set role vr_agentes; select * from juego.evento" "permission denied"
no "los agentes de IA no leen cuentas"          "set role vr_agentes; select * from cuenta.usuario" "permission denied"
no "el rol de juego no lee cuentas"             "set role vr_juego; select * from cuenta.usuario" "permission denied"
ok "los agentes solo ven eventos públicos" a    "$(Q "set role vr_agentes; select string_agg(tipo,',') from juego.contexto_agentes")"
ok "el rol de verdad sí lee al autor" 1         "$(Q "set role vr_verdad; select count(*) from verdad.incidente")"
no "un comando repetido no se registra dos veces" "insert into juego.comando(id,personaje_id) select '40000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001' from generate_series(1,2)" comando_pkey
no "ni el motor de verdad cambia al autor" "set role vr_verdad; update verdad.incidente set autor_id=autor_id" "permission denied"
no "ni altera un rastro ya generado" "set role vr_verdad; update verdad.rastro set calidad=1" "permission denied"
no "no hay personajes menores de edad" "update juego.personaje set edad_ficticia=17" edad_ficticia_check
no "una profesión ajena no ocupa la plaza" "set role vr_juego; select juego.ocupar_plaza('30000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000004')" VR_PROFESION

# Dos detectives a la vez por la misma plaza
P="set role vr_juego; select juego.ocupar_plaza('30000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-00000000000"
t=$(mktemp -d); Q "${P}1')" >"$t/1" & Q "${P}2')" >"$t/2" & wait
ok "de dos solicitudes simultáneas gana una" "ocupada" "$(sort "$t/1" "$t/2" | xargs)"; rm -r "$t"
ok "con una plaza libre el caso no empieza" convocatoria "$(Q "select estado from juego.caso")"
Q "set role vr_juego; select juego.ocupar_plaza('30000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000003')" >/dev/null
ok "con el equipo completo empieza y agenda 72 h" "activo|t" "$(Q "select estado, proxima_evaluacion-activado = interval '72 hours' from juego.caso")"
Q "insert into juego.evaluacion_72h(caso_id,periodo,puntuacion) select id,1,'{}' from juego.caso"
no "un periodo se evalúa una sola vez" "insert into juego.evaluacion_72h(caso_id,periodo,puntuacion) select id,1,'{}' from juego.caso" evaluacion_72h_caso_id_periodo_key

# 20 reservas simultáneas de 100 contra un tope de 1000
seq 20 | xargs -P 10 -I{} psql -XqAt -d "$DB" -c "set role vr_juego; select juego.ia_reservar('dia',100)" >/dev/null
ok "el gasto de IA nunca supera el tope" 1000 "$(Q "select reservado_microusd from juego.ia_presupuesto")"
no "una reserva negativa no libera cupo" "do \$\$ begin if not juego.ia_reservar('dia',-500) then raise 'RECHAZADA'; end if; end \$\$" RECHAZADA

# 100 inserciones simultáneas: la cadena no se bifurca
seq 100 | xargs -P 10 -I{} psql -Xq -d "$DB" -c "$EV values ('t',{},'sistema','{}','','')"
ok "la cadena sigue íntegra con concurrencia" "102|0" "$(Q "select count(*), count(*) filter (where hash_previo is distinct from ant and seq>1) from (select seq,hash_previo,lag(hash) over (order by seq) ant from juego.evento) x where true")"
echo "$n comprobaciones"; exit $mal
