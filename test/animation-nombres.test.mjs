// La phrase comme on la dit : plus aucun chiffre pour la voix.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { enLettres, ordinal, pourLire, romain } from '../src/animation/nombres.mjs';
import { dansLeTemps } from './aide-vitesse.mjs';

const paires = l => { for (const [a, b] of l) assert.equal(pourLire(a), b, String(a)); };

test('enLettres : l’orthographe des nombres entiers', () => {
  for (const [n, mots] of Object.entries({ 0: 'zéro', 1: 'un', 16: 'seize', 17: 'dix-sept', 20: 'vingt', 21: 'vingt et un', 22: 'vingt-deux', 61: 'soixante et un', 70: 'soixante-dix', 71: 'soixante et onze', 77: 'soixante-dix-sept', 80: 'quatre-vingts', 81: 'quatre-vingt-un', 90: 'quatre-vingt-dix', 91: 'quatre-vingt-onze', 99: 'quatre-vingt-dix-neuf',
    100: 'cent', 101: 'cent un', 180: 'cent quatre-vingts', 200: 'deux cents', 203: 'deux cent trois', 280: 'deux cent quatre-vingts', 1000: 'mille', 1001: 'mille un', 1980: 'mille neuf cent quatre-vingts', 1983: 'mille neuf cent quatre-vingt-trois', 2000: 'deux mille', 2026: 'deux mille vingt-six', 21000: 'vingt et un mille', 80000: 'quatre-vingt mille', 200000: 'deux cent mille',
    1000000: 'un million', 2300000: 'deux millions trois cent mille', 80000000: 'quatre-vingts millions', 200000000: 'deux cents millions', 1000000000: 'un milliard', 3000000001: 'trois milliards un', 1000000000000: 'un billion', '007': 'zéro zéro sept', '00': 'zéro zéro' })) assert.equal(enLettres(n), mots);
  assert.equal(enLettres(21, { feminin: true }), 'vingt et une'); assert.equal(enLettres(81, { feminin: true }), 'quatre-vingt-une'); assert.equal(enLettres(11, { feminin: true }), 'onze'); assert.equal(enLettres('1234567890123456'), 'un deux trois quatre cinq six sept huit neuf zéro un deux trois quatre cinq six'); assert.equal(enLettres('abc'), 'abc');
});
test('ordinal et chiffres romains', () => {
  for (const [n, mot] of [[1, 'premier'], [2, 'deuxième'], [4, 'quatrième'], [5, 'cinquième'], [9, 'neuvième'], [11, 'onzième'], [19, 'dix-neuvième'], [21, 'vingt et unième'], [80, 'quatre-vingtième'], [100, 'centième'], [200, 'deux centième'], [1000, 'millième']]) assert.equal(ordinal(n), mot);
  assert.equal(ordinal(1, { feminin: true, pluriel: true }), 'premières'); assert.deepEqual(['I', 'IV', 'IX', 'XIX', 'XXI', 'XL', 'IIX', 'VV'].map(romain), [1, 4, 9, 19, 21, 40, 0, 0]);
});
test('années, siècles, rois, dates', () => paires([
  ['En 1980, déjà.', 'En mille neuf cent quatre-vingts, déjà.'], ['De 2020-2024', 'De deux mille vingt à deux mille vingt-quatre'], ['Au XIXe siècle', 'Au dix-neuvième siècle'], ['XIXe et XXe siècles', 'dix-neuvième et vingtième siècles'], ['Le Ier siècle', 'Le premier siècle'], ['La Ve République', 'La cinquième République'],
  ['Louis XIV et François Ier', 'Louis quatorze et François premier'], ['Chapitre IV', 'Chapitre quatre'], ['Le 1er août', 'Le premier août'], ['le 1 janvier 2025', 'le premier janvier deux mille vingt-cinq'], ['le 12/03/2024', 'le douze mars deux mille vingt-quatre'], ['2024-03-12', 'douze mars deux mille vingt-quatre'], ['le 11/09', 'le onze septembre'], ['Vie, Le, De, DIX', 'Vie, Le, De, DIX'],
]));
test('heures', () => paires([
  ['Il est 17 h 30', 'Il est dix-sept heures trente'], ['À 14h30', 'À quatorze heures trente'], ['à 17:30', 'à dix-sept heures trente'], ['1 h', 'une heure'], ['21 h 05', 'vingt et une heures cinq'], ['08h00', 'huit heures'], ['0 h 30', 'zéro heure trente'], ['24h/24 et 7j/7', 'vingt-quatre heures sur vingt-quatre et sept jours sur sept'], ['8h-12h', 'huit heures à douze heures'], ['1 h 30 min', 'une heure trente minutes'],
]));
test('décimales, pourcentages, négatifs, intervalles, fractions, puissances', () => paires([
  ['3,5', 'trois virgule cinq'], ['3,14', 'trois virgule quatorze'], ['0,05', 'zéro virgule zéro cinq'], ['3,14159', 'trois virgule un quatre un cinq neuf'], ['73 % des élèves', 'soixante-treize pour cent des élèves'], ['2 à 3 %', 'deux à trois pour cent'], ['30-40 %', 'trente à quarante pour cent'], ['Il fait -5 °C', 'Il fait moins cinq degrés'], ['10 - 3 = 7', 'dix moins trois égale sept'],
  ['3/4 des gens', 'trois quarts des gens'], ['1/2 des gens', 'la moitié des gens'], ['1/2 heure', 'une demi-heure'], ['½ litre', 'un demi-litre'], ['2 1/2', 'deux et demi'], ['2/3', 'deux tiers'], ['le 1/4 du temps', 'le quart du temps'], ['7/10', 'sept sur dix'], ['5² et 10⁶', 'cinq au carré et dix puissance six'], ['1, 2, 3', 'un, deux, trois'], ['1,2,3', 'un, deux, trois'], ['≈ 30', 'environ trente'],
]));
test('montants', () => paires([
  ['Ça coûte 1 500 €', 'Ça coûte mille cinq cents euros'], ['2,50 €', 'deux euros cinquante'], ['1,05 €', 'un euro cinq'], ['0,99 €', 'quatre-vingt-dix-neuf centimes'], ['1 €', 'un euro'], ['3,5 M€', 'trois virgule cinq millions d’euros'], ['2 milliards €', 'deux milliards d’euros'], ['1 000 000 €', 'un million d’euros'], ['$20', 'vingt dollars'], ['5 € 3 fois', 'cinq euros trois fois'], ['£21', 'vingt et une livres'], ['1,5 k€', 'mille cinq cents euros'], ['5 000 FCFA', 'cinq mille francs C F A'], ['5 €/kg', 'cinq euros par kilo'],
]));
test('unités, genres, grands nombres', () => paires([
  ['À 130 km/h', 'À cent trente kilomètres heure'], ['5 mg/L', 'cinq milligrammes par litre'], ['1 km', 'un kilomètre'], ['100 km²', 'cent kilomètres carrés'], ['à 5 m.', 'à cinq mètres.'], ['1\u202f500\u202f000 personnes', 'un million cinq cent mille personnes'], ['2 000 000 habitants', 'deux millions d’habitants'], ['1.500.000 euros', 'un million cinq cent mille euros'],
  ['21 personnes', 'vingt et une personnes'], ['1 école', 'une école'], ['31 jours', 'trente et un jours'], ['21 comités', 'vingt et un comités'], ['En 2024 300 personnes', 'En deux mille vingt-quatre trois cents personnes'], ['Le n° 5', 'Le numéro cinq'],
]));
test('sigles et chiffres collés, numéros', () => paires([
  ['Le CO2 et le CO₂', 'Le C O deux et le C O deux'], ['H2O', 'H deux O'], ['Covid-19', 'Covid dix-neuf'], ['L’IA aide', 'L’I A aide'], ['L’ARN messager', 'L’A R N messager'], ['la 5G', 'la cinq G'], ['Un MP3', 'Un M P trois'], ['GPT-4', 'G P T quatre'], ['Qwen 2.5', 'Qwen deux point cinq'], ['v1.2.3', 'v un point deux point trois'], ['06 12 34 56 78', 'zéro six, douze, trente-quatre, cinquante-six, soixante-dix-huit'], ['+237 699 123 456', 'plus deux cent trente-sept, six cent quatre-vingt-dix-neuf, cent vingt-trois, quatre cent cinquante-six'],
]));
test('le reste de la phrase', () => paires([
  ['Bravo 🎉👍🏽 !', 'Bravo !'], ['Léo dit « bonjour »', 'Léo dit bonjour'], ['Voir https://exemple.fr/a?b=1 ici', 'Voir ici'], ['DIAMANT', 'DIAMANT'], ['Un mot (très) court.', 'Un mot, très, court.'], ['Une ligne\nune autre', 'Une ligne une autre'], ['mot¹ ici', 'mot ici'], ['M. Dupont', 'monsieur Dupont'], ['😀', ''], [null, ''],
]));
test('n’importe quel mélange : plus aucun chiffre, jamais bloqué', () => {
  const A = ['1', '2', '0', '9', '21', '1980', ' ', ' ', ',', '.', '-', '/', '%', '€', '$', 'h', 'e', 'er', 'XX', 'V', '²', '⁶', '½', '₂', 'k', 'M', 'm', 'km', 'de ', 'x', '(', '+', '=', ':', '°', 'n°', 'CO', '\u202f', '–', '×', 'le ', 'a'];
  let g = 7; const hasard = n => (g = g * 48271 % 2147483647) % n;
  for (let i = 0; i < 8000; i++) { const s = Array.from({ length: 1 + hasard(14) }, () => A[hasard(A.length)]).join(''), r = pourLire(s); assert.ok(!/\p{N}|undefined|NaN/u.test(r), `${JSON.stringify(s)} → ${r}`); }
  assert.ok(pourLire('98 '.repeat(200)).length <= 900);
  dansLeTemps(() => { for (const c of ['1', '1 ', '9,', '1/', '1-', 'XX', '$1', '1h', '.1', '1 000 ']) pourLire(c.repeat(600)); }, 500);
});
