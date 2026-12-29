import { leaders, teamSaid, type Team } from '../../shared/scoreboard';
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
/** «Δώσε 2 πόντους στους Αετούς και έναν στους Λέοντες», "a point for every team": all of it, or nothing. */
const LEAD = /^(?:(δωσ(?:ε|εισ|τε)|βαλ(?:ε|εισ|τε)|προσθεσε|give|add|award)|(αφαιρεσ(?:ε|τε)|σβησε|βγαλ(?:ε|τε)|παρ(?:ε|τε)|κοψε|take|remove|subtract|deduct)) (?:απο |from )?/;
const EVERY = /^(?:σε |στ\p{L}+ |απο |to |for |from )?(?:(?:ολ(?:εσ|ουσ|α|οι)|καθε|ολεσ τισ|all|every|each|both|(?:και )?(?:οι |στισ |τισ |στουσ |τουσ )?(?:2|δυο))(?: (?:τισ|τουσ|οι|the|of the))?(?: (?:ομαδ(?:εσ|α)|teams?|groups?))?|everyone|everybody)$/u;
/** A number after the team; «team a» is a team, not one point. */
const LAST = '(\\d+|εναν?|one)';
/** «Οι Αετοί παίρνουν 2 πόντους και οι Λέοντες 1», "the Lions get 2 points and the Eagles lose one": every team said, or nothing. */
function eachGets(t: string, teams: Team[]): VoiceAction | null {
  let sign = 0;
  const read = t.split(/ (?:και|κι|and|αλλα|but|ενω|while) /).map((p) => {
    const m = /^(.+?) (?:(παιρνει|παιρνουν|κερδιζει|κερδιζουν|κερδισ(?:ε|αν)|πηρ(?:ε|αν)|gets?|got|earns?|earned|wins?|won|scores?|scored)|(χανει|χανουν|εχασ(?:ε|αν)|loses?|lost))(?= |$)(.*)$/u.exec(p), rest = m ? m[4] : p;
    if (m) sign = m[2] ? 1 : -1;
    const n = new RegExp(`^${m ? '' : '(.+?)'} ${N}(?: (?:ακομα|ακομη|more|extra))?(?: ${POINTS})?$`).exec(rest);
    return sign && n ? { at: teamSaid(teams, (m ? m[1] : n[1]).replace(/^(?:η|οι|the) /, '')), n: sign * count(m ? n[1] : n[2]) } : null;
  });
  if (read.length < 2 || read.some((x) => !x || x.at < 0 || !x.n || Math.abs(x.n) > 1000) || new Set(read.map((x) => x!.at)).size < read.length) return null;
  return { kind: 'scoreboard', scoreAct: 'add', teams: read.map((x) => teams[x!.at].name), scores: read.map((x) => x!.n) };
}
function several(t: string, teams: Team[]): VoiceAction | null | undefined {
  const lead = LEAD.exec(t), rest = lead ? t.slice(lead[0].length) : t, sign = lead?.[2] ? -1 : 1;
  if (!new RegExp(POINTS).test(rest)) return undefined;
  const bare = (s: string) => s.replace(new RegExp(`(?:^| )${POINTS}(?= |$)`, 'gu'), ' ').replace(/(?:^| )(?:ακομα|ακομη|more|extra|πισω|away)(?= |$)/g, ' ').replace(/\s+/g, ' ').trim();
  const all = new RegExp(`^(?:${N} )?(.+?)(?: (\\d+|εναν?|one|an?))?$`).exec(bare(rest));
  if (all && EVERY.test(all[2])) return { kind: 'scoreboard', scoreAct: 'add', teams: teams.map((x) => x.name), scores: teams.map(() => sign * count(all[1] ?? all[3])) };
  const parts = bare(rest).split(/ (?:και|κι|and|αλλα) |\s*,\s*/).filter(Boolean);
  if (parts.length < 2) return undefined;
  if (!lead) return eachGets(t, teams);
  const read = parts.map((p) => { const m = new RegExp(`^(?:${N}(?: |$))?(.*?)(?: ${LAST})?$`).exec(p)!; return { n: m[1] ?? m[3], at: teamSaid(teams, m[2].replace(/^(?:στ\p{L}+|για|σε|απο|to|for|from) (?:(?:την?|τουσ|τισ|the) )?/u, '')) }; });
  if (read.some((x) => x.at < 0) || new Set(read.map((x) => x.at)).size < read.length) return null;
  // «Δύο στους Αετούς και στους Λέοντες», "teams A and B two points": the number said counts for those without one.
  const scores = read.map((x, i) => sign * count(x.n ?? [...read.slice(0, i)].reverse().find((y) => y.n)?.n ?? read.slice(i).find((y) => y.n)?.n));
  return scores.some((x) => !x || Math.abs(x) > 1000) ? null : { kind: 'scoreboard', scoreAct: 'add', teams: read.map((x) => teams[x.at].name), scores };
}

