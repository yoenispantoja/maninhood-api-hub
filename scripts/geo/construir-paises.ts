// Genera aplicaciones/api/src/servicios/datos/paises.json para /v1/paises:
//   · datos básicos de cada país (GeoNames countryInfo.txt, CC BY 4.0);
//   · nombre del país y de los idiomas en español (Unicode CLDR, licencia Unicode v3);
//   · zonas horarias: se reutiliza zonas-hora.json (ejecutar antes construir-zonas.ts).
// Lee solo de .cache-datos/geo (gitignored); ninguna petición pública usa estas fuentes.
// Uso: node scripts/geo/construir-paises.ts
import { readFileSync, writeFileSync } from 'node:fs';

const cache = (nombre: string) => new URL(`../../.cache-datos/geo/${nombre}`, import.meta.url);
const salida = new URL('../../aplicaciones/api/src/servicios/datos/paises.json', import.meta.url);
const zonasHora = JSON.parse(readFileSync(new URL('../../aplicaciones/api/src/servicios/datos/zonas-hora.json', import.meta.url), 'utf8')) as { zonas: [string, string, string][] };

const territorios = JSON.parse(readFileSync(cache('territories.json'), 'utf8')).main.es.localeDisplayNames.territories as Record<string, string>;
const idiomasEs = JSON.parse(readFileSync(cache('languages.json'), 'utf8')).main.es.localeDisplayNames.languages as Record<string, string>;

const continentes: Record<string, string> = { AF: 'África', AN: 'Antártida', AS: 'Asia', EU: 'Europa', NA: 'América del Norte', OC: 'Oceanía', SA: 'América del Sur' };

// GeoNames da las capitales en inglés o sin acentos; aquí solo las que difieren en español.
const capitalesEs: Record<string, string> = {
  Vienna: 'Viena', Brussels: 'Bruselas', Bern: 'Berna', Prague: 'Praga', Copenhagen: 'Copenhague', Athens: 'Atenas', Rome: 'Roma',
  Lisbon: 'Lisboa', Warsaw: 'Varsovia', Moscow: 'Moscú', London: 'Londres', Havana: 'La Habana', 'Mexico City': 'Ciudad de México',
  'Panama City': 'Ciudad de Panamá', 'Guatemala City': 'Ciudad de Guatemala', 'Kuwait City': 'Ciudad de Kuwait', 'Vatican City': 'Ciudad del Vaticano',
  Bogota: 'Bogotá', 'San Jose': 'San José', Asuncion: 'Asunción', Brasilia: 'Brasilia', Tokyo: 'Tokio', Seoul: 'Seúl', Beijing: 'Pekín',
  Cairo: 'El Cairo', Algiers: 'Argel', Tunis: 'Túnez', Tripoli: 'Trípoli', Rabat: 'Rabat', Damascus: 'Damasco', Baghdad: 'Bagdad',
  Tehran: 'Teherán', Kabul: 'Kabul', Jerusalem: 'Jerusalén', 'East Jerusalem': 'Jerusalén Oriental', Beirut: 'Beirut', Amman: 'Amán',
  Riyadh: 'Riad', Muscat: 'Mascate', Sanaa: 'Saná', Doha: 'Doha', Bucharest: 'Bucarest', Belgrade: 'Belgrado', Zagreb: 'Zagreb',
  Kyiv: 'Kiev', Bratislava: 'Bratislava', Ljubljana: 'Liubliana', Vilnius: 'Vilna', Riga: 'Riga', Tallinn: 'Tallin', Helsinki: 'Helsinki',
  Stockholm: 'Estocolmo', Reykjavik: 'Reikiavik', Dublin: 'Dublín', Edinburgh: 'Edimburgo', Luxembourg: 'Luxemburgo', Tbilisi: 'Tiflis',
  Yerevan: 'Ereván', Baku: 'Bakú', Tashkent: 'Taskent', Bangkok: 'Bangkok', Hanoi: 'Hanói', 'Phnom Penh': 'Nom Pen', Vientiane: 'Vientián',
  Kathmandu: 'Katmandú', Dhaka: 'Daca', Colombo: 'Colombo', Islamabad: 'Islamabad', 'New Delhi': 'Nueva Delhi', Manila: 'Manila',
  Jakarta: 'Yakarta', Singapore: 'Singapur', Wellington: 'Wellington', Canberra: 'Canberra', 'Port of Spain': 'Puerto España',
  'Port-au-Prince': 'Puerto Príncipe', 'Santo Domingo': 'Santo Domingo', Kingston: 'Kingston', Nassau: 'Nasáu', Washington: 'Washington D. C.',
  Ottawa: 'Ottawa', Lima: 'Lima', Quito: 'Quito', Caracas: 'Caracas', Montevideo: 'Montevideo', Santiago: 'Santiago', 'Buenos Aires': 'Buenos Aires',
  Nicosia: 'Nicosia', Valletta: 'La Valeta', Budapest: 'Budapest', Sofia: 'Sofía', Skopje: 'Skopie', Sarajevo: 'Sarajevo', Tirana: 'Tirana',
  Pristina: 'Pristina', Podgorica: 'Podgorica', Chisinau: 'Chisináu', Minsk: 'Minsk', Addis_Ababa: 'Adís Abeba', 'Addis Ababa': 'Adís Abeba',
  Nairobi: 'Nairobi', Kinshasa: 'Kinsasa', Mogadishu: 'Mogadiscio', Khartoum: 'Jartum', Windhoek: 'Windhoek', Pretoria: 'Pretoria',
  Yaounde: 'Yaundé', Lome: 'Lomé', Noumea: 'Numea', 'Sao Tome': 'Santo Tomé', Dakar: 'Dakar', Monrovia: 'Monrovia', Bishkek: 'Biskek',
  Ashgabat: 'Asjabad', Dushanbe: 'Dusambé', 'Nur-Sultan': 'Astaná', Ulaanbaatar: 'Ulán Bator', Pyongyang: 'Pionyang', Taipei: 'Taipéi',
  Thimphu: 'Timbu', 'Kuala Lumpur': 'Kuala Lumpur', 'Nay Pyi Taw': 'Naipyidó', 'Bandar Seri Begawan': 'Bandar Seri Begawan', Dili: 'Dili',
  Amsterdam: 'Ámsterdam', Berlin: 'Berlín', Paris: 'París', Madrid: 'Madrid', Oslo: 'Oslo', Ankara: 'Ankara', Hamilton: 'Hamilton',
};

