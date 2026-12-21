import type { QuizDelivery, VoiceAction } from '../../shared/types';

/**
 * Instant matches for the commands Greek teachers use most ("Λούμινα, επόμενη διαφάνεια").
 * Speech recognition is inconsistent with accents and final sigma, so every rule runs on a folded
 * copy of the text: lower case, no accents or diaeresis, ς written as σ. The folded copy keeps the
 * same character positions as the original, so text to write on the board is cut from the original
 * with its accents intact.
 */

/** True when the text has Greek letters in it. */
export function hasGreek(text: string): boolean {
  return /[\u0370-\u03ff\u1f00-\u1fff]/.test(text);
}

/** Lower case, no accents, ς → σ, one character for one character. */
export function foldGreek(text: string): string {
  let out = '';
  for (const ch of text) {
    let c = ch.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
    if (c === 'ς') c = 'σ';
    // Keep positions aligned with the original (a character never turns into two).
    out += c.length === ch.length ? c : ch;
  }
  return out;
}

const NUMBER_WORDS_EL: Record<string, number> = {
  ενα: 1, ενασ: 1, μια: 1, μιαν: 1, μισο: 0.5, μιση: 0.5, εναμισι: 1.5, εναμιση: 1.5,
  δυο: 2, τρια: 3, τρεισ: 3, τριων: 3, τεσσερα: 4, τεσσερισ: 4, τεσσαρων: 4, πεντε: 5, εξι: 6, επτα: 7, εφτα: 7,
  οκτω: 8, οχτω: 8, εννεα: 9, εννια: 9, δεκα: 10, εντεκα: 11, δωδεκα: 12, δεκαπεντε: 15,
  εικοσι: 20, τριαντα: 30, σαραντα: 40, πενηντα: 50, εξηντα: 60,
  πρωτη: 1, πρωτο: 1, δευτερη: 2, δευτερο: 2, τριτη: 3, τριτο: 3, τεταρτη: 4, τεταρτο: 4,
  πεμπτη: 5, πεμπτο: 5, εκτη: 6, εβδομη: 7, ογδοη: 8, ενατη: 9, δεκατη: 10, τελευταια: -1, τελευταιο: -1,
};

function toNumberEl(word: string | undefined): number | null {
  if (!word) return null;
  const w = word.trim().replace(',', '.');
  if (/^\d+(\.\d+)?$/.test(w)) return Number(w);
  return w in NUMBER_WORDS_EL ? NUMBER_WORDS_EL[w] : null;
}

const NUM_EL =
  '(\\d+(?:[.,]\\d+)?|ενα|ενασ|μια|μιαν|μισο|μιση|εναμισι|εναμιση|δυο|τριων|τρια|τρεισ|τεσσαρων|τεσσερα|τεσσερισ|πεντε|εξι|επτα|εφτα|οκτω|οχτω|εννεα|εννια|δεκαπεντε|δεκα|εντεκα|δωδεκα|εικοσι|τριαντα|σαραντα|πενηντα|εξηντα)';
const ORD_EL = '(πρωτη|δευτερη|τριτη|τεταρτη|πεμπτη|εκτη|εβδομη|ογδοη|ενατη|δεκατη|τελευταια)';
const SLIDE = '(?:διαφανεια|σελιδα|διαφανεια νουμερο|σελιδα νουμερο)';
const TO = '(?:στη|στην|στο|στον|σε|για|στα|στισ|στουσ)';

/** Polite openings and endings the rules can ignore. */
function stripPolite(t: string): string {
  let prev = '';
  let s = t;
  while (s !== prev) {
    prev = s;
    s = s
      .replace(/^(σε παρακαλω|παρακαλω|μπορεισ να|μπορειτε να|θελω να|θελω|λοιπον|τωρα|και|ελα|ε|εμ|αμ|ας|για)\s+/, '')
      .replace(/\s+(σε παρακαλω|παρακαλω|τωρα)$/, '');
  }
  return s.trim();
}