/** The teams themselves, while the board is open: one more, one less, another name. */
const JOIN = /^(?:προσθεσε|βαλε|φτιαξε|add|create|make)\s+(?:(?:αλλη\s+)?(?:μια|ακομα\s+μια|ακομη\s+μια|μια\s+ακομα|μια\s+ακομη|αλλη)\s+|(?:one\s+more|another|an?(?:\s+new)?|the)\s+|την?\s+)?(?:νεα\s+)?(?:ομαδα|team)(?:\s+(?:με\s+(?:το\s+)?ονομα|που\s+λεγεται|called|named))?(?:\s+[«"“']?(?!στη|στον|to |on )(.+?)[»"”']?)?(?:\s+(?:στη\s+βαθμολογια|στον\s+πινακα|στο\s+σκορ|(?:to|on)\s+the\s+(?:score\s?board|board|score)))?$/du;
const LEAVE = /^(?:βγαλε|σβησε|αφαιρεσε|διαγραψε|remove|delete|drop) (?:την? |τουσ |τισ |τα |το |the )?(.+?)(?: (?:απο (?:τη βαθμολογια|τον πινακα|το σκορ)|(?:from|off) the (?:score ?board|board|score)))?$/;
const CALL = /^(?:μετονομασε|ονομασε|βαφτισε|αλλαξε\s+(?:το\s+)?ονομα\s+(?:σ?τησ?ν?|σ?τουσ?)|rename|call|change\s+the\s+name\s+of)\s+(?:την?\s+|τουσ\s+|the\s+)?(.+?)\s+(?:σε|ωσ|to|as)\s+[«"“']?(.+?)[»"”']?$/du;
const tidyName = (s: string) => named(s.replace(/^(?:τους|τις|την|τη|τα|the)\s+/i, '').trim()).slice(0, 24);
function teamsRule(raw: string, t: string, teams: Team[]): VoiceAction | null {
  const said = raw.trim().replace(/^(?:(?:λούμινα|lumina|παρακαλώ|please)[, ]+)+/i, '').replace(/[.!;?\s]+$/, ''), folded = foldGreek(said);
  type M = RegExpExecArray & { indices: Array<[number, number] | undefined> };
  const join = JOIN.exec(folded) as M | null, call = CALL.exec(folded) as M | null, leave = LEAVE.exec(t);
  if (join) { const name = join.indices[1] ? tidyName(said.slice(...join.indices[1])) : ''; return / (?:και|and) /.test(foldGreek(name)) ? null : { kind: 'scoreboard', scoreAct: 'join', ...(name ? { teams: [name] } : {}) }; }
  if (call && teamSaid(teams, call[1]) >= 0) return { kind: 'scoreboard', scoreAct: 'rename', team: teams[teamSaid(teams, call[1])].name, teams: [tidyName(said.slice(...call.indices[2]!))] };
  // «Σβήσε το 2»: something on the slide, not team 2.
  if (leave && (/^(?:ομαδα|team) /.test(leave[1]) || leave[1].length > 3) && teamSaid(teams, leave[1]) >= 0) return { kind: 'scoreboard', scoreAct: 'leave', team: teams[teamSaid(teams, leave[1])].name };
  return null;
}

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
    const say = !top.length ? (el ? 'Κανείς δεν έχει πόντους ακόμη' : 'Nobody has points yet') : top.length > 1 ? (el ? `Ισοπαλία: ${top.map((x) => x.name).join(', ')}` : `A tie: ${top.map((x) => x.name).join(', ')}`) : el ? `Προηγείται: ${top[0].name}` : `In the lead: ${top[0].name}`;
    return { kind: 'answer', reply: `${say}. (${all})` };
  }
  const more = board && several(t, board.teams);
  if (more !== undefined && board) return more ?? null;
  const change = board && teamsRule(raw, t, board.teams);
  if (change) return change;
  const give = GIVE.exec(t), take = TAKE.exec(t), en = GIVE_EN.exec(t), one = board ? ONE.exec(t) : null, bare = board ? BARE.exec(t) : null, gets = board ? GETS.exec(t) : null, has = board ? HAS.exec(t) : null;
  if (board && has) { const at = board.teams[teamSaid(board.teams, has[1])]; return at ? { kind: 'answer', reply: `${at.name}: ${at.points}` } : null; }
  const [team, points] = give ? [give[2], count(give[1])] : take ? [take[2], -count(take[1])] : en ? [en[1], count(en[2])] : one ? [one[4], count(one[1] ?? one[2] ?? one[3])] : bare ? [bare[2], count(bare[1])] : gets ? [gets[1], gets[2] ? -count(gets[3]) : count(gets[3])] : [];
  if (!team || !points || Math.abs(points) > 1000) return null;
  // «Δώσε έναν βαθμό στον Νίκο», with no such team: about a student, not the board.
  const known = board ? teamSaid(board.teams, team) >= 0 : /^(?:την? )?(?:ομαδα|team|group) /.test(team);
  return known ? { kind: 'scoreboard', scoreAct: 'add', team, score: points } : null;
}
