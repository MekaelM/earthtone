// The 193 UN members plus Palestine, Vatican City, Kosovo and Taiwan, and Kashmir as a region of its own
// (XJ is a made-up code; Kashmir has no official one).
// code|name|other words in a headline that point to it (demonym, capital, short forms)
const TABLE = `
AF|Afghanistan|Afghan,Afghans,Kabul,Taliban
AL|Albania|Albanian,Albanians,Tirana
DZ|Algeria|Algerian,Algerians,Algiers
AD|Andorra|Andorran
AO|Angola|Angolan,Angolans,Luanda
AG|Antigua and Barbuda|Antigua,Barbuda,Antiguan
AR|Argentina|Argentine,Argentinian,Argentines,Buenos Aires,Milei
AM|Armenia|Armenian,Armenians,Yerevan
AU|Australia|Australian,Australians,Sydney,Melbourne,Canberra,Queensland,NSW
AT|Austria|Austrian,Austrians,Vienna
AZ|Azerbaijan|Azerbaijani,Azeri,Baku
BS|Bahamas|Bahamian,Bahamians,Nassau
BH|Bahrain|Bahraini,Bahrainis,Manama
BD|Bangladesh|Bangladeshi,Bangladeshis,Dhaka
BB|Barbados|Barbadian,Barbadians,Bridgetown
BY|Belarus|Belarusian,Belarusians,Minsk,Lukashenko
BE|Belgium|Belgian,Belgians,Brussels
BZ|Belize|Belizean,Belizeans,Belmopan
BJ|Benin|Beninese,Cotonou
BT|Bhutan|Bhutanese,Thimphu
BO|Bolivia|Bolivian,Bolivians,La Paz
BA|Bosnia and Herzegovina|Bosnia,Bosnian,Bosnians,Sarajevo,Republika Srpska
BW|Botswana|Batswana,Gaborone
BR|Brazil|Brazilian,Brazilians,Brasilia,Rio de Janeiro,Sao Paulo,Lula,Bolsonaro
BN|Brunei|Bruneian,Bandar Seri Begawan
BG|Bulgaria|Bulgarian,Bulgarians,Sofia
BF|Burkina Faso|Burkinabe,Ouagadougou
BI|Burundi|Burundian,Burundians,Bujumbura
KH|Cambodia|Cambodian,Cambodians,Phnom Penh
CM|Cameroon|Cameroonian,Cameroonians,Yaounde,Douala
CA|Canada|Canadian,Canadians,Ottawa,Toronto,Ontario,Quebec,Alberta,British Columbia
CV|Cape Verde|Cabo Verde,Cape Verdean,Praia
CF|Central African Republic|Bangui
TD|Chad|Chadian,Chadians,N'Djamena
CL|Chile|Chilean,Chileans,Santiago
CN|China|Chinese,Beijing,Shanghai,Hong Kong,Xi Jinping
CO|Colombia|Colombian,Colombians,Bogota
KM|Comoros|Comorian,Comorians,Moroni
CG|Republic of the Congo|Congo-Brazzaville,Brazzaville
CD|DR Congo|DRC,Democratic Republic of Congo,Democratic Republic of the Congo,Congolese,Kinshasa,Goma,M23
CR|Costa Rica|Costa Rican,Costa Ricans
CI|Ivory Coast|Cote d'Ivoire,Côte d'Ivoire,Ivorian,Ivorians,Abidjan
HR|Croatia|Croatian,Croatians,Zagreb
CU|Cuba|Cuban,Cubans,Havana
CY|Cyprus|Cypriot,Cypriots,Nicosia
CZ|Czechia|Czech Republic,Czech,Czechs,Prague
DK|Denmark|Danish,Danes,Copenhagen,Greenland
DJ|Djibouti|Djiboutian
DM|Dominica|Roseau
DO|Dominican Republic|Santo Domingo
EC|Ecuador|Ecuadorian,Ecuadorians,Quito,Guayaquil
EG|Egypt|Egyptian,Egyptians,Cairo
SV|El Salvador|Salvadoran,Salvadorans,Bukele
GQ|Equatorial Guinea|Equatoguinean,Malabo
ER|Eritrea|Eritrean,Eritreans,Asmara
EE|Estonia|Estonian,Estonians,Tallinn
SZ|Eswatini|Swaziland,Swazi,Mbabane
ET|Ethiopia|Ethiopian,Ethiopians,Addis Ababa,Tigray
FJ|Fiji|Fijian,Fijians,Suva
FI|Finland|Finnish,Finns,Helsinki
FR|France|French,Paris,Macron
GA|Gabon|Gabonese,Libreville
GM|Gambia|Gambian,Gambians,Banjul
GE|Georgia|Georgian,Georgians,Tbilisi
DE|Germany|German,Germans,Berlin,Munich
GH|Ghana|Ghanaian,Ghanaians,Accra
GR|Greece|Greek,Greeks,Athens
GD|Grenada|Grenadian,Grenadians
GT|Guatemala|Guatemalan,Guatemalans
GN|Guinea|Guinean,Guineans,Conakry
GW|Guinea-Bissau|Guinea Bissau,Bissau
GY|Guyana|Guyanese
HT|Haiti|Haitian,Haitians,Port-au-Prince
HN|Honduras|Honduran,Hondurans,Tegucigalpa
HU|Hungary|Hungarian,Hungarians,Budapest
IS|Iceland|Icelandic,Icelanders,Reykjavik
IN|India|Indian,Indians,New Delhi,Delhi,Mumbai,Modi,Bengaluru,Kolkata
ID|Indonesia|Indonesian,Indonesians,Jakarta,Bali
IR|Iran|Iranian,Iranians,Tehran
IQ|Iraq|Iraqi,Iraqis,Baghdad
IE|Ireland|Irish,Dublin
IL|Israel|Israeli,Israelis,Tel Aviv,Netanyahu,IDF
IT|Italy|Italian,Italians,Rome,Milan,Meloni
JM|Jamaica|Jamaican,Jamaicans
JP|Japan|Japanese,Tokyo,Osaka
JO|Jordan|Jordanian,Jordanians,Amman
KZ|Kazakhstan|Kazakh,Kazakhs,Astana,Almaty
KE|Kenya|Kenyan,Kenyans,Nairobi,Mombasa
KI|Kiribati|I-Kiribati,Tarawa
KW|Kuwait|Kuwaiti,Kuwaitis
KG|Kyrgyzstan|Kyrgyz,Bishkek
LA|Laos|Lao PDR,Laotian,Vientiane
LV|Latvia|Latvian,Latvians,Riga
LB|Lebanon|Lebanese,Beirut,Hezbollah
LS|Lesotho|Basotho,Maseru
LR|Liberia|Liberian,Liberians,Monrovia
LY|Libya|Libyan,Libyans,Tripoli,Benghazi
LI|Liechtenstein|Vaduz
LT|Lithuania|Lithuanian,Lithuanians,Vilnius
LU|Luxembourg|Luxembourgish
MG|Madagascar|Malagasy,Antananarivo
MW|Malawi|Malawian,Malawians,Lilongwe,Blantyre
MY|Malaysia|Malaysian,Malaysians,Kuala Lumpur
MV|Maldives|Maldivian,Maldivians,Malé
ML|Mali|Malian,Malians,Bamako
MT|Malta|Maltese,Valletta
MH|Marshall Islands|Marshallese,Majuro
MR|Mauritania|Mauritanian,Mauritanians,Nouakchott
MU|Mauritius|Mauritian,Mauritians,Port Louis
MX|Mexico|Mexican,Mexicans,Sheinbaum
FM|Micronesia|Micronesian,Pohnpei,Chuuk
MD|Moldova|Moldovan,Moldovans,Chisinau
MC|Monaco|Monegasque,Monte Carlo
MN|Mongolia|Mongolian,Mongolians,Ulaanbaatar
ME|Montenegro|Montenegrin,Montenegrins,Podgorica
MA|Morocco|Moroccan,Moroccans,Rabat,Casablanca
MZ|Mozambique|Mozambican,Mozambicans,Maputo
MM|Myanmar|Burma,Burmese,Yangon,Rohingya
NA|Namibia|Namibian,Namibians,Windhoek
NR|Nauru|Nauruan,Naoero
NP|Nepal|Nepali,Nepalese,Kathmandu
NL|Netherlands|Dutch,Amsterdam,The Hague
NZ|New Zealand|New Zealander,New Zealanders,Auckland,Wellington
NI|Nicaragua|Nicaraguan,Nicaraguans,Managua
NE|Niger|Nigerien,Nigeriens,Niamey
NG|Nigeria|Nigerian,Nigerians,Lagos,Abuja,Tinubu
KP|North Korea|North Korean,North Koreans,Pyongyang,Kim Jong Un
MK|North Macedonia|Macedonian,Macedonians,Skopje
NO|Norway|Norwegian,Norwegians,Oslo
OM|Oman|Omani,Omanis,Muscat
PK|Pakistan|Pakistani,Pakistanis,Islamabad,Karachi,Lahore
PW|Palau|Palauan,Palauans
PS|Palestine|Palestinian,Palestinians,Gaza,West Bank,Hamas
PA|Panama|Panamanian,Panamanians
PG|Papua New Guinea|PNG,Port Moresby,Bougainville
PY|Paraguay|Paraguayan,Paraguayans,Asuncion
PE|Peru|Peruvian,Peruvians,Lima
PH|Philippines|Philippine,Filipino,Filipinos,Manila,Marcos,Duterte
PL|Poland|Polish,Poles,Warsaw
PT|Portugal|Portuguese,Lisbon
QA|Qatar|Qatari,Qataris,Doha
RO|Romania|Romanian,Romanians,Bucharest
RU|Russia|Russian,Russians,Moscow,Putin,Kremlin
RW|Rwanda|Rwandan,Rwandans,Kigali,Kagame
KN|Saint Kitts and Nevis|St Kitts and Nevis,St. Kitts and Nevis,St Kitts,St. Kitts,Nevis,Basseterre
LC|Saint Lucia|St Lucia,St. Lucia,Saint Lucian,Castries
VC|Saint Vincent and the Grenadines|St Vincent and the Grenadines,St. Vincent and the Grenadines,Grenadines,SVG,Vincentian,Vincentians,Kingstown
WS|Samoa|Samoan,Samoans,Apia
SM|San Marino|Sammarinese
ST|São Tomé and Príncipe|Sao Tome and Principe,Sao Tome,São Tomé
SA|Saudi Arabia|Saudi,Saudis,Riyadh,Jeddah
SN|Senegal|Senegalese,Dakar
RS|Serbia|Serbian,Serbians,Serbs,Belgrade,Vucic
SC|Seychelles|Seychellois
SL|Sierra Leone|Sierra Leonean,Sierra Leoneans,Freetown
SG|Singapore|Singaporean,Singaporeans
SK|Slovakia|Slovak,Slovaks,Bratislava,Fico
SI|Slovenia|Slovenian,Slovenians,Slovene,Ljubljana
SB|Solomon Islands|Solomon Islander,Solomon Islanders,Solomons,Honiara
SO|Somalia|Somali,Somalis,Mogadishu,Somaliland,al-Shabaab
ZA|South Africa|South African,South Africans,Johannesburg,Cape Town,Pretoria,Durban,Ramaphosa
KR|South Korea|South Korean,South Koreans,Korean,Seoul
SS|South Sudan|South Sudanese,Juba
ES|Spain|Spanish,Spaniards,Madrid,Barcelona
LK|Sri Lanka|Sri Lankan,Sri Lankans,Colombo
SD|Sudan|Sudanese,Khartoum,Darfur,El Fasher,RSF
SR|Suriname|Surinamese,Paramaribo
SE|Sweden|Swedish,Swedes,Stockholm
CH|Switzerland|Swiss,Geneva,Zurich
SY|Syria|Syrian,Syrians,Damascus,Aleppo
TW|Taiwan|Taiwanese,Taipei
TJ|Tajikistan|Tajik,Tajiks,Dushanbe
TZ|Tanzania|Tanzanian,Tanzanians,Dar es Salaam,Zanzibar,Dodoma
TH|Thailand|Thai,Thais,Bangkok,Phuket
TL|Timor-Leste|East Timor,Timor Leste,Timorese,Dili
TG|Togo|Togolese,Lomé
TO|Tonga|Tongan,Tongans,Nuku'alofa
TT|Trinidad and Tobago|Trinidad,Tobago,Trinidadian,Trinidadians
TN|Tunisia|Tunisian,Tunisians,Tunis
TR|Turkey|Türkiye,Turkiye,Turkish,Turks,Ankara,Istanbul,Erdogan
TM|Turkmenistan|Turkmen,Ashgabat
TV|Tuvalu|Tuvaluan,Tuvaluans,Funafuti
UG|Uganda|Ugandan,Ugandans,Kampala,Museveni
UA|Ukraine|Ukrainian,Ukrainians,Kyiv,Kiev,Kharkiv,Odesa,Zelensky,Zelenskyy
AE|United Arab Emirates|UAE,Emirati,Emiratis,Dubai,Abu Dhabi
GB|United Kingdom|UK,U.K.,Britain,British,Britons,England,Scotland,Scottish,Wales,Welsh,Northern Ireland,London
US|United States|US,U.S.,USA,America,American,Americans,Trump,White House,Washington,New York,Texas,Florida,California
UY|Uruguay|Uruguayan,Uruguayans,Montevideo
UZ|Uzbekistan|Uzbek,Uzbeks,Tashkent
VU|Vanuatu|Ni-Vanuatu,Port Vila
VA|Vatican City|Vatican,Holy See,Pope
VE|Venezuela|Venezuelan,Venezuelans,Caracas
VN|Vietnam|Vietnamese,Hanoi,Ho Chi Minh City
XK|Kosovo|Kosovar,Kosovars,Pristina
YE|Yemen|Yemeni,Yemenis,Houthi,Houthis,Sanaa
ZM|Zambia|Zambian,Zambians,Lusaka
ZW|Zimbabwe|Zimbabwean,Zimbabweans,Harare
XJ|Kashmir|Kashmiri,Kashmiris,J&K,AJK,PoJK,PoK,IIOJK,Srinagar,Jammu,Muzaffarabad,Gilgit,Baltistan,Skardu,Ladakh,Pulwama,Anantnag,Baramulla,Pahalgam,Kishtwar`;

