// Contratos entre motores del primer prototipo. Solo tipos: sin implementación.
// Regla: un motor habla con otro por estos comandos y eventos, nunca leyendo sus tablas.

export type Id = string;
export type Disciplina = 'presencia' | 'materia' | 'digital' | 'conducta' | 'registro';
export type Profesion =
  | 'ciudadano' | 'periodista' | 'comandante' | 'detective' | 'criminalista'
  | 'forense' | 'analista_digital' | 'psicologo' | 'fiscal' | 'juez';
/** Categorías abstractas: describen el efecto en la ficción, nunca un método. */
export type CategoriaIncidente = 'sustraccion' | 'sabotaje' | 'fraude' | 'desaparicion' | 'chantaje';
export type Audiencia = 'publica' | 'lugar' | 'equipo' | 'personajes' | 'sistema';
/** Lo que cualquiera puede observar en un personaje. El servidor lo asigna al crearlo. */
export type Rasgo = 'calzado' | 'fibra' | 'gremio';
export type Rasgos = Record<Rasgo, string>;
export type Veredicto = 'condena' | 'absolucion';

// ── Comandos: lo que un cliente pide. El servidor deduce el actor de la sesión.
export interface Comandos {
  'personaje.crear': { nombre: string; edadFicticia: number; profesion: Profesion; ficha: Record<string, unknown> };
  'mundo.mover': { lugarId: Id };
  'social.hablar': { texto: string; destinatarioId?: Id };
  'rol.responder': { aceptar: boolean };                                             // oferta privada
  'incidente.planear': { categoria: CategoriaIncidente; lugarId: Id; enfoque: Enfoque; encubrimiento: Encubrimiento[] };
  'equipo.solicitar': { plazaId: Id };
  'investigacion.examinar': { casoId: Id; lugarId: Id };
  'evidencia.analizar': { evidenciaId: Id };
  'evidencia.compartir': { evidenciaId: Id };
  'investigacion.preguntar': { casoId: Id; personajeId: Id; pregunta: Pregunta };
  'investigacion.declarar': { casoId: Id; afirmacion: Afirmacion };
  'hipotesis.formular': { casoId: Id; enunciado: Afirmacion };
  'hipotesis.vincular': { hipotesisId: Id; evidenciaId: Id; relacion: 'apoya' | 'contradice' };
  'hipotesis.cerrar': { hipotesisId: Id; estado: 'sostenida' | 'descartada' };   // comandante
  'justicia.acusar': { casoId: Id; acusadoId: Id; evidenciaIds: Id[] };
  'justicia.votar': { acusacionId: Id; voto: Veredicto };
  'justicia.confesar': { casoId: Id };                                           // autor, con el caso cerrado
  'cine.autorizar': { casoId: Id; permitir: boolean };
}
/** Cartas de decisión, no instrucciones: cada una cambia qué rastros quedan. */
export type Enfoque = 'rapido' | 'paciente' | 'con_complice';
export type Encubrimiento = 'coartada' | 'degradar_rastro' | 'desviar_sospecha';
export type Pregunta = 'donde_estabas' | 'a_quien_viste' | 'relacion_con' ;
export interface Afirmacion {
  sujetoId?: Id; predicado: 'estuvo_en' | 'vio_a' | 'poseyo' | 'se_relaciona_con' | 'es_responsable';
  objetoId?: Id; desdeTick?: number; hastaTick?: number;
  /** Lectura parcial: «alguien con este rasgo». Varios valores = lectura imprecisa, nunca falsa. */
  rasgo?: { cual: Rasgo; valores: string[] };
}

export interface Comando<K extends keyof Comandos = keyof Comandos> {
  comandoId: Id;            // idempotencia: repetirlo devuelve el mismo resultado
  tipo: K; version: 1; datos: Comandos[K];
}
/** Los rechazos son genéricos a propósito: un motivo detallado puede revelar un rol secreto. */
export type Rechazo = 'NO_PERMITIDO' | 'NO_DISPONIBLE' | 'DATOS_INVALIDOS' | 'LIMITE' | 'CONFLICTO';
/** El resultado no lleva seq: lo ocurrido se lee siempre por el canal de eventos. */
export type Resultado = { ok: true; id?: Id } | { ok: false; codigo: Rechazo };

