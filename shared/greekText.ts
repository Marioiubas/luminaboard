/**
 * Small repairs to Greek text that comes from a recogniser or an AI: a sigma at the end of a word
 * is «ς» («παράγωγοσ» → «παράγωγος»). One letter alone («σ» in statistics, «σ.» ) is left as it is.
 */
export function finalSigmas(text: string): string {
  return text.replace(/(?<=[α-ωάέήίόύώϊϋΐΰ])σ(?![\p{L}\p{M}\d'’_^(])/gu, 'ς');
}

/** Capital letters as Greek writes them: without accents («Ολοκλήρωμα» → «ΟΛΟΚΛΗΡΩΜΑ»). */
export function greekCapitals(text: string): string {
  return text.toLocaleUpperCase('el');
}
