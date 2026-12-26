// Las cuarenta apariencias del juego. Son personas ficticias generadas con IA: ver docs/13-ELENCO.md.
// `calzado` y `fibra` describen lo que se ve en cada imagen, porque en el juego son pistas. Si cambia la imagen, cambian aquí.
import type { Profesion } from '../spec/contratos.ts';

export interface Apariencia { id: string; nombre: string; edad: number; papel: string; oficio: Profesion; calzado: string; fibra: string }
const a = (id: string, nombre: string, edad: number, papel: string, oficio: Profesion, calzado: string, fibra: string): Apariencia => ({ id, nombre, edad, papel, oficio, calzado, fibra });
export const ELENCO: readonly Apariencia[] = [
  a('P001', 'Rafael Montes', 55, 'Comandante', 'comandante', 'formal', 'lana'),
  a('P002', 'Clara Valdés', 43, 'Subcomandante', 'comandante', 'tacón', 'lana'),
  a('P003', 'Gabriel Rojas', 46, 'Jefe de operaciones', 'comandante', 'botas', 'algodón'),
  a('P004', 'Elena Duarte', 39, 'Directora estratégica', 'comandante', 'tacón', 'lino'),
  a('P005', 'Adrián Cruz', 38, 'Detective de homicidios', 'detective', 'botas', 'cuero'),
  a('P006', 'Lucía Herrera', 29, 'Investigadora privada', 'detective', 'botas', 'lana'),
  a('P007', 'Samuel Ortega', 58, 'Detective veterano', 'detective', 'formal', 'algodón'),
  a('P008', 'Nadia Reyes', 34, 'Agente encubierta', 'detective', 'botas', 'algodón'),
  a('P009', 'Kenji Nakamura', 41, 'Investigador criminal', 'detective', 'formal', 'lana'),
  a('P010', 'Irene Salvatierra', 35, 'Detective de desaparecidos', 'detective', 'botas', 'algodón'),
  a('P011', 'Bruno Castillo', 42, 'Investigador de campo', 'detective', 'botas', 'algodón'),
  a('P012', 'Amara Peña', 31, 'Detective de inteligencia', 'detective', 'tacón', 'lana'),
  a('P013', 'Esteban Vidal', 52, 'Médico forense', 'criminalista', 'formal', 'algodón'),
  a('P014', 'Valeria Santos', 36, 'Científica forense', 'criminalista', 'formal', 'algodón'),
  a('P015', 'Tomás Beltrán', 44, 'Químico forense', 'criminalista', 'formal', 'algodón'),
  a('P016', 'Alma Serrano', 40, 'Antropóloga forense', 'criminalista', 'botas', 'lino'),
  a('P017', 'Diego Molina', 33, 'Experto en huellas', 'criminalista', 'formal', 'lana'),
  a('P018', 'Camila Méndez', 32, 'Especialista en ADN', 'criminalista', 'tacón', 'algodón'),
  a('P019', 'Hugo Ferrer', 49, 'Toxicólogo', 'criminalista', 'formal', 'lana'),
  a('P020', 'Maya Rosario', 27, 'Fotógrafa forense', 'periodista', 'botas', 'técnica'),
  a('P021', 'Nicolás Vega', 26, 'Programador experto', 'ciudadano', 'deportivas', 'algodón'),
  a('P022', 'Zoe Navarro', 30, 'Experta en ciberseguridad', 'ciudadano', 'botas', 'técnica'),
  a('P023', 'Mateo Solís', 34, 'Ingeniero de IA', 'ciudadano', 'formal', 'lana'),
  a('P024', 'Sara Aquino', 28, 'Operadora de drones', 'ciudadano', 'botas', 'algodón'),
  a('P025', 'Óscar León', 39, 'Analista digital', 'ciudadano', 'deportivas', 'algodón'),
  a('P026', 'Lina Park', 32, 'Experta en visión artificial', 'ciudadano', 'tacón', 'lino'),
  a('P027', 'Iván Torres', 43, 'Ingeniero de comunicaciones', 'ciudadano', 'botas', 'técnica'),
  a('P028', 'Eva Jiménez', 29, 'Científica de datos', 'ciudadano', 'deportivas', 'algodón'),
  a('P029', 'Andrés Fuentes', 50, 'Psicólogo criminal', 'ciudadano', 'formal', 'lana'),
  a('P030', 'Victoria Paz', 44, 'Psiquiatra', 'ciudadano', 'tacón', 'lino'),
  a('P031', 'Damián Soto', 37, 'Perfilador criminal', 'ciudadano', 'formal', 'lana'),
  a('P032', 'Alicia Rivera', 33, 'Analista conductual', 'ciudadano', 'formal', 'lino'),
  a('P033', 'Julián Campos', 56, 'Negociador', 'ciudadano', 'formal', 'lana'),
  a('P034', 'Renata Gil', 35, 'Criminóloga', 'ciudadano', 'formal', 'lino'),
  a('P035', 'Marco Álvarez', 37, 'Agente de operaciones especiales', 'ciudadano', 'botas', 'técnica'),
  a('P036', 'Isabel Mora', 31, 'Especialista en rescate', 'ciudadano', 'botas', 'técnica'),
  a('P037', 'Joel Rivas', 30, 'Paramédico', 'ciudadano', 'botas', 'técnica'),
  a('P038', 'Mariana Luz', 34, 'Periodista de investigación', 'periodista', 'botas', 'cuero'),
  a('P039', 'Daniel Vargas', 48, 'Fiscal', 'fiscal', 'formal', 'lana'),
  a('P040', 'Natalia Báez', 41, 'Abogada penalista', 'fiscal', 'tacón', 'lana'),
];
export const apariencia = (id: string | undefined) => ELENCO.find((x) => x.id === id);
