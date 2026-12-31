import type { RoomState, VoiceAction } from '../../shared/types';
import { clean } from './exactWords';

/** The class timer in the words teachers use: how long, more or less time, a pause, going on. */
const PLEASE = /^(?:(?:lumina|λουμινα|παρακαλω|please|ok|οκ|can you|could you|μπορεισ να) )+/;
const NUM = '(\\d+(?:\\.\\d+)?)';
const H = '(?:hours?|ωρ(?:α|εσ))', M = '(?:minutes?|mins?|λεπτ(?:α|ο|ων)|λεφτα)', S = '(?:seconds?|secs?|δευτερ(?:ολεπτ(?:α|ο|ων)|α))';
const LENGTH = new RegExp(`^(?:${NUM}[ -]?${H})?(?:(?: (?:and |και )?)?${NUM}[ -]?${M})?(?:(?: (?:and |και )?)?${NUM}[ -]?${S})?$`);
const MOST = 3 * 3600;

/** «ενάμισι λεπτό», "2 minutes and 30 seconds", "1:30", "half a minute": in seconds. */
export function lengthSaid(said: string): number | null {
  const t = said
    .replace(/^(?:half an? |(?:a )?half |μιση |μισο )(?=\p{L})/u, '0.5 ')
    .replace(/^(?:an?|one|ενα|μια|εναν) (?=\p{L})/u, '1 ')
    .replace(/(\d+) (?:and a half|και μισ[οαη])[ -](?=\p{L})/u, '$1.5 ')
    .replace(new RegExp(`(\\d+)([ -](?:${H}|${M})) (?:and a half|και μισ[οαη])$`), '$1.5$2');
  const m = LENGTH.exec(t);
  if (!m || !(m[1] || m[2] || m[3])) return null;
  const s = Math.round(Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0));
  return s > 0 ? s : null;
}

/** "1:30" is minutes and seconds here: a class timer is never set for one and a half hours that way. */
const words = (raw: string) => clean(raw.replace(/(?<![\d:.,])(\d{1,3}):([0-5]\d)(?![\d:])/g, '$1 λεπτα $2 δευτερολεπτα')).replace(PLEASE, '');

const TIMER = '(?:timer|countdown|χρονομετρο|αντιστροφη μετρηση)';
const DO = '(?:(?:start|set|put on|give (?:them|us|everyone)|make|(?:βαλ|ξεκιν|ξεκινησ|δωσ)(?:ε|α|εισ|τε)(?: (?:τουσ|μασ|μου))?) )';
const START = new RegExp(`^${DO}?(?:(?:the|to|το|ενα|a) )?${TIMER} (?:(?:for|of|to|at|για|στα|στο|σε) )?(.+)$|^${DO}?(?:a |ενα )?(.+?)[ -]${TIMER}$|^${DO}?(.+)$`);

const ON = '(?:the |το |τον )?(?:timer|countdown|clock|χρονομετρο|χρονο)';
const BRIEFLY = '(?: (?:for (?:a|one) (?:moment|second|bit|little|while)|για (?:λιγο|μια στιγμη|1 λεπτο)|(?:για )?μια στιγμη|προσωρινα|λιγο))';
const PAUSE = new RegExp(`^(?:(?:pause|freeze|hold|παγωσ(?:ε|τε)|κρατ(?:α|ησε|ηστε)) ${ON}${BRIEFLY}?|(?:stop|σταματ(?:α|ησε|ηστε)) (?:${ON}${BRIEFLY}|για λιγο ${ON})|(?:put |κανε |βαλε )?(?:παυση|pause)(?: στο| του| στον)? (?:χρονομετρου?|χρονου?|timer)|(?:put )?${ON} (?:on (?:pause|hold)|σε παυση)|(?:βαλε|κανε) ${ON} (?:σε )?παυση)$`);
const RESUME = new RegExp(`^(?:(?:resume|unpause|unfreeze|continue|συνεχισ(?:ε|τε)|ξεπαγωσ(?:ε|τε)) (?:with )?${ON}|(?:ξεκιν(?:α|ησε)|βαλε|αρχισε) (?:(?:παλι|ξανα) ${ON}|${ON} (?:παλι|ξανα))|(?:start|let) ${ON} (?:again|running again|go on|continue)|(?:βγαλε|παρε) (?:την παυση|${ON}) απο (?:το χρονομετρο|την παυση))$`);

const MORE = /^(?:(?:(?:δωσε|βαλε|προσθεσε|κανε)(?: τουσ| μασ| στα παιδια)? )?(?:αλλα|αλλο|αλλη|ακομα|ακομη) (.+)|(?:δωσε|βαλε|προσθεσε)(?: τουσ| μασ| στα παιδια)? (.+) (?:ακομα|ακομη|παραπανω|επιπλεον)|προσθεσε (.+)|(?:(?:give|allow) (?:them|us|everyone) |add )?(\S+|half a|1 and a half) (?:more|extra) (.+)|(?:give|allow) (?:them|us|everyone) (.+) more|(?:give (?:them|us|everyone) another|add) (.+)|(.+) (?:ακομα|ακομη|παραπανω|επιπλεον|more|extra))$/;
const LESS = /^(?:(?:κοψε|βγαλε|αφαιρεσε) (.+)|(?:take|cut|remove|subtract) (?:off )?(.+?)(?: off)?|(.+) (?:λιγοτερ[οα]|less))$/;
const AT_IT = new RegExp(` (?:(?:to|on|from|off) (?:the timer|the clock)|(?:στο|απο το) χρονομετρο|(?:στον|απο τον) χρονο)$`);

/** More or less time on the timer that is on, paused or running. With none on, "two more minutes" starts one of two. */
export function adjustTimer(text: string, room: Pick<RoomState, 'classTimer'>): VoiceAction | null {
  const t = words(text).replace(AT_IT, '');
  const more = MORE.exec(t), less = more ? null : LESS.exec(t);
  const said = more ? (more[4] ? `${more[4]} ${more[5]}` : more.slice(1).find(Boolean)) : less?.slice(1).find(Boolean);
  const by = said ? lengthSaid(said) : null;
  if (!by) return null;
  const timer = room.classTimer;
  if (!timer) return less ? { kind: 'none', reply: 'No timer is running.' } : { kind: 'start_timer', seconds: Math.min(by, MOST) };
  const left = timer.running && timer.endsAt ? Math.max(0, Math.round((timer.endsAt - Date.now()) / 1000)) : timer.remainingSeconds;
  if (less && left - by < 1) return left ? { kind: 'stop_timer' } : { kind: 'none', reply: 'No timer is running.' };
  return { kind: 'adjust_timer', seconds: less ? -by : by };
}

/** A pause, going on, or a timer whose length is said in two parts or with a half. */
export function timerRule(text: string): VoiceAction | null {
  const t = words(text);
  if (PAUSE.test(t)) return { kind: 'pause_timer' };
  if (RESUME.test(t)) return { kind: 'resume_timer' };
  const m = START.exec(t), said = m?.[1] ?? m?.[2] ?? m?.[3], s = said ? lengthSaid(said) : null;
  // Hours without the word "timer" may be about something else.
  if (!s || (m![3] && new RegExp(H).test(said!))) return null;
  return { kind: 'start_timer', seconds: Math.min(s, MOST) };
}