/** The folded command with punctuation removed and spaces collapsed. */
export function normalizeGreekCommand(raw: string): string {
  return stripPolite(
    foldGreek(raw)
      .replace(/[“”"«»'’]/g, ' ')
      .replace(/[.!?,;:·;]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
  );
}

const DEVICES_EL =
  /\s*(?:και )?(?:στειλε(?: το)?|βαλε(?: το)?|στειλτο|στειλ το)? ?(?:στα|στισ|σε) ?(?:κινητα|συσκευεσ|ταμπλετ|τηλεφωνα|λαπτοπ|υπολογιστεσ|οθονεσ των μαθητων|συσκευεσ των μαθητων|κινητα τουσ|συσκευεσ τουσ)(?: τουσ| των μαθητων)?$/;
const SCREEN_EL = /\s*(?:και )?(?:δειξε(?: το)?|βαλε(?: το)?)? ?(?:στην|στον|σε) (?:οθονη|πινακα|προβολεα|προτζεκτορα|διαδραστικο)$/;

export function splitDeliveryEl(t: string): { rest: string; delivery?: QuizDelivery } {
  if (DEVICES_EL.test(t)) return { rest: t.replace(DEVICES_EL, '').trim(), delivery: 'devices' };
  if (SCREEN_EL.test(t)) return { rest: t.replace(SCREEN_EL, '').trim(), delivery: 'screen' };
  return { rest: t };
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** "την ελεύθερη πτώση" → "ελεύθερη πτώση" (titles and topics read better without the article). */
function dropArticle(s: string): string {
  return s.replace(/^(?:την|τη|το|τον|τα|τισ|τις|τουσ|τους|του|της|η|ο|οι)\s+/i, '').trim();
}

/** Capitalize prose, but leave formulas alone ("υ = υ₀ + α·t" stays lower case). */
function capitalizeProse(s: string): string {
  return /^\p{L}{2,}/u.test(s) ? capitalize(s) : s;
}

export function matchGreekVoiceRule(raw: string): VoiceAction | null {
  const t = normalizeGreekCommand(raw);
  if (!t) return { kind: 'none', reply: 'Say a command after “Lumina”.' };

  if (/^(ναι|ναι ναι|εντα[ξκ]ει|επιβεβαιωση|επιβεβαιωνω|προχωρα|προχωρησε|σωστα|στειλε το|στειλτο|στειλ το|ναι στειλε το|ναι στειλτο|κανε το|οκ|ok|ενταξει στειλε το|μοιρασε το)$/.test(t)) {
    return { kind: 'confirm' };
  }
  if (/^(οχι|ακυρο|ακυρωση|ακυρωσε( το)?|ασ ?το|ασε το|ασ το|ξεχνα το|μη|μην( το κανεισ)?|σταματα|σταματα αυτο|σταματα το)$/.test(t)) return { kind: 'cancel' };

  if (/^(σβησε|καθαρισε|αδειασε|καθαρο)( ολο| ολοκληρο)?( τον| το| τη| την)? (πινακα|πινακα ολο|διαφανεια|σελιδα)( ολο| ολοκληρο)?$|^(σβησε|καθαρισε) (τα )?παντα$/.test(t)) {
    return { kind: 'clear_board' };
  }
  if (/^(αναιρεση|αναιρεσε( το| αυτο)?|παρε το πισω|σβησε το|σβησε αυτο|βγαλε το|γυρνα ενα βημα πισω)$/.test(t)) return { kind: 'undo' };

  if (new RegExp(`^((πηγαινε|παμε|προχωρα|γυρνα) ${TO} )?(την )?επομενη( ${SLIDE})?$|^επομενο$|^μπροστα$|^παρακατω$`).test(t)) {
    return { kind: 'next_slide' };
  }
  if (new RegExp(`^((πηγαινε|παμε|γυρνα) ${TO} )?(την )?προηγουμενη( ${SLIDE})?$|^(γυρνα )?πισω( μια ${SLIDE})?$|^προηγουμενο$`).test(t)) {
    return { kind: 'previous_slide' };
  }
  const ordinal = t.match(new RegExp(`^(?:(?:πηγαινε|παμε|γυρνα|δειξε|ανοιξε|δειξε μου) )?(?:${TO} )?(?:την |τη )?${ORD_EL} ${SLIDE}$`));
  if (ordinal) {
    const n = toNumberEl(ordinal[1]);
    if (n) return { kind: 'go_to_slide', slideNumber: n };
  }
  const goTo = t.match(new RegExp(`^(?:(?:πηγαινε|παμε|γυρνα|δειξε|ανοιξε|δειξε μου|αλλαξε) )?(?:${TO} )?(?:την |τη )?${SLIDE} (?:αριθμοσ |νουμερο )?${NUM_EL}$`));
  if (goTo) {
    const n = toNumberEl(goTo[1]);
    if (n && n >= 1) return { kind: 'go_to_slide', slideNumber: Math.round(n) };
  }

  const newSlide = t.match(
    new RegExp(`^(?:(?:φτιαξε|προσθεσε|ανοιξε|δημιουργησε|βαλε|κανε|θελω|δωσ μου|δωσε μου) )?(?:μια |μιαν )?(?:νεα|καινουρια|καινουργια|κενη|αδεια) ${SLIDE}(?: (?:με τιτλο|που λεγεται|με ονομα|για|σχετικα με|για το|για την|για τα|για τισ) (.+))?$`)
  );
  if (newSlide) {
    const titleFolded = newSlide[1];
    if (titleFolded) {
      // Recover accents and capitals from the original words.
      return { kind: 'new_slide', title: capitalize(dropArticle(recoverOriginal(raw, titleFolded) || titleFolded)).slice(0, 80) };
    }
    return { kind: 'new_slide' };
  }

  if (/^(σταματα|ακυρωσε|μηδενισε|σβησε|κλεισε|τελειωσε) (το )?χρονομετρο$|^σταματα την αντιστροφη μετρηση$/.test(t)) {
    return { kind: 'stop_timer' };
  }
  const timer =
    t.match(new RegExp(`^(?:(?:βαλε|ξεκινα|ξεκινησε|δωσε τουσ|δωσε μασ|δωσε) )?(?:ενα )?(?:χρονομετρο|αντιστροφη μετρηση) (?:για |στα |σε )?${NUM_EL} (λεπτα|λεπτο|λεπτων|δευτερολεπτα|δευτερολεπτο|δευτερολεπτων)$`)) ||
    t.match(new RegExp(`^(?:(?:βαλε|ξεκινα|ξεκινησε|δωσε τουσ|δωσε μασ|δωσε) )?(?:ενα )?(?:χρονομετρο |αντιστροφη μετρηση )?${NUM_EL} (λεπτα|λεπτο|λεπτων|δευτερολεπτα|δευτερολεπτο|δευτερολεπτων)(?: χρονομετρο| αντιστροφη μετρηση)?$`)) ||
    t.match(new RegExp(`^(?:(?:βαλε|ξεκινα|ξεκινησε) )?(?:ενα )?χρονομετρο ${NUM_EL} (λεπτων|δευτερολεπτων)$`));
  if (timer) {
    const n = toNumberEl(timer[1]);
    if (n && n > 0) {
      const seconds = Math.round(/^δευτερ/.test(timer[2]) ? n : n * 60);
      return { kind: 'start_timer', seconds: Math.min(seconds, 3 * 3600) };
    }
  }

  if (/^(σταματα|παψε|κλεισε) (να ακουσ|να ακουεισ|την ακροαση|την ηχογραφηση|το μικροφωνο)( για λιγο)?$|^παυση( ακροασησ)?$|^σιγαση$/.test(t)) {
    return { kind: 'pause_listening' };
  }
  if (/^(τελοσ|τελειωσε|τερματισε|κλεισε|σταματα) (το |του )?(ζωντανο |ζωντανου )?(μαθημα|μαθηματοσ|μαθηματοσ για σημερα)$|^τελοσ μαθηματοσ$/.test(t)) {
    return { kind: 'end_live_lesson' };
  }

  if (/^(δειξε|ανοιξε|πηγαινε στισ|παμε στισ|δειξε μου)( τισ)? (ζωντανεσ )?σημειωσεισ$|^σημειωσεισ$/.test(t)) return { kind: 'show_notes' };
  if (/^(κλεισε|κρυψε|βγεσ απο)( (το|αυτο|αυτα|το κουιζ|το τεστ|το φυλλαδιο|το παραθυρο|τα αποτελεσματα))?$/.test(t)) return { kind: 'close' };

  if (/^(ομαδοποιησε|οργανωσε|ταξινομησε|χωρισε|μαζεψε)( σε ομαδεσ)? (τα |τισ |ολα τα |ολεσ τισ )?(αυτοκολλητα|αυτοκολλητεσ σημειωσεισ|σημειωσεισ|ιδεεσ|χαρτακια|post it)( σε ομαδεσ)?$/.test(t)) {
    return { kind: 'group_stickies' };
  }
  if (/^((φτιαξε|δημιουργησε|κανε|ετοιμασε|γραψε) )?(ενα )?(φυλλαδιο|φυλλο εργασιασ|handout)( μαθηματοσ| του μαθηματοσ| για το μαθημα)?$/.test(t)) {
    return { kind: 'lesson_handout' };
  }

  if (/^(στειλε|μοιρασε|βαλε|στειλ|στειλτο)( το| αυτο| το κουιζ| το τεστ)? (στην ταξη|στουσ μαθητεσ|σε ολουσ|στα παιδια|στα κινητα( τουσ)?|στισ συσκευεσ( τουσ)?|στα ταμπλετ)$/.test(t)) {
    return { kind: 'share_with_class' };
  }
  if (/^(δειξε|αποκαλυψε|πεσ τουσ|δωσε)( τουσ)? (τισ )?(σωστεσ )?(απαντησεισ|λυσεισ)$/.test(t)) return { kind: 'reveal_answers', show: true };
  if (/^(κρυψε|καλυψε) (τισ )?(σωστεσ )?(απαντησεισ|λυσεισ)$/.test(t)) return { kind: 'reveal_answers', show: false };
  // Phase 15: the simple forms of the Phase 14 tools run without the planner.
  if (/^(ζουμ|ζουμαρε|ζουμαρισε|κανε ζουμ|μεγεθυνε|μεγαλωσε)( λιγο)?( (μεσα|μπροστα))?( στον πινακα| στη διαφανεια)?$/.test(t)) return { kind: 'zoom_view', zoom: 'in' };
  if (/^(ζουμ αουτ|σμικρυνε|μικρυνε|απομακρυνε|κανε ζουμ (εξω|αουτ)|ζουμ (εξω|πισω))( λιγο)?$/.test(t)) return { kind: 'zoom_view', zoom: 'out' };
  if (/^(δειξε|δειξε μου|δειξε μασ|φερε)( ολη| ολοκληρη)? (τη|την) (διαφανεια|σελιδα)( ολη| ολοκληρη)?$|^(ολη|ολοκληρη) (η|τη|την) (διαφανεια|σελιδα)$|^(επαναφορα|κανονικο) ζουμ$/.test(t)) return { kind: 'zoom_view', zoom: 'fit' };
  if (/^(καθαρισε|μηδενισε|σβησε|επαναφερε|ξεκαθαρισε)( ολα)? τα (σηματα|σημαδια|χερακια)( των μαθητων| τουσ| ολων)?$/.test(t)) return { kind: 'clear_signals' };

  const { rest: quizText, delivery } = splitDeliveryEl(t);
  const quiz = quizText.match(
    new RegExp(
      `^(?:(?:κανε|φτιαξε|βαλε|δωσε|δωσε τουσ|ετοιμασε|ξεκινα|ξεκινησε|θελω|παμε) )?(?:ενα |μια )?(?:γρηγορο |συντομο |μικρο |συντομη |γρηγορη |μικρη )?(κουιζ|τεστ|διαγωνισμα|ερωτησεισ|ασκηση|αξιολογηση)(?: (?:με |απο |των |για )?${NUM_EL} ερωτησε(?:ισ|ων))?(?: (?:για|πανω σε|σχετικα με|στο|στην|στα|στισ|με θεμα) (.+))?$`
    )
  );
  const countFirst = quizText.match(
    new RegExp(`^(?:(?:κανε|φτιαξε|βαλε|δωσε|δωσε τουσ|ετοιμασε) )?(?:ενα |μια )?(?:γρηγορο |συντομο |μικρο )?(?:κουιζ |τεστ )?${NUM_EL} ερωτησε(?:ισ|ων)(?: (?:για|πανω σε|σχετικα με|στο|στην|με θεμα) (.+))?$`)
  );
  if (quiz || countFirst) {
    const action: VoiceAction = { kind: 'make_quiz' };
    if (delivery) action.delivery = delivery;
    const n = toNumberEl(quiz ? quiz[2] : countFirst?.[1]);
    if (n && n >= 1) action.questionCount = Math.min(15, Math.round(n));
    const topicFolded = (quiz ? quiz[3] : countFirst?.[2])?.trim();
    if (topicFolded && !/^(αυτο|αυτα|σημερα|το σημερινο|το μαθημα|το σημερινο μαθημα|οσα (καναμε|ειπαμε))$/.test(topicFolded)) {
      action.topic = dropArticle(recoverOriginal(raw, topicFolded) || topicFolded).slice(0, 160);
    }
    return action;
  }

  // "Γράψε τον τύπο της κινητικής ενέργειας" / "Δείξε την εξίσωση κίνησης": a typeset formula.
  const folded = foldGreek(raw);
  const formula = folded.match(
    /^\s*(?:(?:σε )?παρακαλω\s+)?(?:γραψε|δειξε|βαλε|δωσε)(?:\s+(?:μου|μασ))?(?:\s+(?:στον|στο) πινακα)?\s+(?:τον |το |την |τη |ενα |μια |εναν )?(?:τυπο|τυπουσ|εξισωση|εξισωσεισ|σχεση|νομο|ταυτοτητα)(?:\s+(?:του|τησ|των|για|που δινει)(?:\s+(?:το|τη|την|τον|τα|τουσ|τισ))?)?[\s:,-]+/
  );
  if (formula) {
    let what = raw.slice(formula[0].length).trim().replace(/^["“«]|["”»]$/g, '');
    what = what.replace(/\s+(?:στον|στο) πίνακα\.?$/i, '').replace(/[.;!]+$/, '').trim();
    if (what) return { kind: 'write_formula', text: what.slice(0, 200) };
  }

  // "Σχεδίασε ένα διάγραμμα δυνάμεων…" / "Κάνε τη γραφική παράσταση της y = x²": a laid-out diagram.
  const draw =
    folded.match(/^\s*(?:(?:σε )?παρακαλω\s+)?(?:σχεδιασε|ζωγραφισε|σχεδιαστε)(?:\s+(?:μου|μασ))?(?:\s+(?:στον|στο) πινακα)?\s+/) ||
    folded.match(/^\s*(?:(?:σε )?παρακαλω\s+)?(?:κανε|φτιαξε|δειξε)(?:\s+(?:μου|μασ))?(?:\s+(?:στον|στο) πινακα)?\s+(?=(?:(?:ενα|μια|το|τη|την)\s+)?(?:διαγραμμα|σχημα|σχεδιο|γραφικη|κυκλωμα))/);
  if (draw) {
    const what = raw.slice(draw[0].length).trim().replace(/[.!]+$/, '').trim();
    if (what) return { kind: 'draw_diagram', text: what.slice(0, 300) };
  }

  // "Γράψε στον πίνακα: ..." / "Γράψε ...": the text keeps its accents.
  const write =
    folded.match(/^\s*(?:(?:σε )?παρακαλω\s+)?(?:γραψε|βαλε|προσθεσε)\s+(?:αυτο\s+|το\s+)?(?:στον|στο|στη|στην)\s+(?:πινακα|διαφανεια)[\s:,-]+/) ||
    folded.match(/^\s*(?:(?:σε )?παρακαλω\s+)?γραψε(?:\s+(?:κατω|στον πινακα))?[\s:,-]+/);
  // "Γράψε στον πίνακα πόσο κάνει …" is a sum (calculate), and a hint / similar exercise is its own tool: leave those to the planner.
  if (write && /^\s*(?:ποσο\s+(?:κανει|ειναι|βγαινει)|υπολογισε|το\s+αποτελεσμα|μια\s+(?:υποδειξη|παρομοια)|παρομοια\s+ασκηση|υποδειξη)/.test(folded.slice(write[0].length))) return null;
  if (write) {
    const text = capitalizeProse(raw.slice(write[0].length).trim().replace(/^["“«]|["”»]$/g, '').replace(/^(?:ότι|πως)\s+/i, '').replace(/^(?:(?:ένα|έναν|τον|το)\s+)?(?:τίτλος|τίτλο|τιτλο|επικεφαλίδα)[\s:,-]+/i, ''));
    if (text && !/^(στον|στο) πίνακα$/i.test(text)) return { kind: 'write_on_board', text: text.slice(0, 400) };
  }

  return null;
}

/** The words of the original text whose folded form is `foldedWords` (keeps accents and capitals). */
function recoverOriginal(raw: string, foldedWords: string): string | null {
  // Same positions as `raw`; punctuation becomes spaces so the words can be found.
  const folded = foldGreek(raw).replace(/[“”"«»'’.!?,;:·;]/g, ' ');
  const words = foldedWords.split(' ').filter(Boolean).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (!words.length) return null;
  let last: RegExpExecArray | null = null;
  const re = new RegExp(words.join('\\s+'), 'g');
  for (let m = re.exec(folded); m; m = re.exec(folded)) last = m;
  if (!last) return null;
  return raw.slice(last.index, last.index + last[0].length).trim();
}
