import React from 'react';
import { Printer } from 'lucide-react';
import { t as tr } from '../../i18n';
import { SIDE } from '../exam/examApi';

const Gap: React.FC<{ w?: string }> = ({ w = 'w-48' }) => <span className={`inline-block ${w} border-b border-dotted border-slate-500`}>&nbsp;</span>;

/**
 * What a school gives to students and parents before the first lesson. Always in Greek: it is for them.
 * It says where the data really is; when a server or a company changes, this must change too.
 */
export const Sheet: React.FC<{ school: string; weeks: number }> = ({ school, weeks }) => (
  <section className="space-y-3">
    <div className="space-y-2 print:hidden">
      <h2 className="text-base font-bold">{tr('The sheet for students and parents')}</h2>
      <p className="text-sm leading-relaxed text-slate-800">{tr('A draft. The school fills it in and is responsible for it. Have your lawyer or data protection officer read it before you hand it out.')}</p>
      <button type="button" data-print onClick={() => window.print()} className={`${SIDE} !h-11`}><Printer className="h-4 w-4" />{tr('Print it')}</button>
    </div>
    <article lang="el" data-sheet className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 text-[15px] leading-relaxed text-slate-900 sm:p-7 print:rounded-none print:border-0 print:p-0 print:text-[12.5px] print:leading-normal">
      <h3 className="text-lg font-bold">Ενημέρωση και συγκατάθεση για την πιλοτική χρήση του LuminaBoard</h3>
      <p>Φροντιστήριο: <b>{school}</b>. Υπεύθυνος επικοινωνίας: <Gap /> Τηλέφωνο ή email: <Gap /></p>
      <p>Για {weeks === 1 ? 'μία εβδομάδα' : `${weeks} εβδομάδες`}, από <Gap w="w-28" />, δοκιμάζουμε στο μάθημα μια ψηφιακή εφαρμογή: διαδραστικό πίνακα, πειράματα σε προσομοίωση και σύντομες ερωτήσεις που οι μαθητές απαντούν από τη συσκευή τους. Θέλουμε να δούμε αν βοηθά και τι δεν δουλεύει.</p>
      <h4 className="font-bold">Τι δεδομένα χρησιμοποιούνται</h4>
      <ul className="list-disc space-y-1 pl-5">
        <li>Το όνομα που γράφει ο μαθητής όταν μπαίνει στην τάξη. Αρκεί το μικρό του όνομα ή ένα ψευδώνυμο που ξέρει ο εκπαιδευτικός.</li>
        <li>Οι απαντήσεις του σε ερωτήσεις και ασκήσεις, οι απορίες που στέλνει και, μόνο αν το επιλέξει, φωτογραφίες από το τετράδιό του.</li>
        <li>Για την αξιολόγηση της δοκιμής κρατάμε μόνο σύνολα τάξης (πόσοι ήταν, πόσοι απάντησαν, πόσες απαντήσεις ήταν σωστές), χωρίς ονόματα.</li>
      </ul>
      <h4 className="font-bold">Πού βρίσκονται</h4>
      <p>Σε διακομιστές στη Φρανκφούρτη της Γερμανίας (Render, Supabase). Η ιστοσελίδα περνά από τη Vercel. Όταν χρησιμοποιούνται λειτουργίες τεχνητής νοημοσύνης, κείμενο του μαθήματος, ερωτήσεις και φωτογραφίες που στέλνονται για ανάγνωση περνούν από την Anthropic, και η ζωντανή φωνή του μαθήματος από την Google. Οι εταιρείες αυτές έχουν έδρα στις ΗΠΑ. Η εφαρμογή δεν κρατά ηχογραφήσεις.</p>
      <h4 className="font-bold">Για πόσο</h4>
      <p>Τα δεδομένα των μαθητών διαγράφονται ή χάνουν τα ονόματά τους ως <Gap w="w-28" />.</p>
      <h4 className="font-bold">Τα δικαιώματά σας</h4>
      <p>Η συμμετοχή είναι προαιρετική και δεν επηρεάζει βαθμούς ή δίδακτρα. Όποιος δεν συμμετέχει κάνει το ίδιο μάθημα χωρίς συσκευή. Μπορείτε να αλλάξετε γνώμη όποτε θέλετε, να δείτε τα δεδομένα ή να ζητήσετε να διορθωθούν ή να διαγραφούν, από τον υπεύθυνο επικοινωνίας. Μπορείτε επίσης να απευθυνθείτε στην Αρχή Προστασίας Δεδομένων Προσωπικού Χαρακτήρα (dpa.gr).</p>
      <div className="space-y-3 border-t border-slate-300 pt-3 print:break-inside-avoid">
        <p><b>Συγκατάθεση.</b> Διάβασα τα παραπάνω και:</p>
        <p>☐ συμφωνώ &nbsp;&nbsp; ☐ δεν συμφωνώ &nbsp;&nbsp; να συμμετέχει ο/η μαθητής/-τρια <Gap /></p>
        <p>Γονέας ή κηδεμόνας (απαραίτητο για μαθητές κάτω των 15 ετών): <Gap w="w-40" /> Υπογραφή: <Gap w="w-32" /></p>
        <p>Μαθητής/-τρια: <Gap w="w-40" /> Υπογραφή: <Gap w="w-32" /> Ημερομηνία: <Gap w="w-28" /></p>
      </div>
    </article>
  </section>
);
