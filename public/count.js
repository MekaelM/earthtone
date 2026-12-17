/**
 * Counts visits, without cookies and without knowing who anyone is. The site's own GitHub project holds a few tiny files,
 * and GitHub counts how often each is downloaded. This loads one, so the count goes up. Nothing about the visitor is added.
 * Opening the site once with ?me leaves that browser out from then on (?me=off counts it again).
 */
const FILES = 'https://github.com/MekaelM/earthtone/releases/download/counts/';
const LIVE = 'mekaelm.github.io', NEW_VISIT = 30 * 60e3;

/** Which counts go up for this page load. */
export function due({ host, agent, mine, seen, last, now, referrer, small }) {
  if (mine || host !== LIVE || /bot|crawl|spider|headless|lighthouse|preview/i.test(agent)) return [];
  if (seen && now - last < NEW_VISIT) return [];
  const list = ['visit'];
  if (!seen) {
    list.push('visitor');
    if (small) list.push('phone');
    if (/(^|\.)linkedin\.com$|^lnkd\.in$/.test(referrer)) list.push('linkedin');
  }
  return list;
}

export function count(tell) {
  try {
    const asked = new URLSearchParams(location.search).get('me');
    if (asked !== null) {
      if (asked === 'off') localStorage.removeItem('me'); else localStorage.setItem('me', '1');
      history.replaceState(null, '', location.pathname + location.hash);
      tell(asked === 'off' ? 'This browser is counted as a visitor again.' : 'This browser is yours, so its visits are not counted.');
    }
    const now = Date.now(), last = Number(localStorage.getItem('lastVisit')) || 0;
    let referrer = ''; try { referrer = new URL(document.referrer).hostname; } catch { /* came here directly */ }
    const list = due({ host: location.hostname, agent: navigator.userAgent, mine: !!localStorage.getItem('me'), seen: last > 0, last, now, referrer, small: matchMedia('(max-width: 47rem)').matches });
    localStorage.setItem('lastVisit', now);
    for (const name of list) fetch(`${FILES}${name}.txt`, { mode: 'no-cors', cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' }).catch(() => {});
  } catch { /* storage is blocked in this browser, so it can't be counted fairly */ }
}
