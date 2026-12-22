import { consultar, type Respuesta } from '../nucleo/cliente.js';
import { ErrorConfiguracion, leerConfiguracion, tipos, type Configuracion } from '../nucleo/configuracion.js';
import { estilos } from './estilos.js';
import { cintillo } from './render-cintillo.js';
import { cuerpoWidget } from './render-servicios.js';
import { enlaceSeguro, horaConDesplazamiento, nodo } from './render.js';

const PAGINA_FUENTES = 'https://maninhood-api-hub.pages.dev/fuentes';

/**
 * <mh-hub-widget>: componente nativo con Shadow DOM (08-WIDGETS).
 * Ciclo de vida austero: consulta solo cuando es visible, pausa los
 * temporizadores si la pestaña se oculta o sale del viewport, respeta
 * Retry-After, se detiene ante 401/403 y limpia todo al desconectarse (T18/T19).
 */
export class MhHubWidget extends HTMLElement {
  /** Angular, React y Vue pueden insertar la etiqueta antes de ponerle los atributos: hay que atender los que lleguen después. */
  static readonly observedAttributes = ['tipo', 'clave-publica', 'color', 'tema', 'distribucion', 'ancho', 'actualizacion', 'mostrar-titulo', ...new Set(Object.values(tipos).flatMap((t) => Object.keys(t.filtros)))];

  private readonly raiz = this.attachShadow({ mode: 'open' });
  private configuracion: Configuracion | null = null;
  private respuesta: Respuesta | null = null;
  private observador: IntersectionObserver | null = null;
  private medidor: ResizeObserver | null = null;
  private temporizador: ReturnType<typeof setTimeout> | undefined;
  private tic: ReturnType<typeof setInterval> | undefined;
  private visible = false;
  private detenido = false;
  private proximaConsulta = 0;
  private avisoActual = '';
  private reinicioPendiente = false;

  private readonly alCambiarVisibilidad = () => this.reanudarOPausar();

  connectedCallback(): void {
    this.detenido = false;
    try {
      this.configuracion = leerConfiguracion(this);
    } catch (error) {
      this.detenido = true;
      this.pintarEstado(error instanceof ErrorConfiguracion ? error.message : 'Configuración no válida.');
      return;
    }
    this.style.maxWidth = this.configuracion.ancho;
    this.style.setProperty('--mh-color', this.configuracion.color);
    this.pintarEstado('Cargando…');
    document.addEventListener('visibilitychange', this.alCambiarVisibilidad);
    if ('IntersectionObserver' in window) {
      this.observador = new IntersectionObserver((entradas) => {
        this.visible = entradas.some((e) => e.isIntersecting);
        this.reanudarOPausar();
      });
      this.observador.observe(this);
    } else {
      this.visible = true;
      this.reanudarOPausar();
    }
  }

  attributeChangedCallback(_nombre: string, anterior: string | null, nuevo: string | null): void {
    if (!this.isConnected || anterior === nuevo || this.reinicioPendiente) return;
    // Varios atributos seguidos provocan un solo reinicio.
    this.reinicioPendiente = true;
    queueMicrotask(() => {
      this.reinicioPendiente = false;
      if (!this.isConnected) return;
      this.disconnectedCallback();
      this.configuracion = null;
      this.respuesta = null;
      this.visible = false;
      this.proximaConsulta = 0;
      this.connectedCallback();
    });
  }

  disconnectedCallback(): void {
    this.detenido = true;
    this.observador?.disconnect();
    this.observador = null;
    this.medidor?.disconnect();
    document.removeEventListener('visibilitychange', this.alCambiarVisibilidad);
    this.pausar();
  }

  private get activo(): boolean {
    return this.visible && !document.hidden && !this.detenido;
  }

  private reanudarOPausar(): void {
    if (!this.activo) return this.pausar();
    const espera = Math.max(0, this.proximaConsulta - Date.now());
    this.programar(espera);
    if (this.configuracion?.tipo === 'hora' && this.respuesta && !this.tic) {
      this.tic = setInterval(() => this.ticReloj(), 1000);
    }
  }

  private ticReloj(): void {
    const ahora = Date.now();
    for (const hora of this.raiz.querySelectorAll<HTMLElement>('[data-desplazamiento]')) hora.textContent = horaConDesplazamiento(ahora, hora.dataset['desplazamiento'] ?? '');
  }

  private pausar(): void {
    clearTimeout(this.temporizador);
    clearInterval(this.tic);
    this.temporizador = undefined;
    this.tic = undefined;
  }

  private programar(ms: number): void {
    clearTimeout(this.temporizador);
    this.temporizador = setTimeout(() => void this.cargar(), ms);
  }

