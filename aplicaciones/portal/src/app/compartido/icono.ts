import {
  Activity,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Braces,
  Building2,
  CalendarDays,
  CircleCheck,
  CircleDashed,
  CircleDollarSign,
  Clock,
  CloudSun,
  CodeXml,
  Database,
  Dices,
  FlaskConical,
  Gauge,
  Globe,
  KeyRound,
  LayoutGrid,
  MapPin,
  Menu,
  Moon,
  Newspaper,
  Pause,
  Play,
  Rocket,
  Search,
  ShieldCheck,
  Sparkles,
  Sun,
  Terminal,
  TriangleAlert,
  Lightbulb,
  Megaphone,
  Hourglass,
  Trophy,
  X,
  Zap,
  type IconNode,
} from 'lucide';
import { Component, computed, input } from '@angular/core';

/**
 * Iconos de Lucide (licencia ISC, https://lucide.dev). Solo se importan los usados: el resto
 * del paquete se descarta al compilar. Los nombres son propios (español) para no atar las
 * plantillas al proveedor del conjunto.
 */
const iconos = {
  reloj: Clock,
  calendario: CalendarDays,
  divisas: CircleDollarSign,
  nube: CloudSun,
  periodico: Newspaper,
  trofeo: Trophy,
  dado: Dices,
  estrella: Sparkles,
  escudo: ShieldCheck,
  rayo: Zap,
  codigo: CodeXml,
  llave: KeyRound,
  modulos: LayoutGrid,
  diagonal: ArrowUpRight,
  izquierda: ArrowLeft,
  derecha: ArrowRight,
  menu: Menu,
  cerrar: X,
  sol: Sun,
  luna: Moon,
  base: Database,
  libro: BookOpen,
  terminal: Terminal,
  pulso: Activity,
  pausa: Pause,
  reproducir: Play,
  llaves: Braces,
  globo: Globe,
  probeta: FlaskConical,
  correcto: CircleCheck,
  pendiente: CircleDashed,
  medidor: Gauge,
  cohete: Rocket,
  buscar: Search,
  marcador: MapPin,
  edificio: Building2,
  advertencia: TriangleAlert,
  idea: Lightbulb,
  megafono: Megaphone,
  espera: Hourglass,
  // Lucide no trae pelota de béisbol: contorno y dos costuras, con el mismo trazo del conjunto.
  beisbol: [
    ['circle', { cx: '12', cy: '12', r: '10' }],
    ['path', { d: 'M5.5 4.5c4 4 4 11 0 15' }],
    ['path', { d: 'M18.5 4.5c-4 4-4 11 0 15' }],
  ],
} satisfies Record<string, IconNode>;

/**
 * Iconos que solo usan áreas de carga diferida (p. ej. /admin). Sus trazados se
 * registran desde esa área con `registrarIconos`, así no engordan el bundle inicial.
 */
export type NombreIconoDiferido = 'prohibido' | 'marca' | 'ojo' | 'lista' | 'salir' | 'lapiz' | 'mas' | 'recargar' | 'registro' | 'enviar' | 'ajustes' | 'papelera' | 'alerta' | 'radar';
export type NombreIcono = keyof typeof iconos | NombreIconoDiferido;

const diferidos: Partial<Record<NombreIconoDiferido, IconNode>> = {};
export function registrarIconos(extra: Record<NombreIconoDiferido, IconNode>): void {
  Object.assign(diferidos, extra);
}

/** Icono por servicio del catálogo. */
export const iconoDeServicio: Record<string, NombreIcono> = {
  hora: 'reloj',
  efemerides: 'calendario',
  divisas: 'divisas',
  tiempo: 'nube',
  noticias: 'periodico',
  deportes: 'trofeo',
  marcadores: 'trofeo',
  'beisbol-cubano': 'beisbol',
  'noticias-deportes': 'megafono',
  apagones: 'rayo',
  paises: 'globo',
  ciudades: 'edificio',
  'codigos-postales': 'marcador',
  bolita: 'dado',
  horoscopo: 'estrella',
};

@Component({
  selector: 'mh-icono',
  host: { class: 'inline-flex shrink-0', 'aria-hidden': 'true' },
  template: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" [attr.stroke-width]="grosor()" [attr.width]="tamano()" [attr.height]="tamano()">
    @for (n of nodos(); track $index) {
      @switch (n[0]) {
        @case ('path') { <path [attr.d]="n[1]['d']" /> }
        @case ('circle') { <circle [attr.cx]="n[1]['cx']" [attr.cy]="n[1]['cy']" [attr.r]="n[1]['r']" /> }
        @case ('rect') { <rect [attr.x]="n[1]['x']" [attr.y]="n[1]['y']" [attr.width]="n[1]['width']" [attr.height]="n[1]['height']" [attr.rx]="n[1]['rx']" [attr.ry]="n[1]['ry']" /> }
        @case ('line') { <line [attr.x1]="n[1]['x1']" [attr.y1]="n[1]['y1']" [attr.x2]="n[1]['x2']" [attr.y2]="n[1]['y2']" /> }
        @case ('polyline') { <polyline [attr.points]="n[1]['points']" /> }
        @case ('ellipse') { <ellipse [attr.cx]="n[1]['cx']" [attr.cy]="n[1]['cy']" [attr.rx]="n[1]['rx']" [attr.ry]="n[1]['ry']" /> }
        @case ('polygon') { <polygon [attr.points]="n[1]['points']" /> }
      }
    }
  </svg>`,
})
export class Icono {
  readonly nombre = input.required<NombreIcono>();
  readonly tamano = input(20);
  readonly grosor = input(1.75);
  protected readonly nodos = computed((): IconNode => (iconos as Record<string, IconNode>)[this.nombre()] ?? diferidos[this.nombre() as NombreIconoDiferido] ?? []);
}