export const COUNTRIES = TABLE.trim().split('\n').map((line) => {
  const [code, name, words] = line.split('|');
  return { code, name, words: [name, ...(words ? words.split(',') : [])] };
});

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const owner = new Map();
for (const c of COUNTRIES) for (const w of c.words) owner.set(w, c.code);
// Longest first, so "South Sudan" wins over "Sudan" and "Guinea-Bissau" over "Guinea".
const PATTERN = new RegExp(
  `(?<![\\p{L}\\p{N}])(?:${[...owner.keys()].sort((a, b) => b.length - a.length).map(escape).join('|')})(?![\\p{L}\\p{N}])`, 'gu');
// Phrases that contain a country word but are not about that country.
const DECOYS = /New Mexico|Niger State|Niger Tornadoes|Niger Delta|Iceland (?:shoppers|stores?|supermarkets?)|Morrisons and Iceland|Iceland Foods|Papua New Guinea(?=n)|Guinea (?:pigs?|fowls?)|Turkey (?:dinner|recipe|sandwich|day)|Michael Jordan|Jordan Peterson|French (?:fries|toast|press)|Danish pastry|Latin America|North America|South America|Central America|Panama City Beach|Paris Hilton|Lebanon,? (?:Pa|Pennsylvania|Ohio|Tennessee|Oregon|Indiana)|Cuba,? Missouri|Native American|Washington Post|New York Times/g;

/** Countries named in a headline, in order of appearance. */
export function countriesIn(title) {
  const found = [];
  const text = title.replace(DECOYS, (m) => (m === 'Papua New Guinea' ? m : ' '));
  for (const [word] of text.matchAll(PATTERN)) if (!found.includes(owner.get(word))) found.push(owner.get(word));
  return found;
}
