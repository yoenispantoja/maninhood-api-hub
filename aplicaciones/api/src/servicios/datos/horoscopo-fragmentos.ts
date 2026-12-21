/**
 * Banco de fragmentos del horóscopo: texto de redacción propia de ManinHood.
 * Es el único archivo que hay que editar para cambiar lo que se dice.
 *
 * Reglas para escribir o cambiar fragmentos:
 * - Cada frase se lee completa por sí sola y se puede combinar con cualquiera de las otras
 *   de su lista: nada de «esto», «lo anterior» ni conectores («además», «pero»).
 * - Sin género gramatical de la persona (no «cansado/a»): usar sustantivos o formas neutras.
 * - Sin consejos médicos, legales, financieros ni de juego; sin predecir enfermedades,
 *   muertes, embarazos, infidelidades ni ganancias de dinero; sin cifras ni «números de suerte».
 * - Tono cálido y natural, con algún guiño cubano o de la diáspora, sin recargar.
 *
 * IMPORTANTE: la cantidad de frases de cada lista (el valor `n` de PARAMETROS en horoscopo.ts)
 * debe ser un número primo mayor que 11. Con eso la composición garantiza, sin azar, que dos
 * signos nunca comparten una frase el mismo día y que un signo no repite un texto completo
 * en miles de días. La prueba `horoscopo.test.ts` lo comprueba: si añades o quitas frases,
 * ajusta la lista hasta que vuelva a pasar (17, 19, 23 / 13 / 17).
 */

export const VERSION_BANCO = 1;

/** Frase 1 del texto: el ambiente del día. */
export const APERTURAS: readonly string[] = [
  'Hoy el día tiene un ritmo pausado y conviene aprovecharlo.',
  'La mañana llega con ganas de empezar algo sencillo.',
  'Hay en el ambiente una calma que invita a bajar un cambio.',
  'El día se abre con más claridad de la que esperabas.',
  'Todo parece ir a su paso, sin prisas, como una sobremesa de domingo.',
  'Hoy las cosas pequeñas pesan más que las grandes.',
  'Se nota un aire de renovación, de esos que huelen a ventana abierta.',
  'La jornada arranca con una energía tranquila y constante.',
  'Hoy tu atención va a ser tu mejor herramienta.',
  'El día pide menos ruido y más presencia.',
  'Hay una luz amable sobre lo cotidiano.',
  'Esta jornada se presta para ordenar las ideas antes de moverlas.',
  'Un ambiente de buena disposición acompaña casi todo lo que emprendas.',
  'El día trae un poco de brisa del Malecón, aunque estés lejos de él.',
  'La rutina de hoy esconde un detalle que vale la pena notar.',
  'Hoy el tiempo rinde mejor cuando lo repartes sin apuro.',
  'Se respira una curiosidad suave, de las que abren conversaciones.',
];

/** Frase 2 del texto: lo que invita a hacer. */
export const NUCLEOS: readonly string[] = [
  'Una conversación pendiente se vuelve más fácil si empiezas por lo que tienen en común.',
  'Alguien cercano agradecerá que le dediques unos minutos sin mirar el teléfono.',
  'Un plan pequeño y bien cuidado rinde más que uno enorme a medio hacer.',
  'Es buen momento para retomar algo que dejaste a la mitad, sin culparte por la demora.',
  'Una idea que parecía menor puede darte más juego del que pensabas.',
  'Los detalles de tu entorno, como una taza caliente o un rincón ordenado, ayudan a pensar con claridad.',
  'Un recuerdo agradable vuelve a visitarte y te recuerda de dónde vienes.',
  'Escuchar primero y opinar después te ahorra más de un malentendido.',
  'Una tarea que venías evitando pesa menos cuando la divides en pasos pequeños.',
  'Compartir algo sencillo, como un cafecito o un paseo corto, mejora el ambiente a tu alrededor.',
  'Una pregunta bien hecha te lleva más lejos que una respuesta apurada.',
  'Tu manera de resolver las cosas con calma inspira confianza en quienes te rodean.',
  'Un mensaje breve y sincero puede acercar a alguien que estaba un poco lejos.',
  'Lo que hoy parece rutina puede convertirse en el hábito que más adelante agradezcas.',
  'Dar un paso a tu ritmo vale más que esperar el momento perfecto.',
  'Una invitación inesperada merece, al menos, que la pienses con buen ánimo.',
  'Poner música que te guste mientras haces lo de siempre cambia el tono del día.',
  'Recordar lo que ya has logrado te da un buen punto de apoyo para lo que viene.',
  'Un gesto de agradecimiento, dicho a tiempo, vale por muchas explicaciones.',
];