  private async cargar(): Promise<void> {
    const c = this.configuracion;
    if (!c || !this.activo) return;
    const resultado = await consultar(c.clavePublica, tipos[c.tipo].ruta, c.filtros);
    // La configuración pudo cambiar mientras llegaba la respuesta: esa respuesta ya no sirve.
    if (this.detenido || c !== this.configuracion) return;
    let siguiente = c.intervaloSegundos;
    this.avisoActual = '';
    if (resultado.tipo === 'ok') {
      this.respuesta = resultado.respuesta;
    } else if (resultado.estado === 401 || resultado.estado === 403) {
      // Sin autorización no se muestra nada guardado y no se vuelve a intentar.
      this.respuesta = null;
      this.detenido = true;
      this.pausar();
      this.pintarEstado('Este widget no está autorizado en este sitio.');
      return;
    } else {
      if (resultado.estado === 429) siguiente = Math.max(resultado.reintentarEn ?? 60, 60);
      const vigente = this.respuesta && Date.parse(this.respuesta.metadatos.fechaCaducidad) > Date.now();
      if (!vigente) this.respuesta = null;
      this.avisoActual = this.respuesta ? 'No se pudo actualizar; se muestran los últimos datos válidos.' : '';
    }
    this.proximaConsulta = Date.now() + siguiente * 1000;
    if (this.respuesta) this.pintar();
    else this.pintarEstado('Datos no disponibles por ahora.');
    this.reanudarOPausar();
  }

  private caja(): HTMLDivElement {
    const c = this.configuracion;
    const caja = nodo('div', undefined, `caja ${c?.tema ?? 'claro'} ${c?.distribucion ?? 'tarjeta'} ${c?.tipo ?? ''}`);
    caja.setAttribute('role', 'region');
    const titulo = c ? (tipos[c.tipo].tituloDe?.(c.filtros) ?? tipos[c.tipo].titulo) : 'Widget de ManinHood API Hub';
    caja.setAttribute('aria-label', titulo);
    if (c?.mostrarTitulo) caja.append(nodo('h2', titulo));
    return caja;
  }

  private pintarEstado(mensaje: string): void {
    const caja = this.caja();
    const p = nodo('p', mensaje, 'estado');
    p.setAttribute('role', 'status');
    caja.append(p);
    this.medidor?.disconnect();
    this.raiz.replaceChildren(nodo('style', estilos), caja);
  }

  private pintar(): void {
    const c = this.configuracion;
    const r = this.respuesta;
    if (!c || !r) return;
    const caja = this.caja();
    const tira = c.distribucion === 'cintillo' && r.datos.length > 0 ? cintillo(c.tipo, r, Date.now()) : null;
    caja.append(tira ?? cuerpoWidget(c.tipo, r, Date.now()));
    const pie = nodo('footer');
    // Solo se avisa de lo que cambia cómo leer el dato: que esté atrasado o que no se haya podido renovar.
    const aviso = this.avisoActual || (r.metadatos.desactualizado ? 'Datos pendientes de actualizar.' : '');
    if (aviso) {
      const nota = nodo('span', aviso, 'aviso');
      nota.title = aviso; // en el cintillo solo se ve un símbolo
      pie.append(nota);
    }
    // Las licencias exigen atribución: un único enlace, que no se puede ocultar, lleva a la página con todas las fuentes.
    pie.append(enlaceSeguro('Fuentes', `${PAGINA_FUENTES}#${c.tipo}`));
    caja.append(pie);
    this.medidor?.disconnect();
    this.raiz.replaceChildren(nodo('style', estilos), caja);
    if (tira) this.animar(tira);
  }

  /** El cintillo solo se mueve si no cabe y el visitante no pidió menos movimiento; si no, es una fila desplazable. */
  private animar(cinta: HTMLElement): void {
    if (typeof ResizeObserver === 'undefined') return;
    const pista = cinta.firstElementChild as HTMLElement;
    const lista = pista.firstElementChild as HTMLElement;
    this.medidor = new ResizeObserver(() => {
      const desborda = lista.scrollWidth > cinta.clientWidth + 1;
      cinta.tabIndex = desborda ? 0 : -1;
      const anda = desborda && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      if (anda === pista.classList.contains('anda')) return;
      pista.classList.toggle('anda', anda);
      if (!anda) return pista.replaceChildren(lista);
      // La copia cierra el bucle sin salto; se oculta a lectores y al teclado.
      const copia = lista.cloneNode(true) as HTMLElement;
      copia.setAttribute('aria-hidden', 'true');
      for (const enlace of copia.querySelectorAll('a')) enlace.tabIndex = -1;
      pista.style.setProperty('--mh-duracion', `${Math.round(lista.scrollWidth / 45)}s`);
      pista.append(copia);
    });
    this.medidor.observe(cinta);
    this.medidor.observe(lista);
  }
}
