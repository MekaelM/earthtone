// Where things are: GDELT's own country codes (FIPS) turned into ours, and which continent each country is on.
const FIPS = `AF AF,AL AL,DZ AG,AD AN,AO AO,AG AC,AR AR,AM AM,AU AS,AT AU,AZ AJ,BS BF,BH BA,BD BG,BB BB,BY BO,BE BE,BZ BH,BJ BN,BT BT,BO BL,BA BK,BW BC,BR BR,BN BX,BG BU,BF UV,BI BY,KH CB,CM CM,CA CA,CV CV,CF CT,TD CD,CL CI,CN CH HK MC,CO CO,KM CN,CG CF,CD CG,CR CS,CI IV,HR HR,CU CU,CY CY,CZ EZ,DK DA GL,DJ DJ,DM DO,DO DR,EC EC,EG EG,SV ES,GQ EK,ER ER,EE EN,SZ WZ,ET ET,FJ FJ,FI FI,FR FR,GA GB,GM GA,GE GG,DE GM,GH GH,GR GR,GD GJ,GT GT,GN GV,GW PU,GY GY,HT HA,HN HO,HU HU,IS IC,IN IN,ID ID,IR IR,IQ IZ,IE EI,IL IS,IT IT,JM JM,JP JA,JO JO,KZ KZ,KE KE,KI KR,KP KN,KR KS,KW KU,KG KG,LA LA,LV LG,LB LE,LS LT,LR LI,LY LY,LI LS,LT LH,LU LU,MG MA,MW MI,MY MY,MV MV,ML ML,MT MT,MH RM,MR MR,MU MP,MX MX,FM FM,MD MD,MC MN,MN MG,ME MJ,MA MO,MZ MZ,MM BM,NA WA,NR NR,NP NP,NL NL,NZ NZ,NI NU,NE NG,NG NI,MK MK,NO NO,OM MU,PK PK,PW PS,PA PM,PG PP,PY PA,PE PE,PH RP,PL PL,PT PO,QA QA,RO RO,RU RS,RW RW,KN SC,LC ST,VC VC,WS WS,SM SM,ST TP,SA SA,SN SG,RS RI RB,SC SE,SL SL,SG SN,SK LO,SI SI,SB BP,SO SO,ZA SF,SS OD,ES SP,LK CE,SD SU,SR NS,SE SW,CH SZ,SY SY,TW TW,TJ TI,TZ TZ,TH TH,TL TT,TG TO,TO TN,TT TD,TN TS,TR TU,TM TX,TV TV,UG UG,UA UP,AE AE,GB UK,US US,UY UY,UZ UZ,VU NH,VA VT,VE VE,VN VM,YE YM,ZM ZA,ZW ZI,PS WE GZ,XK KV`;
const ours = new Map(FIPS.split(',').flatMap((line) => { const [code, ...theirs] = line.trim().split(' '); return theirs.map((t) => [t, code]); }));
// Indian- and Pakistani-run Kashmir count as Kashmir, not as either country.
const KASHMIR = new Set(['IN12', 'PK06', 'PK07']);

/** Every place mention in an article, as our codes. `field` is GDELT's V2 locations column. */
export function mentionsIn(field) {
  const n = new Map();
  for (const place of field.split(';')) {
    const [, , country, region] = place.split('#');
    const code = KASHMIR.has(region) ? 'XJ' : ours.get(country);
    if (code) n.set(code, (n.get(code) ?? 0) + 1);
  }
  return n;
}

// Name, where the globe should look, and how much of it to show (degrees).
export const CONTINENTS = [
  { name: 'Africa', lat: 3, lng: 19, r: 38, codes: 'DZ AO BJ BW BF BI CV CM CF TD KM CG CD CI DJ EG GQ ER SZ ET GA GM GH GN GW KE LS LR LY MG MW ML MR MU MA MZ NA NE NG RW ST SN SC SL SO ZA SS SD TZ TG TN UG ZM ZW' },
  { name: 'Asia', lat: 32, lng: 88, r: 42, codes: 'AF AM AZ BH BD BT BN KH CN CY GE IN ID IR IQ IL JP JO KZ KW KG LA LB MY MV MN MM NP KP KR OM PK PS PH QA SA SG LK SY TW TJ TH TL TR TM AE UZ VN YE XJ' },
  { name: 'Europe', lat: 52, lng: 16, r: 24, codes: 'AL AD AT BY BE BA BG HR CZ DK EE FI FR DE GR HU IS IE IT XK LV LI LT LU MT MD MC ME NL MK NO PL PT RO RU SM RS SK SI ES SE CH UA GB VA' },
  { name: 'North America', lat: 38, lng: -96, r: 36, codes: 'AG BS BB BZ CA CR CU DM DO SV GD GT HT HN JM MX NI PA KN LC VC TT US' },
  { name: 'Oceania', lat: -22, lng: 148, r: 32, codes: 'AU FJ KI MH FM NR NZ PW PG WS SB TO TV VU' },
  { name: 'South America', lat: -20, lng: -60, r: 33, codes: 'AR BO BR CL CO EC GY PY PE SR UY VE' },
].map((c) => ({ ...c, codes: c.codes.split(' ') }));
