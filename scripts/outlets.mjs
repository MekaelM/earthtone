// Which country a news site is based in.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { COUNTRIES } from './countries.mjs';

// Web endings that are sold worldwide and say nothing about where an outlet is.
const GLOBAL_TLDS = new Set(['CO', 'TV', 'IO', 'ME', 'AI', 'LA', 'WS', 'FM', 'CC', 'TO', 'AG', 'SC', 'ST', 'CD', 'DJ', 'BZ', 'MN', 'VC', 'GG', 'TK', 'ML', 'GA', 'CF', 'GQ', 'PW', 'EU', 'SO', 'GD', 'LC', 'MU', 'TL']);
// Checked by hand, because the web ending doesn't say.
const CHECKED = {
  BS: 'tribune242.com thenassauguardian.com',
  SC: 'nation.sc',
  LR: 'frontpageafricaonline.com',
  FJ: 'fijivillage.com',
  GY: 'kaieteurnewsonline.com',
  WS: 'samoaobserver.ws',
  KZ: 'astanatimes.com',
  MT: 'timesofmalta.com',
  TT: 'trinidadexpress.com',
  AU: 'afr.com',
  ZA: 'news24.com enca.com kickoff.com',
  US: 'nytimes.com washingtonpost.com cnn.com foxnews.com nbcnews.com cbsnews.com abcnews.com apnews.com usatoday.com wsj.com npr.org politico.com newsweek.com time.com nypost.com latimes.com cnbc.com bloomberg.com telemundohouston.com univision.com'
    + ' 247wallst.com 2news.com abqjournal.com actionnewsjax.com adn.com ajc.com alternet.org argusleader.com arkansasonline.com arstechnica.com axios.com azcentral.com bakersfieldnow.com baltimoresun.com barrons.com billingsgazette.com bismarcktribune.com bostonglobe.com bostonherald.com bozemandailychronicle.com breitbart.com businessinsider.com buzzfeednews.com capitalgazette.com charlotteobserver.com chicagotribune.com chron.com cincinnati.com citizensvoice.com civilbeat.org cleveland.com click2houston.com clickondetroit.com clickorlando.com cnet.com commercialappeal.com courant.com courier-journal.com csmonitor.com dailyadvance.com dailycaller.com dailygazette.com dailykos.com dailywire.com dallasnews.com defensenews.com democracynow.org democratandchronicle.com denverpost.com deseret.com desmoinesregister.com detroitnews.com dispatch.com durangoherald.com eastbaytimes.com espn.com expressnews.com fingerlakes1.com fool.com forbes.com foreignaffairs.com foreignpolicy.com fortune.com freep.com fresnobee.com goskagit.com hawaiinewsnow.com hollywoodreporter.com houstonchronicle.com huffpost.com idahopress.com idahostatejournal.com idahostatesman.com indystar.com inquirer.com insurancejournal.com investors.com jacksonville.com jsonline.com kansas.com kansascity.com kdhnews.com lasvegassun.com leadertelegram.com local10.com madison.com marketwatch.com mcall.com mercurynews.com miamiherald.com midmichigannow.com military.com mlive.com motherjones.com ms.now msnbc.com mymotherlode.com nationalreview.com newrepublic.com news-gazette.com news4jax.com newsbusters.org newsday.com newsmax.com newsnationnow.com newsobserver.com newyorker.com nj.com nola.com northjersey.com nvdaily.com nydailynews.com oann.com ocregister.com oklahoman.com omaha.com oregonlive.com orlandosentinel.com palmbeachpost.com pbs.org pennlive.com people.com pilotonline.com politicalwire.com post-gazette.com postandcourier.com pressherald.com propublica.org providencejournal.com rawstory.com reason.com redstate.com reflector.com reporterherald.com republicanherald.com reviewjournal.com richmond.com rockymounttelegram.com rollcall.com rollingstone.com sacbee.com salon.com sandiegouniontribune.com santafenewmexican.com scrippsnews.com seattletimes.com sfchronicle.com sfgate.com sitkasentinel.com slate.com sltrib.com spokesman.com star-telegram.com staradvertiser.com startribune.com statesman.com stltoday.com stripes.com sun-sentinel.com suntimes.com syracuse.com tampabay.com techcrunch.com tennessean.com texarkanagazette.com the-messenger.com theadvocate.com theatlantic.com theblaze.com thedailybeast.com theepochtimes.com thefederalist.com thegazette.com thehill.com theintercept.com thestate.com thetimes-tribune.com theverge.com timesunion.com townhall.com triblive.com tucson.com tulsaworld.com turnto10.com twincities.com ukiahdailyjournal.com unionleader.com variety.com vice.com vox.com washingtonexaminer.com washingtontimes.com winknews.com wired.com',
  GB: 'dailymail.com heraldscotland.com thenational.scot theneweuropean.co.uk bbc.com theguardian.com reuters.com economist.com middleeasteye.net aawsat.com', QA: 'aljazeera.com aljazeera.net thepeninsulaqatar.com', PS: 'alquds.com palinfo.com wafa.ps',
  AE: 'thenationalnews.com gulfnews.com emaratalyoum.com khaleejtimes.com', SA: 'arabnews.com alriyadh.com slaati.com', OM: 'timesofoman.com', KW: 'arabtimesonline.com', BH: 'akhbar-alkhaleej.com',
  EG: 'vetogate.com shorouknews.com elwatannews.com almasryalyoum.com youm7.com el-balad.com', JO: 'ammonnews.net jo24.net sarayanews.com alanbatnews.net', LB: 'naharnet.com lebanon24.com anbaaonline.com tayyar.org saidaonline.com libnanews.com',
  IL: 'jpost.com haaretz.com ynetnews.com timesofisrael.com israelnationalnews.com bokra.net', IQ: 'kitabat.com', LY: 'libyaakhbar.com akhbarlibya24.net', YE: 'almontasaf.net alwahdawi.net', TR: 'hurriyetdailynews.com dailysabah.com',
  MA: 'hespress.com yabiladi.com akhbarona.com ahdath.info lavieeco.com bladi.net', DZ: 'echoroukonline.com ennaharonline.com tsa-algerie.com lexpressiondz.com', TN: 'webmanagercenter.com leconomistemaghrebin.com tuniscope.com',
  PK: 'dawn.com aaj.tv arynews.tv geo.tv dunyanews.tv pakobserver.net thefrontierpost.com thenews.com.pk javedch.com', IN: 'indiatimes.com hindustantimes.com thehindu.com thehindubusinessline.com business-standard.com tribuneindia.com livemint.com newindianexpress.com moneycontrol.com outlookindia.com deccanchronicle.com rediff.com dailypioneer.com indianexpress.com ndtv.com news18.com',
  BD: 'bdnews24.com thedailystar.net', LK: 'slguardian.org', NP: 'kathmandupost.com', CN: 'xinhuanet.com globaltimes.cn chinadaily.com.cn', TW: 'taipeitimes.com', JP: 'nikkei.com japantoday.com japantimes.co.jp', KR: 'koreaherald.com', SG: 'straitstimes.com asiaone.com channelnewsasia.com',
  MY: 'malaysiakini.com freemalaysiatoday.com', TH: 'bangkokpost.com', ID: 'antaranews.com thejakartapost.com', PH: 'manilatimes.net philstar.com bworldonline.com rappler.com inquirer.net', NG: 'punchng.com premiumtimesng.com thisdaylive.com dailytrust.com vanguardngr.com', GH: 'myjoyonline.com ghanamma.com',
  SN: 'seneweb.com senenews.com senego.com dakaractu.com pressafrik.com leral.net rewmi.com', ML: 'maliactu.net bamada.net malijet.com', BF: 'lefaso.net', CI: 'koaci.com abidjan.net fratmat.info', GN: 'africaguinee.com guineematin.com', GA: 'sonapresse.com gabonreview.com', CD: 'mediacongo.net', BJ: 'lanouvelletribune.info', MR: 'alakhbar.info cridem.org', NE: 'lesahel.org',
  DE: 'dw.com', FR: 'france24.com bfmtv.com lemonde.fr', ES: 'elpais.com lavanguardia.com elconfidencial.com marca.com lasexta.com', IE: 'irishtimes.com irishexaminer.com', PT: 'theportugalnews.com', BE: 'lavenir.net', CY: 'cyprus-mail.com', BG: 'novinite.com', UA: 'kyivpost.com kyivindependent.com', KG: 'akipress.com', TM: 'newscentralasia.net',
  CA: 'nationalpost.com financialpost.com therecord.com thewhig.com brandonsun.com winnipegsun.com thesudburystar.com thepeterboroughexaminer.com lethbridgeherald.com winnipegfreepress.com cp24.com', MX: 'sdpnoticias.com elimparcial.com milenio.com', GT: 'prensalibre.com emisorasunidas.com', SV: 'diario1.com', PA: 'telemetro.com', CU: 'prensa-latina.cu', HT: 'lenouvelliste.com', JM: 'jamaica-gleaner.com jamaicaobserver.com', CO: 'eltiempo.com semana.com larepublica.co elespectador.com noticiasrcn.com', VE: 'globovision.com elnacional.com laverdad.com', EC: 'eluniverso.com', PE: 'elcomercio.pe', BO: 'eju.tv lostiempos.com', CL: 'latercera.com cnnchile.com lacuarta.com', PY: 'ultimahora.com', AR: 'infobae.com clarin.com perfil.com ambito.com mdzol.com',
};
const CODES = new Set(COUNTRIES.map((c) => c.code));
const checked = new Map(Object.entries(CHECKED).flatMap(([code, sites]) => sites.split(' ').filter(Boolean).map((s) => [s, code])));
const known = new Map();
for (const line of gunzipSync(readFileSync(new URL('../model/outlets.txt.gz', import.meta.url))).toString().split('\n')) {
  const [code, ...sites] = line.split(' ');
  for (const site of sites) known.set(site, code);
}