/** Frase 3 del texto: el cierre. */
export const CIERRES: readonly string[] = [
  'Si algo se complica, respira y vuelve a empezar por lo más simple.',
  'Al caer la tarde, lo que parecía urgente suele verse en su justa medida.',
  'Deja un rato libre sin objetivo: a veces ahí aparece la mejor idea.',
  'Termina el día reconociendo algo que salió bien, por pequeño que sea.',
  'Con paciencia, lo que hoy está revuelto se va acomodando solo.',
  'Un poco de humor a tiempo salva más de una situación incómoda.',
  'Cuida tus ratos de pausa, que también son parte del trabajo.',
  'Por la noche, un rato de conversación tranquila te dejará mejor ánimo.',
  'No hace falta responder a todo hoy: elige lo que de verdad te importa.',
  'Si dudas, camina un poco: las ideas suelen ordenarse al ritmo de los pasos.',
  'Lo que aprendas hoy te servirá más adelante, aunque ahora no lo notes.',
  'Mantén la puerta abierta a lo inesperado, que a veces trae buena compañía.',
  'Mira alrededor un instante: hay algo bonito que casi se te pasa.',
  'Hacer las cosas bien, sin correr, termina siendo lo más rápido.',
  'Una sonrisa a quien menos lo espera cambia el rumbo de más de una conversación.',
  'Quédate con lo que suma y deja ir lo que solo hace ruido.',
  'Con un poco de orden en lo pequeño, lo grande se vuelve manejable.',
  'Si hoy no sale como esperabas, mañana habrá otro turno para intentarlo.',
  'Sal un momento al portal o a la ventana y deja que el día te hable un poco.',
  'Agradece en voz baja lo que ya tienes a mano.',
  'Lo mejor del día probablemente llegue sin avisar, así que conserva algo de energía.',
  'Una comida compartida, aunque sea sencilla, deja mejor sabor que una apurada.',
  'Confía en tu criterio: ya has resuelto cosas más enredadas que esta.',
];

export const AMOR: readonly string[] = [
  'Un detalle pequeño con alguien querido vale más que un gran gesto.',
  'Hoy la cercanía se construye escuchando sin interrumpir.',
  'Es buen día para decir un «gracias» que llevas guardado.',
  'Preguntar cómo está alguien, y esperar la respuesta, acerca más de lo que parece.',
  'Los afectos piden presencia: una llamada o un mensaje cuenta.',
  'Una risa compartida arregla más que una larga explicación.',
  'Cuidar el tono de voz es una forma de cariño.',
  'Con los tuyos, un rato sin pantallas se agradece más de lo que se dice.',
  'Lo que sientes merece expresarse con calma y sin apuro.',
  'Recordar una anécdota en común reaviva la complicidad.',
  'Hoy brilla el cariño de lo cotidiano: un café a tiempo, una mano en la puerta.',
  'Dejar que cada quien lleve su ritmo también es una manera de querer.',
  'Un abrazo, real o por mensaje, llega donde las palabras no alcanzan.',
];

export const TRABAJO: readonly string[] = [
  'Ordenar las tareas por importancia te quita peso de encima.',
  'Una pausa breve a mitad de la jornada mejora lo que viene después.',
  'Pedir una opinión a tiempo ahorra vueltas innecesarias.',
  'Hoy rinde más hacer una cosa a la vez que mil a medias.',
  'Un pendiente pequeño resuelto temprano libera la cabeza para lo demás.',
  'Anotar las ideas, aunque parezcan menores, te da material para después.',
  'Colaborar con calma funciona mejor que querer hacerlo todo por tu cuenta.',
  'Revisar con ojo fresco lo de ayer muestra mejoras fáciles.',
  'Explicar tu punto con ejemplos sencillos hace que te entiendan mejor.',
  'Un espacio de trabajo cuidado, con orden y buena luz, se nota en el resultado.',
  'Aprender algo nuevo, aunque sea un truco corto, suma más de lo que parece.',
  'Pedir ayuda a tiempo no es debilidad: es organización.',
  'Cerrar la jornada con una lista para mañana despeja la mente.',
];

/** Una o dos palabras: cómo se vive el día. */
export const ANIMO: readonly string[] = [
  'Calma',
  'Curiosidad',
  'Entusiasmo suave',
  'Buen humor',
  'Concentración',
  'Ligereza',
  'Serenidad',
  'Gratitud',
  'Optimismo tranquilo',
  'Ganas de conversar',
  'Claridad',
  'Alegría sencilla',
  'Ánimo de empezar',
];

/** Una acción pequeña y cotidiana, en imperativo. */
export const CONSEJOS: readonly string[] = [
  'Camina diez minutos sin destino fijo.',
  'Escribe tres cosas que quieres dejar listas hoy.',
  'Llama o escribe a alguien a quien hace tiempo no saludas.',
  'Ordena un solo rincón de tu casa o de tu escritorio.',
  'Deja el teléfono a un lado durante una comida.',
  'Toma un cafecito despacio, sin hacer otra cosa.',
  'Pon una canción que te recuerde buenos momentos.',
  'Di que no a lo que no puedes atender con gusto.',
  'Guarda un rato para algo que disfrutes por sí mismo.',
  'Respira hondo antes de responder lo que te incomoda.',
  'Escucha a alguien mayor: siempre hay una historia que vale la pena.',
  'Abre una ventana y deja entrar aire fresco donde estés.',
  'Anota una idea antes de que se te escape.',
  'Agradece algo en voz alta, aunque nadie te oiga.',
  'Comparte con alguien algo que aprendiste esta semana.',
  'Mira el cielo un momento, si puedes.',
  'Dedica unos minutos a planear mañana con calma.',
];

export const COLORES: readonly string[] = [
  'verde esmeralda',
  'azul marino',
  'amarillo maíz',
  'coral',
  'blanco hueso',
  'terracota',
  'turquesa',
  'violeta',
  'naranja mango',
  'rosa guayaba',
  'gris perla',
  'rojo ladrillo',
  'verde palma',
];
