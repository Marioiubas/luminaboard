
/**
 * What speech recognition makes of English commands. It writes the word it meets most («right the formula»,
 * «clear the bored», «next light»), so a command to Lumina is put back by how it sounds. Only for words said to
 * her: in a lecture "right" and "bored" are just words. What is to be written on the board is never changed.
 */

/** Said first in a command: what was heard → the command. `not`: what follows when it really was that word. */
const FIRST: Array<{ heard: string; to: string; not?: RegExp }> = [
  { heard: 'right|rite|rights|wright|writes|writing|ride|route', to: 'write', not: /^(?:angled?|triangles?|now|there|here|side|hand|half|click|arrow|so|away|ok|okay|and|answer|or)\b/ },
  { heard: 'drawer|drawers|drew|draws|drawn|drawing|draught|droid|dro|jaw|druh', to: 'draw', not: /^(?:is|was|of|pin|board)\b/ },
  { heard: 'eraser|erased|erases|the race|a race|he race|irace', to: 'erase', not: /^(?:is|was|car|track)\b/ },
  { heard: 'deleted|deletes|deleting|the lead|the leet|delight|dilute|the late|elite', to: 'delete', not: /^(?:is|was|the solution|with)\b/ },
  { heard: 'clothes|closed|closes|closing|clothe|cloths|klose|close up', to: 'close', not: /^(?:is|are|curve|system|interval)\b/ },
  { heard: 'claire|clare|cleared|clears|clearly|clea|klear|clear up', to: 'clear' },
  { heard: 'cleaned|cleans|clean up|cleaner|clena', to: 'clean' },
  { heard: 'at|ad|adds|added|ads|and add|at add', to: 'add', not: /^(?:the|least|first|last|home|school|what|this|that|\\d|rest)\b/ },
  { heard: 'opened|opens|opening|hope and|hoping|oh pen|open up|happen', to: 'open', not: /^(?:is|was|interval|set)\b/ },
  { heard: 'showed|shows|shown|shoe|shoes|sure|chauffeur|sho', to: 'show', not: /^(?:is|that|of|thing|enough|yes|ok)\b/ },
  { heard: 'hid|hides|hidden|hyde|heid', to: 'hide' },
  { heard: 'moved|moves|moving|mooed|moo|mover', to: 'move', not: /^(?:is|on)\b/ },
  { heard: 'made|makes|making|may|mate|mike|maker', to: 'make', not: /^(?:be|i|we|is)\b/ },
  { heard: 'started|starts|starting|star|stark|stardom|stat', to: 'start' },
  { heard: 'stopped|stops|stopping|stomp|stub|stock', to: 'stop' },
  { heard: 'plotted|plots|plod|plots a|blot|plop|clot|plotting|flat', to: 'plot' },
  { heard: 'sold|solved|solves|solving|sol|soul|sole|salve|so of|saul|solved for', to: 'solve' },
  { heard: 'explained|explains|explaining|ex plane|explain to', to: 'explain' },
  { heard: 'calculated|calculates|calculator the|calculus the', to: 'calculate' },
  { heard: 'underlined|underlines|under line|under lying|underlying|on the line', to: 'underline' },
  { heard: 'circled|circles|sir call', to: 'circle' },
  { heard: 'puts|foot|putt|but|pud', to: 'put', not: /^(?:draw|write|make|erase|add|do|don't|show|open|close|only|also|in|on|i|we|what|why|if|it is|that is|not|then|the question)\b/ },
  { heard: 'sent|sand|scent|cent|sends|sending', to: 'send', not: /^(?:is|was|paper)\b/ },
  { heard: 'brings|bringing|ring|brink|being', to: 'bring', not: /^(?:the bell|a bell|is|a teacher)\b/ },
  { heard: 'renamed|renames|re name|we name|rain aim|brain them', to: 'rename' },
  { heard: 'coffee|copied|copies|copier', to: 'copy', not: /^(?:break|is|of|please)\b/ },
  { heard: 'said|sets|sat|sit', to: 'set', not: /^(?:that|down|it|he|she|him|her)\b/ },
  { heard: 'changed|changes|changing|chains|strange', to: 'change' },
  { heard: 'highlighted|highlights|high light|high lights|hi light', to: 'highlight' },
  { heard: 'covered|covers|cova|hover', to: 'cover' },
  { heard: 'tidied|tiny|titi', to: 'tidy' },
  { heard: 'zoomed|zooms|soon|zoo min|assume in|zoo', to: 'zoom', not: /^(?:we|i|you|it)\b/ },
  { heard: 'paws|pores|pours|poze|paused|pauses|pose|pass', to: 'pause' },
  { heard: 're do|read you|redoo|read do|re doo|redone', to: 'redo', not: /^\w+/ },
  { heard: 'white|whip|wiped|wipes', to: 'wipe', not: /^(?:light|blood|paper|noise)\b/ },
  { heard: 'knew|new|gnu|nude|a new', to: 'new' },
  { heard: 'neck|necks|nest', to: 'next' },
  { heard: 'role|roles|rolled|rowl|rol', to: 'roll' },
  { heard: 'flipped|flips|flick|clip', to: 'flip' },
  { heard: 'undue|undoo|on do|un do|and do|and you|undid|undone|undo it|undu|end do', to: 'undo', not: /^(?:the (?!last)|a |what|this|\w+ \w+ \w+)/ },
];

/** Names of things in a command, with the small words that show it is one. */
const THINGS: Array<[RegExp, string]> = [
  [/\b(the|this|my|white|whole|entire|on|a) (?:bored|boared|bawd|boring|bort|boarded|boar|bard|border|broad)\b/g, '$1 board'],
  [/\bwhite ?(?:board|bored|boards|broad)\b/g, 'whiteboard'],
  [/\b(the|this|a|new|next|previous|last|first|to|that|current|whole|add|delete|copy|another|second|third|go to) (?:slight|slights|sly|light|lied|lights|slime|sliced|slice|slides|slide's|sled|slied|lie|flight|slate)(?= \d+\b| (?:to|and|called|titled|named|please|with)\b|$)/g, '$1 slide'],
  [/\b(the|this|an?|both|all|all the|open|close|start|pendulum|collisions?|projectile|new|another|same) (?:experience|experiences|experimental|experimentals|expedient|experts|expert|experimented|spearmint|expiry mint|ex experiment)\b(?! of)/g, '$1 experiment'],
  [/\bboth experiment\b/g, 'both experiments'],
  [/\b(?:a )?(?:time or|time er|timers|timor|dimer|tymer|time her|timber|tamer|tie more)\b/g, (m: string) => (m.startsWith('a ') ? 'a timer' : 'timer')] as never,
  [/\btimer for\b/g, 'timer for'],
  [/\bback ?(?:ground|round|grounds|grand|crowned)\b/g, 'background'],
  [/\bperiodic (?:tables|cable|tabled|stable|label)\b/g, 'periodic table'],
  [/\b(?:calculated her|calculate her|calculate or|calculators|calculate a|calculate her's)\b/g, 'calculator'],
  [/\bwith (?:sights|size|sizes|sites|science|side) (?=\d)/g, 'with sides '],
  [/\bfood (?:chair|change|chains|chin|train)\b/g, 'food chain'],
  [/\b(a|the|make|pop) (?:quizz|quizzes|quest|kids|quits|quids|queues|whiz|quiche)\b/g, '$1 quiz'],
  [/\b(the|a|two|2) (?:dies|dyes|die|days|tice|dyce)$/g, '$1 dice'],
  [/\ba (?:coined|coins|corn|coyne|koine)\b/g, 'a coin'],
  [/\b(the|a|this) (?:graf|giraffe|graphs|crowd|graft|grass)\b/g, '$1 graph'],
  [/\b(the|a|your|some|my) (?:knots|nodes|noughts|note's)\b/g, '$1 notes'],
  [/\bsticky (?:knot|node|no|not|nut|nose)\b/g, 'sticky note'],
  [/\b(the|a) (?:formula's|formulae|for mueller|for mula|formulas are|form you la|formal a)\b/g, '$1 formula'],
  [/\b(?:quadratics?|quadratic's|quad attic|core dratic) (?:formula|equation)\b/g, (m: string) => m.replace(/^.*? (?=formula|equation)/, 'quadratic ')] as never,
  [/\bpendular|pendulums?'s|pendulous|pending them|pen julum\b/g, 'pendulum'],
  [/^(zoom) (?:inn|into|in a bit)$/g, '$1 in'],
  [/^(go) (?:two|too|2) /g, '$1 to '],
  [/\bslide (?:too|to)$/g, 'slide 2'], [/\bslide (?:for|fore)$/g, 'slide 4'], [/\bslide (?:won|wan)$/g, 'slide 1'], [/\bslide (?:tree|free)$/g, 'slide 3'],
  [/\b(one|two|three|\d) (?:slight|slights|light|lights)\b/g, '$1 slide'], [/\b(next|previous|new) (?:slaid|slate|sliding|side|site)\b/g, '$1 slide'],
  [/\b(first|second|third|fourth|fifth|last|next|this|that|the) (?:lion|lime|lying|lines?'s|loin|lined|lane)\b/g, '$1 line'],
  [/\b(?:the last|last) (?:won|wan)$/g, 'the last one'],
  [/\b(everything|all|it) of the (?=board|slide|page)/g, '$1 off the '],
  [/\b(?:hole|haul|wholes) (?=board|slide|page)/g, 'whole '],
  [/\btimer (?:four|fore|of) /g, 'timer for '],
  [/\b(?:begger|beggar|biggar|bugger|big her)\b/g, 'bigger'],
  [/\b(?:read|rad|wread) team\b/g, 'red team'], [/\b(?:blew) team\b/g, 'blue team'],
  [/\b(a|the) (?:pole|pull|pool|paul|poles|pall|bowl)$/g, '$1 poll'],
  [/\bradi(?:os?|as|ous|ants?|ators?)\b/g, 'radius'],
  [/\ba (?:write|rite) (?=triangle|angle)/g, 'a right '],
  [/\bwith (?:sight|sites?|sigh|slide|slides) (?=\d)/g, 'with side '],
  [/\b(?:whether|weather) cycle\b/g, 'water cycle'], [/\bwater (?:psycho|cycles|circle|bicycle)\b/g, 'water cycle'], [/\bsolar (?:sister|systems|cistern|assistant)\b/g, 'solar system'],
  [/\b(?:carbine|car bun|carbons|carb on)\b/g, 'carbon'],
  [/\b(background) (?:to|a) (?:greed|great|grit|greet|grids)\b/g, '$1 to grid'],
  [/^(clear|wipe|clean) the (?:bird|bart|bore|boat|beard|word)$/g, '$1 the board'],
  [/^(zoom) the /g, 'zoom the '],
  [/\b(?:full|fool|fall) (?:screen|scream|spring|screens)\b/g, 'full screen'],
  [/\bside (?:buy|by) (?:sight|side|site)\b/g, 'side by side'],
];

/** Maths read aloud, where the recogniser knows other words: only after an order that takes a function. */
const MATHS: Array<[RegExp, string]> = [
  [/\b(?:eggs|ex|axe|ecks|x's|acts)\b/g, 'x'], [/\b(?:squad|squire|square|squares|scared|squirt|squirrel)\b(?= *(?:$|plus|minus|over|times|equals|[+=-]))/g, 'squared'], [/\b(?:cute|cube|cubes|cued|qubed)\b(?= *(?:$|plus|minus|over|times|equals|[+=-]))/g, 'cubed'],
  [/\b(?:cosign|co sign|co sine|cosigned|call sign|coz sine)\b/g, 'cosine'], [/\b(?:sign|signs|sighing|signed|shine)(?= (?:of|x|\d))/g, 'sine'], [/\b(?:why|wife|wye) (?=equals|=|is equal)/g, 'y '], [/\b(?:lawn|lon|line) of (?=x)/g, 'ln of '],
];
const TAKES_FUNCTION = /^(?:plot|graph|solve|differentiate|integrate|find the (?:derivative|integral|roots?)|draw (?:the )?(?:function|graph|y ))/;

/** «plot the function eggs squad» → "plot the function x squared". Anything else comes back as it was. */
export function repairMathsEnglish(text: string): string {
  text = text.replace(/\b(radius|side) (?:tree|free)\b/gi, '$1 3').replace(/\b(radius|side) (?:too|to)$/gi, '$1 2').replace(/\b(radius|side) (?:for|fore)$/gi, '$1 4');
  if (!TAKES_FUNCTION.test(text.toLowerCase())) return text;
  return MATHS.reduce((s, [re, to]) => s.replace(new RegExp(re.source, 'gi'), to), text);
}

/** Orders whose words go on the board as they are: only the order itself is put right. */
const WRITES = /^(?:write|add (?:a )?(?:text|title|sticky)|note down)\b/;
const bare = (s: string) => s.toLowerCase().replace(/[’]/g, "'").replace(/[^\p{L}\p{N}'.,=+\-*/^() ]+/gu, ' ').replace(/\s+/g, ' ').trim();

/** The command as it was most likely said, or null when nothing in it sounds like another word. */
export function repairEnglish(text: string): string | null {
  const said = bare(text).replace(/[.,]+$/, '');
  if (!said || /[\u0370-\u03ff]/.test(said)) return null;
  const polite = /^(?:(?:please|now|ok|okay|so|and|can you|could you|will you|would you) )*/.exec(said)![0];
  let rest = said.slice(polite.length);
  for (const { heard, to, not } of FIRST) {
    const m = new RegExp(`^(?:${heard})(?= |$)`).exec(rest);
    if (!m) continue;
    const after = rest.slice(m[0].length).trim();
    if (not?.test(after) || (!after && to !== 'undo' && to !== 'redo')) continue;
    rest = after ? `${to} ${after}` : to;
    break;
  }
  // «undo that», «undo it» are said with nothing after them.
  if (!WRITES.test(rest)) for (const [re, to] of THINGS) rest = rest.replace(re, to as string);
  rest = repairMathsEnglish(rest);
  if (WRITES.test(rest)) rest = rest.replace(/ on the (?:bored|boared|board)$/, ' on the board');
  if (/^write /.test(rest)) {
    // What is to be written keeps its capitals and signs: only the order changes.
    const words = text.trim().split(/\s+/), kept = rest.split(' ').length - 1;
    const own = words.slice(-kept).join(' ');
    if (bare(own).replace(/[.,]+$/, '') === rest.slice(6)) rest = `write ${own}`;
  }
  const out = polite + rest;
  return out === said ? null : out;
}

/** Ways a recogniser writes «Lumina» in English when it does not know the name. Real words: only before an instruction. */
export const NAME_HEARD_EN = String.raw`lumen a|aluminum|aluminium|illuminate|illuminated|illuminati|luminous|luminate|luminance|luminaire|lamina|laminate|lemina|limina|lumen|lumens|luminas|numina|ruminate|loom in a|looming a|lou ?mina|lou me na|loo me na|loom ina|lumin a|blue mina|new mina|lu mina|lumi nah?|you mina|louisiana|lumi nar|lumiana|lumino's|the luminar`;
