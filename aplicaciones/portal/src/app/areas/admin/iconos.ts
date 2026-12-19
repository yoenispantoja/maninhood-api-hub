import { Ban, Check, Eye, ListChecks, LogOut, Pencil, Plus, Radar, RefreshCw, ScrollText, Send, SlidersHorizontal, Trash2, TriangleAlert } from 'lucide';
import { registrarIconos } from '../../compartido/icono';

// Iconos exclusivos del panel: se cargan con él (chunk diferido), no en el bundle inicial.
registrarIconos({
  prohibido: Ban,
  marca: Check,
  ojo: Eye,
  lista: ListChecks,
  salir: LogOut,
  lapiz: Pencil,
  mas: Plus,
  recargar: RefreshCw,
  registro: ScrollText,
  enviar: Send,
  ajustes: SlidersHorizontal,
  papelera: Trash2,
  alerta: TriangleAlert,
  radar: Radar,
});
