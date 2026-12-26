export const LESSON_TITLES: Record<string, string> = { collisions: 'Κρούσεις', derivative: 'Η έννοια της παραγώγου', equilibrium: 'Θέση χημικής ισορροπίας', elasticity: 'Ελαστικότητα ζήτησης και συνολική δαπάνη', mendel: 'Διασταυρώσεις και πιθανότητες', loops: 'ΟΣΟ και ΜΕΧΡΙΣ_ΟΤΟΥ με πίνακα τιμών', induction: 'Ηλεκτρομαγνητική επαγωγή και κανόνας του Lenz', integral: 'Ορισμένο ολοκλήρωμα και εμβαδόν', titration: 'Ογκομέτρηση οξέος με βάση και δείκτες', market: 'Ισορροπία της αγοράς και επιβολή τιμών', gene: 'Από το γονίδιο στο πεπτίδιο και γονιδιακές μεταλλάξεις', sorting: 'Ταξινόμηση ευθείας ανταλλαγής (φυσαλίδα)', projectile: 'Οριζόντια βολή', quadratic: 'Πρόσημο τριωνύμου και ανισώσεις 2ου βαθμού', 'latin-passive': 'Από την ενεργητική στην παθητική σύνταξη' };

/** What the teacher's screen knows of a lesson that is ready to teach. */
export interface ReadyLessonInfo {
  id: string;
  title: string;
  subjectId: string;
  minutes: number;
  goals: string[];
  needs: string[];
  parts: Array<{ title: string; minutes: number; optional: boolean; say: string[] }>;
  /** A teacher of the subject has approved its questions; two of them, each on their own. */
  read?: 0 | 1 | 2;
}
/** For each idea asked before and after the teaching: of the students who answered both, how many were right. */
export interface LessonChange { ideas: Array<{ name: string; students: number; before: number; after: number }> }
