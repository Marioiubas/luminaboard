import { leaders, teamSaid } from '../../shared/scoreboard';
import type { RoomState, VoiceAction } from '../../shared/types';
import { clean } from './exactWords';
import { foldGreek } from './voiceRulesEl';

/** The scoreboard of the teams: started, points given and taken, who is ahead. */
const PLEASE = /^(?:(?:lumina|λουμινα|παρακαλω|please|μπορεισ να|can you|could you) )+/;
const BOARD = '(?:πινακα (?:βαθμολογιασ|σκορ|πουντων|ποντων)|βαθμολογια(?: ομαδων)?|σκορ|score ?board|score|points board)';
const START = new RegExp(`^(?:(?:βαλε|φτιαξε|ανοιξε|ξεκινα|ξεκινησε|κρατα|κρατησε|φερε|δειξε|start|make|open|show|keep|put up|create|set up|add)(?: (?:μου|μασ|us|me))? )?(?:εναν? |το |τη |a |the )?${BOARD}(?: (?:για|των|με|for|with))?(?: (\\d) (?:ομαδ(?:εσ|ων)|teams|groups)|(?: τισ| the)? (?:ομαδ(?:εσ|ων)|teams|groups))?$`);
const NAMED = /^(?:(?:βάλε|φτιάξε|άνοιξε|ξεκίνα|ξεκίνησε|κράτα|start|make|open|keep|create|set up)\s+)?(?:έναν?\s+|τη\s+|το\s+|a\s+|the\s+)?(?:πίνακα\s+(?:βαθμολογίας|σκορ|πόντων)|βαθμολογία|σκορ|score\s?board|score)\s+(?:για|με|for|with)\s+(?:(?:τις\s+ομάδες|τους|τις|the\s+teams|teams|ομάδες)\s+)?(.+)$/iu;
const POINTS = '(?:ποντ(?:ο|ουσ|οι)|βαθμ(?:ο|ουσ)|points?)', N = '(\\d+|εναν?|ενα|one|a|an|another|αλλον εναν|ακομα εναν)';
const GIVE = new RegExp(`^(?:δωσ(?:ε|εισ|τε)|βαλ(?:ε|εισ|τε)|προσθεσε|give|add|award)(?: ${N})? ?${POINTS}(?: ακομα)? (?:στ\\p{L}*|για|σε|to|for)(?: την?| τουσ| the)? (.+)$`, 'u');
const GIVE_EN = new RegExp(`^(?:give|award) (.+?) (\\d+|one|a|an|another)(?: more)? points?$`);
const TAKE = new RegExp(`^(?:αφαιρεσ(?:ε|τε)|σβησε|βγαλ(?:ε|τε)|παρ(?:ε|τε)|κοψε|take|remove|subtract|deduct)(?: ${N})? ?${POINTS}(?: (?:πισω|away|off))? (?:απο|from|off)(?: την?| τουσ| the)? (.+)$`, 'u');
const ONE = /^(?:(?:συν|plus|\+) ?(\d+)|(\d+) ποντοι|(\d+) points?) (?:(?:στ\p{L}*|για|to|for) )(.+)$/u;
/** «Η ομάδα Α παίρνει δύο πόντους», "team A gets two points": only while the board is open. */
const GETS = /^(?:η |οι |the )?(.+?) (?:(?:παιρνει|παιρνουν|κερδιζει|κερδιζουν|κερδισε|gets?|got|earns?|earned|wins|won|scores?|scored)|(χανει|χανουν|εχασε|loses?|lost)) (?:(\d+|εναν?|ενα|one|a|another|αλλον εναν) )?(?:ποντ(?:ο|ουσ)|βαθμ(?:ο|ουσ)|points?)$/u;
const BARE = /^(?:(\d+|ενασ|one|another|αλλοσ ενασ) )?(?:ποντ(?:οσ|οι)|βαθμ(?:οσ|οι)|points?) (?:στ\p{L}*|για|to|for)(?: την?| τουσ| the)? (.+)$/u;
const HAS = /^(?:ποσουσ (?:ποντουσ|βαθμουσ) (?:εχει|εχουν|πηρε)|how many points (?:does|do|has|have)) (?:η |οι |the )?(.+?)(?: have| got)?$/u;
const RESET = new RegExp(`^(?:μηδενισε|ξαναρχισε|ξεκινα(?: απο την αρχη)?|reset|clear|zero|restart)(?: (?:το|τη|την|τουσ|the))? (?:${BOARD}|ποντουσ|points|scores?)(?: των ομαδων)?$`);
const STOP = new RegExp(`^(?:κλεισε|βγαλε|κρυψε|μαζεψε|σταματα|τελειωσε|close|hide|remove|stop|end|take down)(?: (?:το|τη|την|τον|the))? ${BOARD}$`);
const WHO = /^(?:ποι(?:οσ|α|οι)(?: ομαδα)? (?:κερδιζει|κερδιζουν|προηγειται|ειναι (?:μπροστα|πρωτη|πρωτοσ)|νικαει|νικα|κερδισε)|(?:τι|ποιο ειναι το) σκορ(?: ειναι| εχουμε)?|ποιο ειναι το σκορ|(?:πεσ|διαβασε)(?: μου| μασ)? το σκορ|(?:who|which team)(?: is|'?s)? ?(?:winning|ahead|leading|won|first)|what(?:'s| is) the score)$/;