// American stations name their sites after their call letters (wral.com, ksat.com) or network (fox4news.com).
// The shape alone is not proof, so GDELT's guess must say the same.
const STATION = /^(?:[wk][a-z]{2,3}(?:tv|fm|am|radio)?\d{0,2}|(?:my)?(?:abc|nbc|cbs|fox|cw)(?:\d+[a-z]*|local|[a-z]{4,12})|[wk][a-z]{2,3}\d{1,2}|news(?:channel)?\d+[a-z]*)\.(?:com|org|tv)$/;
const american = (site) => STATION.test(site) && known.get(site) === 'US';

/** Only answers when sure: a hand-checked site, a national web ending, or an American station. */
export function outletCountry(site) {
  if (checked.has(site)) return checked.get(site);
  if (american(site)) return 'US';
  const ending = site.split('.').pop().toUpperCase().replace('UK', 'GB');
  return CODES.has(ending) && !GLOBAL_TLDS.has(ending) ? ending : null;
}

// GDELT guesses from what a site writes about, so it is often wrong for international news sites.
// Good enough to find local news for quiet countries, not to tell readers where a site is from.
const MISJUDGED = new Set(['IL', 'SY', 'CN', 'RU']);
export function likelyCountry(site) {
  const guess = known.get(site);
  return outletCountry(site) ?? (guess && !MISJUDGED.has(guess) ? guess : null);
}
