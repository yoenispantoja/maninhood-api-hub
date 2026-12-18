let carga: Promise<void> | undefined;

/** Carga una sola vez el mismo bundle de widgets que usan los integradores. */
export function cargarWidgets(): Promise<void> {
  carga ??= new Promise<void>((resolver, rechazar) => {
    const script = document.createElement('script');
    script.src = '/widgets/v1.js';
    script.onload = () => resolver();
    script.onerror = () => rechazar(new Error('No se pudo cargar /widgets/v1.js'));
    document.head.append(script);
  });
  return carga;
}