/** «για τους Αετούς»: on the board they are «Αετοί». */
const named = (s: string) => s.replace(/ούς$/u, 'οί').replace(/ους$/u, 'οι');
const count = (s?: string) => (s && /^\d+$/.test(s) ? Number(s) : 1);
export function scoreRule(raw: string, room: RoomState): VoiceAction | null {
  const t = clean(raw).replace(PLEASE, ''), board = room.scoreboard, el = room.language !== 'en';
  const start = START.exec(t);
  if (start && t !== 'score' && t !== 'σκορ') { const n = start[1] ? Number(start[1]) : undefined; return n !== undefined && (n < 2 || n > 6) ? null : { kind: 'scoreboard', scoreAct: 'start', ...(n ? { count: n } : {}) }; }
  if (RESET.test(t)) return board ? { kind: 'scoreboard', scoreAct: 'reset' } : null;
  if (STOP.test(t)) return board ? { kind: 'scoreboard', scoreAct: 'stop' } : null;
  const said = NAMED.exec(raw.trim().replace(/^(?:(?:λούμινα|lumina|παρακαλώ|please)[, ]+)+/i, '').replace(/[.!;?\s]+$/, ''));
  const teams = said?.[1].split(/\s*,\s*(?:και\s+|and\s+)?|\s+(?:και|and|vs\.?|εναντίον)\s+/iu).map((s) => s.replace(/^[«"“']|[»"”']$/g, '').replace(/^(?:τους|τις|την|τη|the)\s+/i, '').trim()).map(named).filter(Boolean) ?? [];
  if (teams.length >= 2 && teams.length <= 6 && teams.every((s) => s.length <= 24 && !/^\d+$/.test(foldGreek(s)))) return { kind: 'scoreboard', scoreAct: 'start', teams };
  if (WHO.test(t)) {
    if (!board) return null;
    const all = board.teams.map((x) => `${x.name} ${x.points}`).join(', '), top = leaders(board.teams);
    const say = !top.length ? (el ? 'Κανείς δεν έχει πόντους ακόμη' : 'Nobody has points yet') : top.length > 1 ? (el ? `Ισοπαλία: ${top.map((x) => x.name).join(', ')}` : `A tie: ${top.map((x) => x.name).join(', ')}`) : el ? `Προηγείται: ${top[0].name}` : `${top[0].name} is ahead`;
    return { kind: 'answer', reply: `${say}. (${all})` };
  }
  const give = GIVE.exec(t), take = TAKE.exec(t), en = GIVE_EN.exec(t), one = board ? ONE.exec(t) : null, bare = board ? BARE.exec(t) : null, gets = board ? GETS.exec(t) : null, has = board ? HAS.exec(t) : null;
  if (board && has) { const at = board.teams[teamSaid(board.teams, has[1])]; return at ? { kind: 'answer', reply: `${at.name}: ${at.points}` } : null; }
  const [team, points] = give ? [give[2], count(give[1])] : take ? [take[2], -count(take[1])] : en ? [en[1], count(en[2])] : one ? [one[4], count(one[1] ?? one[2] ?? one[3])] : bare ? [bare[2], count(bare[1])] : gets ? [gets[1], gets[2] ? -count(gets[3]) : count(gets[3])] : [];
  if (!team || !points || Math.abs(points) > 1000) return null;
  // «Δώσε έναν βαθμό στον Νίκο», with no such team: about a student, not the board.
  const known = board ? teamSaid(board.teams, team) >= 0 : /^(?:την? )?(?:ομαδα|team|group) /.test(team);
  return known ? { kind: 'scoreboard', scoreAct: 'add', team, score: points } : null;
}
