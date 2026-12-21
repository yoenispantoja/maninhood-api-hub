import { describe, expect, it } from 'vitest';
import { clasificarDeporte, type DeporteNoticia } from '../src/servicios/noticias-deportes.ts';

const n = (titulo: string, etiquetas: string[] = [], resumen: string | null = null) => ({ titulo, resumen, etiquetas });

describe('clasificarDeporte', () => {
  // Titulares tomados de feeds públicos el 21/12/2026: solo sirven para probar las reglas, no se publican.
  it.each<[string, ReturnType<typeof n>, DeporteNoticia]>([
    ['béisbol por la serie nacional', n('Leones pone en jaque a Leñadores en final de 65 SNB'), 'beisbol'],
    ['béisbol por la palabra pelota', n('Rodolfo Puente pega Jit abriendo el juego'), 'otros'],
    ['béisbol por la etiqueta', n('Rodolfo Puente pega Jit abriendo el juego', ['beisbol']), 'beisbol'],
    ['béisbol por Grandes Ligas', n('Pittsburgh asegura a su joya: Griffin acuerda contrato histórico', [], 'Contrato en Grandes Ligas'), 'beisbol'],
    ['fútbol por Champions League', n('Bayern pega primero en el Bernabéu', [], 'Partido de la Champions League'), 'futbol'],
    ['fútbol por etiqueta', n('Atlético golpea primero en el Camp Nou y toma ventaja', ['futbol']), 'futbol'],
    ['fútbol sin tildes ni mayúsculas', n('EL FUTBOL CUBANO DA UN PASO'), 'futbol'],
    ['baloncesto por NBA', n('Lakers y Celtics se citan en la NBA'), 'baloncesto'],
    ['boxeo', n('Boxeador cubano gana por nocaut en el primer asalto'), 'boxeo'],
    ['tenis', n('Alcaraz avanza en Wimbledon'), 'tenis'],
    ['atletismo', n('Omara consigue oro en los 200 metros'), 'atletismo'],
    ['otros: un deporte sin regla', n('Las cubanas se despiden de la clasificación mundialista de balonmano'), 'otros'],
    ['otros: sin ninguna pista', n('Liderazgo y respeto'), 'otros'],
  ])('%s', (_nombre, noticia, esperado) => {
    expect(clasificarDeporte(noticia)).toBe(esperado);
  });

  it('solo cuentan palabras completas: «mlb» no está en «famlbx» y «gol» no está en «golfo»', () => {
    expect(clasificarDeporte(n('Tormenta en el golfo de México'))).toBe('otros');
    expect(clasificarDeporte(n('Siguen las obras famlbx'))).toBe('otros');
  });

  it('gana el deporte con más pistas y una etiqueta pesa más que una palabra suelta', () => {
    expect(clasificarDeporte(n('Messi y el futbol, el golazo del año en el béisbol'))).toBe('futbol');
    expect(clasificarDeporte(n('Doble cartelera de basquet', ['beisbol']))).toBe('beisbol');
  });

  it('empates se resuelven por el orden de las reglas (béisbol primero) y es determinista', () => {
    const noticia = n('Béisbol y fútbol en la misma jornada');
    expect(clasificarDeporte(noticia)).toBe('beisbol');
    expect(clasificarDeporte(noticia)).toBe(clasificarDeporte(noticia));
  });
});