/** «Dólar (USD)» etc. no se usan: solo el código ISO 4217 que da GeoNames. */
const prefijo = (telefono: string) => (telefono ? `+${telefono.replace(/\s+/g, '')}` : '');

const paises = readFileSync(cache('countryInfo.txt'), 'utf8')
  .split('\n')
  .filter((l) => l && !l.startsWith('#'))
  .map((l) => l.split('\t'))
  // CS y AN ya no existen (disueltos en 2006 y 2010); el resto es la lista vigente de GeoNames.
  .filter((c) => c[0] && c[0] !== 'CS' && c[0] !== 'AN')
  .map((c) => {
    const codigo = c[0] ?? '';
    const capital = (c[5] ?? '').trim();
    return {
      codigo,
      codigoAlfa3: c[1] ?? '',
      nombre: territorios[codigo] ?? c[4] ?? codigo,
      capital: capitalesEs[capital] ?? capital,
      continente: c[8] ?? '',
      poblacion: Number(c[7]),
      superficieKm2: Number(c[6]),
      moneda: c[10] ?? '',
      idiomas: (c[15] ?? '')
        .split(',')
        .map((i) => i.split('-')[0] ?? '')
        .filter((i, n, todos) => i && todos.indexOf(i) === n)
        .map((i) => [i, idiomasEs[i] ?? i]),
      prefijoTelefonico: prefijo(c[12] ?? ''),
      dominio: c[9] ?? '',
      zonasHorarias: zonasHora.zonas.filter((z) => z[2] === codigo).map((z) => z[0]),
    };
  })
  .sort((a, b) => a.codigo.localeCompare(b.codigo));

writeFileSync(salida, JSON.stringify({ continentes, paises }));
process.stdout.write(`países ${paises.length}, sin capital ${paises.filter((p) => !p.capital).length}, sin zonas ${paises.filter((p) => p.zonasHorarias.length === 0).length}\n`);
