-- Términos de las 19 fuentes candidatas, revisados el 19/12/2026 (evidencia en
-- documentacion/fuentes/noticias-terminos.md). No es asesoría jurídica ni permiso:
-- es lo que dicen las páginas legales de cada medio y una recomendación prudente.
-- Ninguna fuente se aprueba aquí: eso lo decide el operador en /admin.
ALTER TABLE fuentes_noticias ADD COLUMN recomendacion TEXT CHECK (recomendacion IN ('recomendada', 'con_reservas', 'no_recomendada'));
ALTER TABLE fuentes_noticias ADD COLUMN terminos_verificados_en TEXT;

UPDATE fuentes_noticias SET recomendacion = 'con_reservas', terminos_verificados_en = '2026-12-19',
  url_terminos = 'https://www.cibercuba.com/politica-de-privacidad',
  notas_terminos = 'Sus condiciones generales (dentro de la política de privacidad) prohíben reproducir, extraer o reutilizar contenidos del sitio sin autorización del titular. No hablan de titulares, enlaces ni RSS. El feed es público. Lo más defendible es mostrar solo el titular con enlace y crédito.'
  WHERE id = 'cibercuba';
UPDATE fuentes_noticias SET recomendacion = 'con_reservas', terminos_verificados_en = '2026-12-19',
  url_terminos = 'https://www.periodicocubano.com/terminos-y-condiciones/',
  notas_terminos = 'No verificado en directo (la web bloqueó la lectura automática). Según el buscador, su política de copyright exige permiso escrito para reproducir o distribuir contenidos. No hay información sobre RSS. Mostrar solo titular con enlace y crédito.'
  WHERE id = 'periodico-cubano';
UPDATE fuentes_noticias SET recomendacion = 'con_reservas', terminos_verificados_en = '2026-12-19',
  url_terminos = 'https://www.14ymedio.com/aviso-legal/',
  notas_terminos = 'Su aviso legal limita el uso al personal y privado, prohíbe distribuir o comunicar públicamente y no permite el uso con ánimo de lucro sin consentimiento. Reconoce el derecho de cita con fuente y autor. No menciona RSS.'
  WHERE id = '14ymedio';
UPDATE fuentes_noticias SET recomendacion = 'con_reservas', terminos_verificados_en = '2026-12-19',
  url_terminos = 'https://diariodecuba.com/terminos-y-condiciones.html',
  notas_terminos = 'No verificado en directo (la web bloqueó la lectura automática). Según el buscador, prohíbe reproducir sus contenidos con fines comerciales sin autorización. No hay información sobre RSS.'
  WHERE id = 'diario-de-cuba';
UPDATE fuentes_noticias SET recomendacion = 'con_reservas', terminos_verificados_en = '2026-12-19', url_terminos = NULL,
  notas_terminos = 'No verificado: la web no respondió a la comprobación y no se encontró su página de términos. Es un medio estatal. Mejor no aprobar hasta confirmar el feed y las condiciones.'
  WHERE id = 'cubadebate';
UPDATE fuentes_noticias SET recomendacion = 'con_reservas', terminos_verificados_en = '2026-12-19', url_terminos = NULL,
  notas_terminos = 'Su portada no enlaza términos de uso ni aviso legal. El feed /feed está enlazado y funciona. Que no haya términos publicados no significa que haya permiso: mostrar solo titular con enlace y crédito.'
  WHERE id = 'granma';
UPDATE fuentes_noticias SET recomendacion = 'con_reservas', terminos_verificados_en = '2026-12-19', url_terminos = NULL,
  notas_terminos = 'No se encontró una página de términos de reutilización (solo política de privacidad, editorial y de uso de IA propio). El feed es público. Mostrar solo titular con enlace y crédito.'
  WHERE id = 'cubanos-por-el-mundo';
UPDATE fuentes_noticias SET recomendacion = 'recomendada', terminos_verificados_en = '2026-12-19',
  url_terminos = 'https://www.asere.com/terminos-y-condiciones/',
  notas_terminos = 'Sus términos permiten copiar parte o todo el contenido citando la fuente (medio, página o autor), sin derechos de marca ni logotipos. No hablan de RSS. Parte del contenido puede ser de terceros: mantener siempre el crédito y el enlace.'
  WHERE id = 'asere';
UPDATE fuentes_noticias SET recomendacion = 'no_recomendada', terminos_verificados_en = '2026-12-19',
  url_terminos = 'https://elpais.com/estaticos/aviso-legal/',
  notas_terminos = 'Su aviso legal prohíbe reproducir o comunicar contenidos sin autorización y reserva expresamente sus derechos frente a revistas de prensa, lectura mecánica y uso por IA. El feed es público, pero los términos no lo autorizan para reutilizar.'
  WHERE id = 'el-pais';