// ── Eventos: lo que ocurrió. Los únicos datos que cruzan entre motores.
export interface Eventos {
  'personaje.creado': { personajeId: Id; profesion: Profesion };
  'mundo.movido': { desde: Id; hacia: Id };
  'social.dicho': { textoId: Id; huella: string };
  'incidente.descubierto': { casoId: Id; categoria: CategoriaIncidente; compromiso: string };
  'caso.abierto': { casoId: Id; codigo: string; dificultad: 1 | 2 | 3 | 4 | 5; plazas: Profesion[] };
  'equipo.plaza_ocupada': { casoId: Id; plazaId: Id };
  'caso.activado': { casoId: Id; proximaEvaluacion: string };
  'evidencia.descubierta': { casoId: Id; evidenciaId: Id; disciplina: Disciplina };
  'evidencia.analizada': { casoId: Id; evidenciaId: Id; lectura: Afirmacion; confianza: number };
  'evidencia.compartida': { casoId: Id; evidenciaId: Id; disciplina: Disciplina; lectura: Afirmacion; confianza: number };
  'investigacion.preguntado': { casoId: Id; personajeId: Id; pregunta: Pregunta };
  'testimonio.registrado': { casoId: Id; testimonioId: Id; declaranteId: Id; afirmacion: Afirmacion };
  'contradiccion.detectada': { casoId: Id; entre: [Id, Id] };
  'investigacion.evaluada': { casoId: Id; periodo: number; medidas: Medida[] };
  'hipotesis.formulada': { casoId: Id; hipotesisId: Id; enunciado: Afirmacion };
  'hipotesis.vinculada': { casoId: Id; hipotesisId: Id; evidenciaId: Id; relacion: 'apoya' | 'contradice' };
  'hipotesis.cerrada': { casoId: Id; hipotesisId: Id; estado: 'sostenida' | 'descartada' };
  'justicia.jurado_convocado': { casoId: Id; acusacionId: Id; acusadoId: Id; evidencias: { lectura: Afirmacion; confianza: number }[] };
  'justicia.acusado': { casoId: Id; acusacionId: Id; acusadoId: Id };
  'justicia.resuelto': { casoId: Id; acusacionId: Id; resultado: Veredicto };
  'verdad.desclasificada': { casoId: Id; autorId: Id; semilla: string; entrada: unknown; reglas: string };
  'noticia.publicada': { noticiaId: Id; eventosFuente: Id[]; ficcion: true };
}
export type Medida = 'abrir_plaza' | 'invitar_especialista' | 'sustituir_inactivo' | 'revisar_evidencia' | 'pasar_a_frio';

export interface Evento<K extends keyof Eventos = keyof Eventos> {
  seq: number; id: Id; tipo: K; version: 1; ocurrido: string; tickVirtual: number;
  actorId?: Id; lugarId?: Id; casoId?: Id; causaId?: Id; audiencia: Audiencia; datos: Eventos[K];
}

// ── Motores
export interface Motor {
  nombre: string;
  maneja: (keyof Comandos)[]; emite: (keyof Eventos)[]; escucha: (keyof Eventos)[];
}
export interface MotorVerdad {
  /** Único punto que convierte decisiones en rastros. Función pura: misma entrada y semilla, mismos rastros. */
  generarRastros(entrada: EntradaRastros, semilla: string): Omit<Rastro, 'id'>[];
  /** Devuelve lo que ESTE especialista puede leer en ESTE lugar, sin indicar qué queda por hallar. */
  examinar(casoId: Id, lugarId: Id, disciplina: Disciplina): Promise<Pick<Rastro, 'id' | 'disciplina'>[]>;
}
export interface EntradaRastros {
  decisiones: Omit<Comandos['incidente.planear'], 'lugarId'>; lugarId: Id; tick: number;
  autor: { id: Id; rasgos: Rasgos };
  otros: { id: Id; rasgos: Rasgos; tick: number }[];     // quienes de verdad pasaron por el lugar
}
export interface Rastro { id: Id; disciplina: Disciplina; lugarId: Id; hecho: Afirmacion; calidad: number }

// ── Agentes de IA: proponen; nunca escriben hechos.
export interface AgenteIA<E, S> {
  id: string; version: string; maxCostoMicroUsd: number;
  ejecutar(entrada: E): Promise<{ propuesta: S; usadosEventos: Id[]; costoMicroUsd: number } | { sinIA: S }>;
}

// ── Conectores externos: opcionales, apagados por defecto.
export interface PaqueteCine {
  version: 1; casoId: Id; titulo: string; ficcion: true;
  escenas: { eventos: Id[]; lugar: string; participantes: Id[]; resumen: string }[];
  consentimientos: { personajeId: Id; consentimientoId: Id }[];   // falta uno => no se exporta
}
export interface ConectorCine { exportar(p: PaqueteCine): Promise<{ referenciaExterna: string }> }