UPDATE fuentes_noticias SET recomendacion = 'no_recomendada', terminos_verificados_en = '2026-12-19',
  url_terminos = 'https://www.elmundo.es/privacidad/avisolegal.html',
  notas_terminos = 'Su aviso legal prohíbe copiar, reutilizar o comunicar públicamente sus contenidos sin autorización escrita y se opone a que reproducir sus páginas se considere «cita». Tiene un servicio de sindicación de pago aparte.'
  WHERE id = 'el-mundo';
UPDATE fuentes_noticias SET recomendacion = 'no_recomendada', terminos_verificados_en = '2026-12-19', url_feed = 'https://www.20minutos.es/rss',
  url_terminos = 'https://www.20minutos.es/documento/legal/',
  notas_terminos = 'Su aviso legal prohíbe reproducir o comunicar públicamente los contenidos, salvo uso personal o compartir en redes, y se reserva los derechos sobre sus contenidos informativos. El feed es público, pero no hay licencia de reutilización.'
  WHERE id = '20-minutos';
UPDATE fuentes_noticias SET recomendacion = 'con_reservas', terminos_verificados_en = '2026-12-19', url_terminos = NULL,
  notas_terminos = 'No se encontró su página de términos (la portada no la enlaza). El feed funciona. Mostrar solo titular con enlace y crédito.'
  WHERE id = 'montevideo-portal';
UPDATE fuentes_noticias SET recomendacion = 'con_reservas', terminos_verificados_en = '2026-12-19', url_terminos = NULL, url_feed = 'https://www.elpais.com.uy/rss/latest',
  notas_terminos = 'No se encontró su página de términos. El feed funciona en /rss/latest (la dirección anterior redirige). Mostrar solo titular con enlace y crédito.'
  WHERE id = 'el-pais-uy';
UPDATE fuentes_noticias SET recomendacion = 'con_reservas', terminos_verificados_en = '2026-12-19', url_feed = 'https://www.genbeta.com/feedburner.xml',
  url_terminos = 'https://weblogs.webedia.es/condiciones-uso.html',
  notas_terminos = 'Webedia permite reutilizar sus textos solo sin fines comerciales, con atribución al autor y enlace directo (sin nofollow) a la página original. Una página con publicidad o venta se considera comercial: si el Hub se monetiza, no encaja. No cubre todas las fotos y vídeos.'
  WHERE id = 'genbeta';
UPDATE fuentes_noticias SET recomendacion = 'no_recomendada', terminos_verificados_en = '2026-12-19',
  url_terminos = 'https://www.mundodeportivo.com/aviso-legal.html',
  notas_terminos = 'Su aviso legal prohíbe usar el contenido para minería de datos, IA y acceso de rastreadores o agentes automatizados, y se opone a las reseñas de prensa con fines comerciales. El feed es público, pero los términos no lo licencian.'
  WHERE id = 'mundo-deportivo';
UPDATE fuentes_noticias SET recomendacion = 'no_recomendada', terminos_verificados_en = '2026-12-19',
  url_feed = 'https://e00-xlk-ue-marca.uecdn.es/rss/googlenews/portada.xml',
  url_terminos = 'https://www.marca.com/corporativo/terminos-condiciones-uso.html',
  notas_terminos = 'Sus términos prohíben copiar, reutilizar o comunicar públicamente el contenido sin autorización escrita y prohíben la minería de datos, el scraping y la recopilación automatizada. Ofrece sindicación de pago y un formulario para pedir licencia.'
  WHERE id = 'marca';
UPDATE fuentes_noticias SET recomendacion = 'con_reservas', terminos_verificados_en = '2026-12-19', url_terminos = NULL,
  notas_terminos = 'No verificado: la web bloqueó la lectura automática de su aviso legal. Pertenece al mismo grupo que El País, que es restrictivo: es probable que sus condiciones también lo sean.'
  WHERE id = 'as';
UPDATE fuentes_noticias SET recomendacion = 'no_recomendada', terminos_verificados_en = '2026-12-19',
  url_terminos = 'https://www.mlb.com/es/official-information/terms-of-use',
  notas_terminos = 'Sus términos prohíben usar scripts automatizados para obtener información del sitio y no incluyen una licencia de redistribución de noticias. El feed es público, pero no hay permiso para reutilizarlo.'
  WHERE id = 'mlb-es';
UPDATE fuentes_noticias SET recomendacion = 'no_recomendada', terminos_verificados_en = '2026-12-19', url_terminos = NULL,
  notas_terminos = 'No verificado: la web bloquea la lectura automática (Cloudflare) y no se pudo leer su política. Según la revisión previa del proyecto, sus términos prohíben el uso de sus contenidos por IA o de forma automatizada. No aprobar sin permiso escrito.'
  WHERE id = 'eltoque';
