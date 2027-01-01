import type { NextFunction, Request, Response } from 'express';
import { normalizeLessonLanguage, type LessonLanguage } from '../shared/types';

/**
 * Server messages a teacher or student reads (errors, notes, spoken replies) are written in
 * English in the code and translated here on the way out, using the language of the request
 * (the app sends X-Lumina-Lang) or of the classroom. AI-written text is already in the lesson's
 * language and is left alone. A message with no translation is sent in English.
 */

/** Exact messages. */
const EL_EXACT: Record<string, string> = {
  'No one wrote what exactly they did not understand.': 'Κανείς δεν έγραψε τι ακριβώς δεν κατάλαβε.',
  'You marked some of these as cleared up.': 'Κάποια τα σημειώσατε ήδη ως λυμένα.',
  'A short recap or a drawing may help.': 'Ίσως βοηθήσει μια σύντομη επανάληψη ή ένα σχήμα.',
  'A question heard in class has no answer yet': 'Μια ερώτηση που ακούστηκε στην τάξη δεν έχει απαντηθεί',
  'From what is written on the board.': 'Από όσα είναι γραμμένα στον πίνακα.',
  'The teacher explained them and marked them as clear.': 'Ο εκπαιδευτικός τα εξήγησε και τα σημείωσε ως λυμένα.',
  'Answered in class.': 'Απαντήθηκε στην τάξη.',
  'What the class did, without AI': 'Όσα έγιναν στην τάξη, χωρίς AI',
  'A slide that was deleted': 'Διαφάνεια που διαγράφηκε',
  // Our own words where the AI's answer left something out (ownWords in aiContext.ts)
  'Formula': 'Τύπος',
  'Theme': 'Θέμα',
  'Chart': 'Διάγραμμα',
  'Value': 'Τιμή',
  'Graph': 'Γραφική παράσταση',
  'Notes': 'Σημειώσεις',
  'Animation': 'Κινούμενο σχέδιο',
  'Part': 'Μέρος',
  'Slide': 'Διαφάνεια',
  'Step': 'Βήμα',
  'Homework': 'Εργασία για το σπίτι',
  'Revision': 'Επανάληψη',
  'Lesson handout': 'Φυλλάδιο μαθήματος',
  'Lumina’s answer': 'Απάντηση της Lumina',
  'Key ideas': 'Βασικές ιδέες',
  'To discuss:': 'Για συζήτηση:',
  'Questions:': 'Ερωτήσεις:',
  'What we did:': 'Τι κάναμε:',
  'Class quiz': 'Κουίζ της τάξης',
  'From what is on the board.': 'Από όσα γράφει ο πίνακας.',
  'Look at the notes on the board again.': 'Δείτε ξανά τις σημειώσεις στον πίνακα.',
  'Look at the text again.': 'Δείτε ξανά το κείμενο.',
  'My solution did not add up, so I wrote nothing. Ask me again, or for one of the experiment’s own exercises.': 'Η λύση μου δεν έβγαινε σωστά, γι’ αυτό δεν έγραψα τίποτα. Ζητήστε την ξανά, ή ζητήστε μια από τις ασκήσεις του ίδιου του πειράματος.',
  'Look at your notes from the lesson again.': 'Δείτε ξανά τις σημειώσεις σας από το μάθημα.',
  'Data and charts': 'Δεδομένα και διαγράμματα',
  'Other ideas': 'Άλλες ιδέες',
  'Notes that did not fit a clear theme.': 'Σημειώματα που δεν ταίριαξαν σε κάποιο θέμα.',
  'Smaller themes and one-off ideas.': 'Μικρότερα θέματα και μεμονωμένες ιδέες.',
  'Notes that did not share a theme with others.': 'Σημειώματα που δεν είχαν κοινό θέμα με άλλα.',
  'These groups come from the words the notes share, not from their meaning.': 'Οι ομάδες βγήκαν από τις κοινές λέξεις, όχι από το νόημα.',
  'These notes have few words in common.': 'Τα σημειώματα έχουν λίγες κοινές λέξεις.',
  'Grouped without AI': 'Ομαδοποίηση χωρίς AI',
  'Do the homework, and write down what is still hard for you.': 'Κάντε την εργασία και σημειώστε τι σας δυσκολεύει ακόμη.',
  'You marked this as hard in class.': 'Το σημειώσατε ως δύσκολο στο μάθημα.',
  'Lumina read your steps. Look at each one below.': 'Η Lumina διάβασε τα βήματά σας. Δείτε τα ένα ένα πιο κάτω.',
  'Check the signs and the units in each step.': 'Ελέγξτε τα πρόσημα και τις μονάδες σε κάθε βήμα.',
  'What do you notice first?': 'Τι παρατηρείτε πρώτα;',
  'Something to look at': 'Κάτι που θέλει προσοχή',
  'Explain it more simply': 'Εξήγησέ το πιο απλά',
  'Give a worked example': 'Δώσε ένα λυμένο παράδειγμα',
  'Turn this into warm-up questions': 'Κάν’ το ερωτήσεις για το ξεκίνημα του μαθήματος',
  'Show a worked example': 'Δείξε ένα λυμένο παράδειγμα',
  'What misconceptions should I watch for?': 'Ποιες παρανοήσεις να προσέξω;',
  'Give real-world examples': 'Δώσε παραδείγματα από την πραγματική ζωή',
  'Give a hint ladder instead': 'Δώσε καλύτερα βοήθειες βήμα βήμα',
  'Make a similar practice problem': 'Φτιάξε μια παρόμοια άσκηση',
  'Explain the key idea simply': 'Εξήγησε απλά τη βασική ιδέα',
  'Show the full solution': 'Δείξε όλη τη λύση',
  'Explain the concept behind it': 'Εξήγησε την ιδέα πίσω από αυτό',
  'Write a similar problem': 'Γράψε μια παρόμοια άσκηση',
  'Turn one example into a problem': 'Κάνε ένα παράδειγμα άσκηση',
  'Explain the concept simply': 'Εξήγησε απλά την έννοια',
  'Write warm-up questions': 'Γράψε ερωτήσεις για το ξεκίνημα του μαθήματος',
  'Write a diagnostic quiz': 'Γράψε ένα διαγνωστικό κουίζ',
  'Make them harder': 'Κάνε τις πιο δύσκολες',
  'Plan a short lesson outline': 'Φτιάξε ένα σύντομο σχέδιο μαθήματος',
  'Write warm-up questions for slide 1': 'Γράψε ερωτήσεις για το ξεκίνημα στη διαφάνεια 1',
  'Give a worked example for slide 3': 'Δώσε ένα λυμένο παράδειγμα για τη διαφάνεια 3',
  'List likely misconceptions': 'Γράψε τις πιθανές παρανοήσεις',
  // Said when the AI or a web page fails
  'Lumina’s answer had no slides in it. Try again.': 'Η απάντηση της Lumina δεν είχε διαφάνειες. Δοκιμάστε ξανά.',
  'Your name can have up to 80 characters.': 'Το όνομά σας μπορεί να έχει έως 80 χαρακτήρες.',
  'This class has used today’s help from Lumina. It comes back tomorrow. Everything else works without it.': 'Η τάξη χρησιμοποίησε όλη τη σημερινή βοήθεια της Lumina. Επιστρέφει αύριο. Όλα τα άλλα λειτουργούν και χωρίς αυτήν.',
  'Today’s help from Lumina is used up for this connection. It comes back tomorrow. Exercises, hints and solutions work without it.': 'Η σημερινή βοήθεια της Lumina τελείωσε για αυτή τη σύνδεση. Επιστρέφει αύριο. Οι ασκήσεις, οι υποδείξεις και οι λύσεις λειτουργούν και χωρίς αυτήν.',
  'Lumina’s answer had no questions in it. Try again.': 'Η απάντηση της Lumina δεν είχε ερωτήσεις. Δοκιμάστε ξανά.',
  'Lumina’s answer had no animation that works. Try again.': 'Η απάντηση της Lumina δεν είχε κινούμενο σχέδιο που να λειτουργεί. Δοκιμάστε ξανά.',
  'Lumina’s answer was too long and was cut off. Ask for something shorter.': 'Η απάντηση της Lumina ήταν πολύ μεγάλη και κόπηκε. Ζητήστε κάτι πιο σύντομο.',
  'Google Gemini is selected, but no Gemini API key is configured.': 'Έχετε διαλέξει το Google Gemini, αλλά δεν υπάρχει κλειδί Gemini.',
  'Anthropic Claude is selected, but no Anthropic API key is configured.': 'Έχετε διαλέξει το Anthropic Claude, αλλά δεν υπάρχει κλειδί Anthropic.',
  'The AI could not read that handwriting. Try selecting it again.': 'Η Lumina δεν μπόρεσε να διαβάσει τα γράμματα. Επιλέξτε τα ξανά.',
  'The AI could not group these notes. Try again or add more detail to the notes.': 'Η Lumina δεν μπόρεσε να ομαδοποιήσει τα σημειώματα. Δοκιμάστε ξανά ή γράψτε περισσότερα σε αυτά.',
  'The AI response did not include any usable content. Try rephrasing the request.': 'Η απάντηση της Lumina δεν είχε κάτι που να χρησιμοποιείται. Ζητήστε το με άλλα λόγια.',
  'The AI did not return any handout content. Try again, or add more to the board first.': 'Η Lumina δεν έγραψε φυλλάδιο. Δοκιμάστε ξανά ή βάλτε πρώτα περισσότερα στον πίνακα.',
  'There is no typed text or formula on these slides yet. Add text or sticky notes, or connect an AI provider in AI Settings so handwriting can be read.': 'Δεν υπάρχει ακόμη πληκτρολογημένο κείμενο ή τύπος σε αυτές τις διαφάνειες. Προσθέστε κείμενο ή σημειώματα, ή συνδέστε τεχνητή νοημοσύνη στις Ρυθμίσεις AI για να διαβάζονται τα χειρόγραφα.',
  'No text could be read on that page.': 'Δεν διαβάζεται κείμενο σε αυτή τη σελίδα.',
  'A PDF can’t be read from its address. Download it and put the file in the PDF tab.': 'Ένα PDF δεν διαβάζεται από τη διεύθυνσή του. Κατεβάστε το και βάλτε το αρχείο στην καρτέλα PDF.',
  'The page could not be opened.': 'Η σελίδα δεν άνοιξε.',
  'The page took too long to answer.': 'Η σελίδα άργησε πολύ να απαντήσει.',
  'Too many redirects.': 'Η διεύθυνση στέλνει συνεχώς σε άλλη σελίδα.',
  'This is not a web address. It must begin with https:// or http://.': 'Αυτή δεν είναι διεύθυνση ιστού. Πρέπει να αρχίζει με https:// ή http://.',
  'Only http:// and https:// URLs are allowed.': 'Επιτρέπονται μόνο διευθύνσεις http:// και https://.',
  'URLs with a user name or password are not allowed.': 'Δεν επιτρέπονται διευθύνσεις με όνομα χρήστη ή κωδικό.',
  'Private IP addresses are blocked.': 'Οι ιδιωτικές διευθύνσεις δεν επιτρέπονται.',
  'Local or private network URLs are blocked.': 'Οι διευθύνσεις τοπικού ή ιδιωτικού δικτύου δεν επιτρέπονται.',
  'URL resolves to a private or unreachable network address.': 'Η διεύθυνση οδηγεί σε ιδιωτικό δίκτυο ή δεν υπάρχει.',
  'Only the teacher of this classroom can see this.': 'Μόνο ο εκπαιδευτικός αυτής της τάξης μπορεί να το δει.',
  'There is no program to check.': 'Δεν υπάρχει πρόγραμμα για έλεγχο.',
  'This exercise doesn’t exist.': 'Αυτή η άσκηση δεν υπάρχει.',
  'Student not found.': 'Ο μαθητής δεν βρέθηκε.',
  'No timer is running.': 'Δεν τρέχει χρονόμετρο.',
  'I couldn’t find that student question.': 'Δεν βρήκα αυτή την ερώτηση μαθητή.',
  'Live voice needs a Gemini API key on the server.': 'Η ζωντανή φωνή χρειάζεται κλειδί Gemini στον διακομιστή.',
  'There is no Gemini key to try.': 'Δεν υπάρχει κλειδί Gemini για δοκιμή.',
  'There is no Anthropic key to try.': 'Δεν υπάρχει κλειδί Anthropic για δοκιμή.',
  'Couldn’t write the formula.': 'Ο τύπος δεν γράφτηκε.',
  'Lumina couldn’t make it. Try again.': 'Η Lumina δεν μπόρεσε να το φτιάξει. Δοκιμάστε ξανά.',
  'The handwriting couldn’t be tidied. Try again.': 'Τα γράμματα δεν καθαρογράφτηκαν. Δοκιμάστε ξανά.',
  'Lumina couldn’t look at how the class is doing. Try again.': 'Η Lumina δεν μπόρεσε να δει πώς πάει η τάξη. Δοκιμάστε ξανά.',
  'The notes couldn’t be grouped. Try again.': 'Τα σημειώματα δεν ομαδοποιήθηκαν. Δοκιμάστε ξανά.',
  'The handout couldn’t be made. Try again.': 'Το φυλλάδιο δεν φτιάχτηκε. Δοκιμάστε ξανά.',
  'The slides couldn’t be made from this. Try again.': 'Δεν φτιάχτηκαν διαφάνειες από αυτό. Δοκιμάστε ξανά.',
  'The recap and the homework couldn’t be made. Try again.': 'Η περίληψη και η εργασία δεν φτιάχτηκαν. Δοκιμάστε ξανά.',
  'The translation couldn’t be made. Try again.': 'Η μετάφραση δεν έγινε. Δοκιμάστε ξανά.',
  'The questions couldn’t be made. Try again.': 'Οι ερωτήσεις δεν φτιάχτηκαν. Δοκιμάστε ξανά.',
  'The picture couldn’t be made. Try again.': 'Το σχήμα δεν φτιάχτηκε. Δοκιμάστε ξανά.',
  'The cards couldn’t be made. Try again.': 'Οι κάρτες δεν φτιάχτηκαν. Δοκιμάστε ξανά.',
  'The steps couldn’t be checked. Try again.': 'Τα βήματα δεν ελέγχθηκαν. Δοκιμάστε ξανά.',
  'The AI account of this site has run out of credit, so Lumina can’t answer. Tell the person who runs the site.': 'Ο λογαριασμός τεχνητής νοημοσύνης του ιστότοπου δεν έχει άλλο υπόλοιπο, γι’ αυτό η Lumina δεν μπορεί να απαντήσει. Ενημερώστε όποιον διαχειρίζεται τον ιστότοπο.',
  'Your AI account has run out of credit, so Lumina can’t answer.': 'Ο λογαριασμός σας τεχνητής νοημοσύνης δεν έχει άλλο υπόλοιπο, γι’ αυτό η Lumina δεν μπορεί να απαντήσει.',
  'Lumina has too much work right now. Try again in a minute.': 'Η Lumina έχει πολλή δουλειά αυτή τη στιγμή. Δοκιμάστε ξανά σε ένα λεπτό.',
  "This question can’t be opened any more. Ask for another one.": "Αυτή η ερώτηση δεν ανοίγει πια. Ζητήστε άλλη.",
  "Write the exercise first, then your solution under it.": "Γράψτε πρώτα την άσκηση και από κάτω τη λύση σας.",
  "Paste the text of the exercise first.": "Επικολλήστε πρώτα το κείμενο της άσκησης.",
  "Paste one exercise at a time.": "Επικολλήστε μία άσκηση κάθε φορά.",
  "This experiment cannot work out that exercise. It has to ask for something the experiment shows, with nothing extra.": "Αυτό το πείραμα δεν λύνει αυτή την άσκηση. Πρέπει να ζητά κάτι που δείχνει το πείραμα, χωρίς επιπλέον στοιχεία.",
  "Lumina can’t read the exercise now. You can still pick one from the list and write your own numbers in it.": "Η Lumina δεν μπορεί να διαβάσει την άσκηση τώρα. Μπορείτε να διαλέξετε μία από τη λίστα και να γράψετε τους δικούς σας αριθμούς.",
  "That step is not there any more.": "Αυτό το βήμα δεν υπάρχει πια.",
  "Lumina’s reply gave the answer away, so you don’t see it. The method of the step is above.": "Η απάντηση της Lumina φανέρωνε τη λύση, γι’ αυτό δεν τη βλέπετε. Η μέθοδος του βήματος είναι από πάνω.",
  "Lumina can’t answer questions now. The method and the steps work without it.": "Η Lumina δεν μπορεί να απαντήσει τώρα. Η μέθοδος και τα βήματα λειτουργούν και χωρίς αυτήν.",
  "That is too long. Send one exercise at a time.": "Είναι πολύ μεγάλο. Στείλτε μία άσκηση κάθε φορά.",
  "Lumina can’t read the exercise now. The check of the steps works without it.": "Η Lumina δεν μπορεί να διαβάσει την άσκηση τώρα. Ο έλεγχος των βημάτων λειτουργεί και χωρίς αυτήν.",
  "There is no question here that the app can mark. Practise this section with a paper.": "Εδώ δεν υπάρχει ερώτηση που να διορθώνει η εφαρμογή. Εξασκηθείτε σε αυτή την ενότητα με ένα θέμα.",
  "Write an answer first.": "Γράψτε πρώτα μια απάντηση.",
  "Write your question first.": "Γράψτε πρώτα την ερώτησή σας.",
  "Lumina can’t answer questions now. The exercises, the hints and the solutions work without it.": "Η Lumina δεν μπορεί να απαντήσει τώρα. Οι ασκήσεις, οι υποδείξεις και οι λύσεις λειτουργούν και χωρίς αυτή.",
  "Lumina’s reply gave the answer away, so you don’t see it. Try this: take one statement and find the word that decides whether it holds. What does your book say about it?": "Η απάντηση της Lumina μαρτυρούσε τη λύση, γι’ αυτό δεν τη βλέπετε. Δοκιμάστε αυτό: πάρτε μία πρόταση και βρείτε τη λέξη από την οποία εξαρτάται αν ισχύει. Τι λέει γι’ αυτήν το βιβλίο σας;",
  "Lumina’s reply gave the answer away, so you don’t see it. Try this: say in your own words what the question asks. Which option can you rule out first, and why?": "Η απάντηση της Lumina μαρτυρούσε τη λύση, γι’ αυτό δεν τη βλέπετε. Δοκιμάστε αυτό: πείτε με δικά σας λόγια τι ζητά η ερώτηση. Ποια επιλογή μπορείτε να αποκλείσετε πρώτη, και γιατί;",
  "Lumina’s reply gave the answer away, so you don’t see it. Try this: write down what is given and what is asked. Which rule or definition connects them?": "Η απάντηση της Lumina μαρτυρούσε τη λύση, γι’ αυτό δεν τη βλέπετε. Δοκιμάστε αυτό: γράψτε τι δίνεται και τι ζητείται. Ποιος κανόνας ή ορισμός τα συνδέει;",
  'Lumina can’t read photos now. Type the text yourself.': 'Η Lumina δεν μπορεί να διαβάσει φωτογραφίες τώρα. Γράψτε το κείμενο μόνοι σας.',
  'This photo is too large.': 'Η φωτογραφία είναι πολύ μεγάλη.',
  'This photo could not be opened.': 'Η φωτογραφία δεν άνοιξε.',
  'No more photos fit here. Delete one first.': 'Δεν χωρούν άλλες φωτογραφίες εδώ. Διαγράψτε πρώτα μία.',
  'Photos are no longer taken for this paper. Give your pages to your teacher.': 'Δεν δέχεται πια φωτογραφίες αυτό το διαγώνισμα. Δώστε τις σελίδες σας στον καθηγητή σας.',
  'There is no room for more photos now. Give your pages to your teacher.': 'Δεν υπάρχει χώρος για άλλες φωτογραφίες τώρα. Δώστε τις σελίδες σας στον καθηγητή σας.',
  'This photo can no longer be changed.': 'Αυτή η φωτογραφία δεν αλλάζει πια.',
  'This page has text already.': 'Αυτή η σελίδα έχει ήδη κείμενο.',
  'This photo is no longer here. Photos are deleted after 90 days.': 'Αυτή η φωτογραφία δεν υπάρχει πια. Οι φωτογραφίες διαγράφονται μετά από 90 ημέρες.',
  'There are not enough questions here that the app can mark by itself. Choose a chapter or another section.': 'Εδώ δεν υπάρχουν αρκετές ερωτήσεις που να μπορεί να διορθώσει μόνη της η εφαρμογή. Διαλέξτε κεφάλαιο ή άλλη ενότητα.',
  'This check is no longer here.': 'Αυτό το τεστ δεν υπάρχει πια.',
  'Give the results after the second time: each student then writes what a classmate wrote first.': 'Δώστε τα αποτελέσματα μετά τη δεύτερη φορά: τότε κάθε μαθητής γράφει ό,τι έγραψε πρώτα ένας συμμαθητής του.',
  'This classroom has too many papers. Delete one first.': 'Η τάξη έχει πάρα πολλά διαγωνίσματα. Διαγράψτε πρώτα ένα.',
  'The marks have been given to the class and no longer change.': 'Οι βαθμοί ανακοινώθηκαν στην τάξη και δεν αλλάζουν πια.',
  'These marks can’t be saved. Give every answer a mark within its limits.': 'Αυτοί οι βαθμοί δεν αποθηκεύονται. Δώστε σε κάθε απάντηση βαθμό μέσα στα όριά της.',
  'Your teacher has closed this paper.': 'Ο καθηγητής σας έκλεισε το διαγώνισμα.',
  'This paper already has as many sheets as it can take.': 'Το διαγώνισμα έχει ήδη όσα γραπτά χωράει.',
  'Sign in, or open this from your classroom, to see your files.': 'Συνδεθείτε, ή ανοίξτε το από την τάξη σας, για να δείτε τα αρχεία σας.',
  'Your files have reached the limit. Delete one you do not need.': 'Τα αρχεία σας έφτασαν στο όριο. Διαγράψτε κάποιο που δεν χρειάζεστε.',
  'This file has too many pages. Split it into parts.': 'Το αρχείο έχει πάρα πολλές σελίδες. Χωρίστε το σε μέρη.',
  'No text could be read in this file. It is probably a scan, or its fonts cannot be read.': 'Δεν διαβάστηκε κείμενο σε αυτό το αρχείο. Μάλλον είναι σάρωση, ή οι γραμματοσειρές του δεν διαβάζονται.',
  'There is no such file.': 'Δεν υπάρχει τέτοιο αρχείο.',
  'This page has no text.': 'Αυτή η σελίδα δεν έχει κείμενο.',
  'This link doesn’t work any more. Ask whoever sent it for a new one.': 'Ο σύνδεσμος δεν ισχύει πια. Ζητήστε νέον από όποιον σας τον έστειλε.',
  'Only the owner of the site can invite teachers.': 'Μόνο ο κάτοχος της σελίδας προσκαλεί εκπαιδευτικούς.',
  'Only the owner of the site sees the trial.': 'Μόνο ο κάτοχος της σελίδας βλέπει την πιλοτική εφαρμογή.',
  'The trial of this school has ended.': 'Η πιλοτική εφαρμογή σε αυτό το φροντιστήριο έχει τελειώσει.',
  'Write the name of the school.': 'Γράψτε το όνομα του φροντιστηρίου.',
  'One of the numbers is out of its limits.': 'Κάποιος αριθμός είναι έξω από τα όριά του.',
  'There are too many schools. Delete one first.': 'Υπάρχουν πάρα πολλά φροντιστήρια. Διαγράψτε πρώτα ένα.',
  'There is no such school.': 'Δεν υπάρχει τέτοιο φροντιστήριο.',
  'Write your name and what you do at the school.': 'Γράψτε το όνομά σας και την ιδιότητά σας στο φροντιστήριο.',
  'Students and parents must have been told before the first lesson.': 'Μαθητές και γονείς πρέπει να έχουν ενημερωθεί πριν από το πρώτο μάθημα.',
  'Agree to the plan first, on the page of the trial.': 'Συμφωνήστε πρώτα στο σχέδιο, στη σελίδα της πιλοτικής εφαρμογής.',
  'Each class needs at least 5 students and means from 0 to 100.': 'Κάθε τμήμα θέλει τουλάχιστον 5 μαθητές και μέσους όρους από 0 ως 100.',
  'Answer the three questions first.': 'Απαντήστε πρώτα στις τρεις ερωτήσεις.',
  'Choose a subject.': 'Επιλέξτε μάθημα.',
  'Write the teacher’s name.': 'Γράψτε το όνομα του εκπαιδευτικού.',
  'There are too many invitations. Delete one first.': 'Υπάρχουν πάρα πολλές προσκλήσεις. Διαγράψτε πρώτα μία.',
  'There is no such invitation.': 'Δεν υπάρχει τέτοια πρόσκληση.',
  'There is no such section.': 'Δεν υπάρχει τέτοια ενότητα.',
  'There is no such question.': 'Δεν υπάρχει τέτοια ερώτηση.',
  'There is no such remark.': 'Δεν υπάρχει τέτοια παρατήρηση.',
  'A teacher has found a mistake in the questions of this part, so they are not given until it is corrected. Choose another part or section.': 'Καθηγητής βρήκε λάθος στις ερωτήσεις αυτού του μέρους και δεν δίνονται μέχρι να διορθωθεί. Διαλέξτε άλλο μέρος ή άλλη ενότητα.',
  'There are not enough questions here yet that two teachers have approved. Choose something else, or ask for one teacher.': 'Δεν υπάρχουν ακόμη εδώ αρκετές ερωτήσεις που έχουν εγκρίνει δύο εκπαιδευτικοί. Διαλέξτε κάτι άλλο ή ζητήστε έγκριση από έναν.',
  'Write your specialty.': 'Γράψτε την ειδικότητά σας.',
  'We need both statements to count your opinion.': 'Χρειάζονται και οι δύο δηλώσεις για να μετρήσει η γνώμη σας.',
  'Answer every part first, in a form the app can read, or look at our answer.': 'Απαντήστε πρώτα σε όλα τα μέρη, σε μορφή που διαβάζει η εφαρμογή, ή δείτε τη δική μας απάντηση.',
  'Write your specialty first, on the first page.': 'Γράψτε πρώτα την ειδικότητά σας, στην πρώτη σελίδα.',
  'There are not enough questions approved by a teacher here yet. Choose something else, or give all the questions.': 'Δεν υπάρχουν ακόμη αρκετές ερωτήσεις εγκεκριμένες από καθηγητή εδώ. Διαλέξτε κάτι άλλο ή δώστε όλες τις ερωτήσεις.',
  'This link has been closed. What you wrote is kept.': 'Ο σύνδεσμος έκλεισε. Όσα γράψατε έχουν κρατηθεί.',
  'This question has changed. Load the page again.': 'Αυτή η ερώτηση άλλαξε. Φορτώστε ξανά τη σελίδα.',
  'Say whether the question is right.': 'Πείτε αν η ερώτηση είναι σωστή.',
  'Write what is wrong.': 'Γράψτε τι είναι λάθος.',
  'There is no such paper.': 'Δεν υπάρχει τέτοιο διαγώνισμα.',
  'Lumina can’t read texts now. Write your own remarks.': 'Η Lumina δεν μπορεί να διαβάσει κείμενα τώρα. Γράψτε τις δικές σας παρατηρήσεις.',
  'The AI key of this site is not accepted, so Lumina can’t answer. Tell the person who runs the site.': 'Το κλειδί τεχνητής νοημοσύνης του ιστότοπου δεν γίνεται δεκτό, γι’ αυτό η Lumina δεν μπορεί να απαντήσει. Ενημερώστε όποιον διαχειρίζεται τον ιστότοπο.',
  'Your AI key is not accepted. Check it in the AI settings.': 'Το κλειδί σας δεν γίνεται δεκτό. Ελέγξτε το στις ρυθμίσεις τεχνητής νοημοσύνης.',
  'Lumina didn’t answer. Try again in a while.': 'Η Lumina δεν απάντησε. Δοκιμάστε ξανά σε λίγο.',
  'The questions of this paper have changed since you started. Start it again.': 'Τα θέματα του διαγωνίσματος άλλαξαν από τότε που αρχίσατε. Ξεκινήστε το από την αρχή.',
  'The server is changing over. Try again in a moment.': 'Γίνεται αλλαγή διακομιστή. Δοκιμάστε ξανά σε λίγο.',
  'Reload the page to join the class.': 'Φορτώστε ξανά τη σελίδα για να μπείτε στην τάξη.',
  'The server is still loading saved data. Try again in a minute.': 'Ο διακομιστής φορτώνει ακόμη τα αποθηκευμένα δεδομένα. Δοκιμάστε ξανά σε ένα λεπτό.',
  'The question bank is empty. Add questions first.': 'Η τράπεζα ερωτήσεων είναι άδεια. Προσθέστε πρώτα ερωτήσεις.',
  'These questions have no answer choices. Pick multiple-choice or true/false questions.': 'Αυτές οι ερωτήσεις δεν έχουν επιλογές απάντησης. Επιλέξτε ερωτήσεις πολλαπλής επιλογής ή σωστό/λάθος.',
  // Phase 25: schools, privacy, LMS export
  'Sign in first.': 'Συνδεθείτε πρώτα.',
  'Schools are for teacher accounts.': 'Τα σχολεία είναι για λογαριασμούς καθηγητών.',
  'Something went wrong. Try again.': 'Κάτι πήγε στραβά. Δοκιμάστε ξανά.',
  'Give the school a name.': 'Δώστε όνομα στο σχολείο.',
  'You already belong to a school. Leave it first.': 'Ανήκετε ήδη σε σχολείο. Αποχωρήστε πρώτα από αυτό.',
  'Type the invite code.': 'Γράψτε τον κωδικό πρόσκλησης.',
  'That invite code is not valid. Ask your school admin for a new one.': 'Ο κωδικός πρόσκλησης δεν είναι έγκυρος. Ζητήστε νέο από τον διαχειριστή του σχολείου.',
  'You are not a member of this school.': 'Δεν είστε μέλος αυτού του σχολείου.',
  'Choose owner, admin or teacher.': 'Επιλέξτε κάτοχο, διαχειριστή ή καθηγητή.',
  'That person is not in this school.': 'Αυτό το άτομο δεν είναι σε αυτό το σχολείο.',
  'Your role cannot make that change.': 'Ο ρόλος σας δεν επιτρέπει αυτή την αλλαγή.',
  'A school needs at least one owner. Make someone else owner first.': 'Ένα σχολείο χρειάζεται τουλάχιστον έναν κάτοχο. Ορίστε πρώτα άλλον κάτοχο.',
  'Your role cannot remove that person.': 'Ο ρόλος σας δεν επιτρέπει να αφαιρέσετε αυτό το άτομο.',
  'Only admins can change the invite code.': 'Μόνο οι διαχειριστές αλλάζουν τον κωδικό πρόσκλησης.',
  'Only admins can change school settings.': 'Μόνο οι διαχειριστές αλλάζουν τις ρυθμίσεις του σχολείου.',
  'Only admins can rename the school.': 'Μόνο οι διαχειριστές μετονομάζουν το σχολείο.',
  'Only school admins can see the overview.': 'Μόνο οι διαχειριστές του σχολείου βλέπουν την επισκόπηση.',
  'Type your email address to confirm.': 'Γράψτε το email σας για επιβεβαίωση.',
  'You are the only owner of your school. Make another teacher owner first.': 'Είστε ο μόνος κάτοχος του σχολείου σας. Ορίστε πρώτα άλλον καθηγητή ως κάτοχο.',
  'This classroom has no quizzes or homework to export yet.': 'Αυτή η τάξη δεν έχει ακόμη κουίζ ή εργασίες για εξαγωγή.',
  // Phase 16
  'Cancelled. Nothing was changed.': 'Ακυρώθηκε. Δεν άλλαξε τίποτα.',
  'That took too long, so I stopped. Nothing was changed. Try again.': 'Άργησε πολύ, οπότε σταμάτησα. Δεν άλλαξε τίποτα. Δοκίμασε ξανά.',
  'The sketch is too big to share. Remove some parts and try again.': 'Το σχέδιο είναι πολύ μεγάλο για να μοιραστεί. Αφαιρέστε κάποια κομμάτια και δοκιμάστε ξανά.',
  // Accounts
  'Sign in to confirm your email.': 'Συνδεθείτε για να επιβεβαιώσετε το email σας.',
  'Your email is already confirmed.': 'Το email σας έχει ήδη επιβεβαιωθεί.',
  'A link was just sent. Please wait a minute before asking for another.':
    'Μόλις στάλθηκε σύνδεσμος. Περιμένετε ένα λεπτό πριν ζητήσετε άλλον.',
  'Email isn’t set up on this server yet, so the link can’t be sent. Ask whoever runs Lumina at your school.':
    'Η αποστολή email δεν έχει ρυθμιστεί ακόμη σε αυτόν τον διακομιστή, οπότε ο σύνδεσμος δεν μπορεί να σταλεί. Ρωτήστε όποιον διαχειρίζεται το Lumina στο σχολείο σας.',
  'The email couldn’t be sent. Please try again in a few minutes.': 'Το email δεν στάλθηκε. Δοκιμάστε ξανά σε λίγα λεπτά.',
  'This confirmation link isn’t valid.': 'Αυτός ο σύνδεσμος επιβεβαίωσης δεν είναι έγκυρος.',
  'This confirmation link has expired. Sign in and ask for a new one.':
    'Αυτός ο σύνδεσμος επιβεβαίωσης έχει λήξει. Συνδεθείτε και ζητήστε νέο.',
  'This confirmation link isn’t valid or was already used. Sign in and ask for a new one.':
    'Αυτός ο σύνδεσμος επιβεβαίωσης δεν είναι έγκυρος ή έχει ήδη χρησιμοποιηθεί. Συνδεθείτε και ζητήστε νέο.',
  'Authentication required. Please sign in to create or access workspaces.':
    'Απαιτείται σύνδεση. Συνδεθείτε για να δημιουργήσετε ή να ανοίξετε χώρους εργασίας.',
  'Please enter a valid email address.': 'Γράψτε ένα έγκυρο email.',
  'Please enter your name (at least 2 characters).': 'Γράψτε το όνομά σας (τουλάχιστον 2 χαρακτήρες).',
  'Password must be at least 8 characters long.': 'Ο κωδικός πρέπει να έχει τουλάχιστον 8 χαρακτήρες.',
  'An account with this email already exists.': 'Υπάρχει ήδη λογαριασμός με αυτό το email.',
  'Email and password are required.': 'Χρειάζονται email και κωδικός.',
  'Invalid email or password.': 'Λάθος email ή κωδικός.',
  'Too many authentication attempts. Please wait a few minutes and try again.':
    'Πάρα πολλές προσπάθειες σύνδεσης. Περιμένετε λίγα λεπτά και δοκιμάστε ξανά.',

  // Formulas
  'Writing a formula from a description needs an AI key. Type the formula instead, e.g. F = m·a.':
    'Για να γραφτεί ένας τύπος από περιγραφή χρειάζεται κλειδί AI. Πληκτρολογήστε τον τύπο, π.χ. F = m·a.',
  'Which formula?': 'Ποιος τύπος;',
  'I couldn’t tell which formula you meant.': 'Δεν κατάλαβα ποιον τύπο εννοείτε.',
  'Describe the formula you want.': 'Περιγράψτε τον τύπο που θέλετε.',

  // Diagrams
  'What should I draw?': 'Τι να σχεδιάσω;',
  'I can’t change this drawing that way. Move its sliders, or ask for the new one by its name.': 'Δεν μπορώ να αλλάξω έτσι αυτό το σχέδιο. Μετακινήστε τους ρυθμιστές του ή ζητήστε το νέο με το όνομά του.',
  'Changing a diagram in words needs an AI key.': 'Για να αλλάξει ένα διάγραμμα με λόγια χρειάζεται κλειδί AI.',
  'Drawing that needs an AI key. Pick one of the ready-made diagrams instead.':
    'Για αυτό το σχέδιο χρειάζεται κλειδί AI. Διαλέξτε ένα από τα έτοιμα διαγράμματα.',
  'I haven’t changed anything. Tell me what to mark or write.': 'Δεν άλλαξα τίποτα. Πείτε μου τι να σημειώσω ή να γράψω.',
  'Which function?': 'Ποια συνάρτηση;',
  'Where does x go?': 'Πού τείνει το x;',
  'The tangent at which point?': 'Σε ποιο σημείο είναι η εφαπτομένη;',
  'I couldn’t tell what to draw.': 'Δεν κατάλαβα τι να σχεδιάσω.',
  'Notes about what?': 'Σημειώσεις για ποιο θέμα;',
  'What should I show?': 'Τι να δείξω;',
  'Describe what you want to simulate.': 'Περιγράψτε τι θέλετε να προσομοιώσετε.',
  'Building a simulation needs an AI key. The ready ones are under “Set-ups”.': 'Για να φτιαχτεί προσομοίωση χρειάζεται κλειδί AI. Οι έτοιμες βρίσκονται στις «Διατάξεις».',
  'I couldn’t tell what to simulate. Say which quantities change and what affects them.': 'Δεν κατάλαβα τι να προσομοιώσω. Πείτε ποια μεγέθη αλλάζουν και από τι εξαρτώνται.',
  'I tried twice, but the simulation did not pass the checks of units and numbers, so I’m not showing it. Describe it more simply, or say which law it follows.': 'Προσπάθησα δύο φορές, αλλά η προσομοίωση δεν πέρασε τους ελέγχους μονάδων και αριθμών, γι’ αυτό δεν τη δείχνω. Περιγράψτε την πιο απλά ή πείτε ποιος νόμος ισχύει.',
  'Couldn’t build the simulation.': 'Δεν μπόρεσα να φτιάξω την προσομοίωση.',
  'What should I simulate?': 'Τι να προσομοιώσω;',
  'Describe the diagram you want.': 'Περιγράψτε το διάγραμμα που θέλετε.',
  'That diagram description isn’t valid.': 'Η περιγραφή του διαγράμματος δεν είναι έγκυρη.',
  'Couldn’t draw the diagram.': 'Δεν ήταν δυνατό να σχεδιαστεί το διάγραμμα.',

  // Classrooms
  'Classroom not found.': 'Η τάξη δεν βρέθηκε.',
  'Classroom room not found.': 'Η τάξη δεν βρέθηκε.',
  'Source classroom not found.': 'Η αρχική τάξη δεν βρέθηκε.',
  'Classroom no longer exists.': 'Η τάξη δεν υπάρχει πια.',
  'Not joined to any classroom.': 'Δεν έχετε μπει σε κάποια τάξη.',
  'The classroom closed.': 'Η τάξη έκλεισε.',
  'Malformed WebSocket JSON payload.': 'Λάθος μήνυμα σύνδεσης.',
  'Teacher authorization failed. Please create a room or check your session token.':
    'Η ταυτοποίηση καθηγητή απέτυχε. Δημιουργήστε μια τάξη ή ανοίξτε την ξανά από τον λογαριασμό σας.',
  'Not authorized to duplicate this private classroom.': 'Δεν έχετε δικαίωμα να αντιγράψετε αυτή την ιδιωτική τάξη.',
  'Someone else is using this place in the class. Reload the page to join again.': 'Κάποιος άλλος χρησιμοποιεί αυτή τη θέση στην τάξη. Ανανεώστε τη σελίδα για να μπείτε ξανά.',
  'This website may not use this server.': 'Αυτός ο ιστότοπος δεν επιτρέπεται να χρησιμοποιεί τον διακομιστή.',
  'Not authorized to delete this classroom.': 'Δεν έχετε δικαίωμα να διαγράψετε αυτή την τάξη.',
  'Not authorized to launch exit tickets on this classroom.': 'Δεν έχετε δικαίωμα να ξεκινήσετε κάρτες εξόδου σε αυτή την τάξη.',
  'roomCode is required.': 'Λείπει ο κωδικός τάξης.',
  'Session recap not found.': 'Η ανασκόπηση του μαθήματος δεν βρέθηκε.',
  'Homework assignment not found.': 'Η εργασία δεν βρέθηκε.',
  'Student name is required.': 'Χρειάζεται το όνομα του μαθητή.',
  'Study space not found.': 'Ο χώρος μελέτης δεν βρέθηκε.',
  'Not authorized to access this private Study Lab.': 'Δεν έχετε πρόσβαση σε αυτόν τον ιδιωτικό χώρο μελέτης.',
  'Assessment not found.': 'Η αξιολόγηση δεν βρέθηκε.',
  'Question is required.': 'Γράψτε μια ερώτηση.',
  'Question prompt is required.': 'Γράψτε την εκφώνηση της ερώτησης.',
  'Not authorized to delete this question bank item.': 'Δεν έχετε δικαίωμα να διαγράψετε αυτή την ερώτηση.',
  'Question bank item not found.': 'Η ερώτηση δεν βρέθηκε.',
  'Course name is required.': 'Γράψτε το όνομα του τμήματος.',
  'Not authorized to modify this course.': 'Δεν έχετε δικαίωμα να αλλάξετε αυτό το τμήμα.',
  'Course not found.': 'Το τμήμα δεν βρέθηκε.',
  'This course belongs to another teacher.': 'Αυτό το τμήμα ανήκει σε άλλον εκπαιδευτικό.',
  'Another course already has this code. Choose a different one.': 'Ένα άλλο τμήμα έχει ήδη αυτόν τον κωδικό. Διαλέξτε διαφορετικό.',
  'This class is closed. Join it first, and once your teacher lets you in you can take the lesson with you.':
    'Αυτή η τάξη είναι κλειστή. Μπες πρώτα στην τάξη και, όταν σε δεχτεί ο εκπαιδευτικός, θα μπορείς να πάρεις το μάθημα μαζί σου.',
  'Not authorized to delete this course.': 'Δεν έχετε δικαίωμα να διαγράψετε αυτό το τμήμα.',
  'URL is required.': 'Χρειάζεται διεύθυνση (URL).',
  'Source title and extracted text are required.': 'Χρειάζονται τίτλος και κείμενο της πηγής.',

  // AI features
  'Invalid or missing AI action.': 'Άγνωστη ενέργεια AI.',
  'Invalid or missing copilot mode.': 'Άγνωστη λειτουργία βοηθού.',
  'Type a question for the Copilot.': 'Γράψτε μια ερώτηση για τον βοηθό.',
  'Add at least 3 sticky notes with text to group them.': 'Προσθέστε τουλάχιστον 3 αυτοκόλλητα με κείμενο για να τα ομαδοποιήσετε.',
  'There are no slides to build a handout from.': 'Δεν υπάρχουν διαφάνειες για να φτιαχτεί φυλλάδιο.',
  'This is too large to send.': 'Είναι πολύ μεγάλο για να σταλεί.',
  'The request could not be read.': 'Το αίτημα δεν ήταν δυνατό να διαβαστεί.',
  'The saved data can’t be reached right now. Please try again in a moment.': 'Τα αποθηκευμένα δεδομένα δεν είναι διαθέσιμα αυτή τη στιγμή. Δοκιμάστε ξανά σε λίγο.',
  'Something went wrong on the server. Please try again.': 'Κάτι πήγε στραβά στον διακομιστή. Δοκιμάστε ξανά.',
  'Not found.': 'Δεν βρέθηκε.',
  'AI unavailable': 'Το AI δεν είναι διαθέσιμο',
  'Lumina could not reach the AI. Try again or use the buttons.':
    'Η Lumina δεν μπόρεσε να συνδεθεί με το AI. Δοκιμάστε ξανά ή χρησιμοποιήστε τα κουμπιά.',
  'I got mixed up on that one. Please say it again.': 'Μπερδεύτηκα με αυτό. Πείτε το ξανά, παρακαλώ.',
  'The quick test took too long. Try again in a moment.': 'Το γρήγορο τεστ άργησε πολύ. Δοκιμάστε ξανά σε λίγο.',
  'Too many quick tests at once. Wait a minute and try again.': 'Πάρα πολλά τεστ μαζί. Περιμένετε ένα λεπτό και δοκιμάστε ξανά.',
  'Could not make the quick test.': 'Δεν ήταν δυνατό να φτιαχτεί το γρήγορο τεστ.',
  'Nothing has been taught yet. Teach for a bit, then ask for a quick test.':
    'Δεν έχει διδαχθεί κάτι ακόμη. Κάντε λίγο μάθημα και μετά ζητήστε γρήγορο τεστ.',
  'Quick tests need an AI key, or more lesson notes to build questions from.':
    'Για γρήγορο τεστ χρειάζεται κλειδί AI ή περισσότερες σημειώσεις μαθήματος.',
  'The AI did not return usable questions. Try again.': 'Το AI δεν έδωσε κατάλληλες ερωτήσεις. Δοκιμάστε ξανά.',
  'Note-taking failed': 'Οι σημειώσεις απέτυχαν',

  // Voice replies
  'Say a command after “Lumina”.': 'Πείτε μια εντολή μετά το «Λούμινα».',
  'Where should the slide go?': 'Πού να πάει η διαφάνεια;',
  'What should I do with the scoreboard?': 'Τι να κάνω με τη βαθμολογία;',
  'Which slide number?': 'Ποιος αριθμός διαφάνειας;',
  'What should I write?': 'Τι να γράψω;',
  'How long should the timer run?': 'Για πόση ώρα να μετρήσει το χρονόμετρο;',
  'How much time should I add?': 'Πόσο χρόνο να προσθέσω;',
  'What should I do with the raised hands?': 'Τι να κάνω με τα σηκωμένα χέρια;',
  'Whose work should I show?': 'Ποιανού τη δουλειά να δείξω;',
  'Too many commands at once. Try again in a moment.': 'Πάρα πολλές εντολές μαζί. Δοκιμάστε ξανά σε λίγο.',
  'Without an AI key I know: next slide, new slide, timer, undo, write …':
    'Χωρίς κλειδί AI καταλαβαίνω: επόμενη διαφάνεια, νέα διαφάνεια, χρονόμετρο, αναίρεση, γράψε …',
  'I can change slides, write, run timers, quizzes and more.':
    'Μπορώ να αλλάζω διαφάνειες, να γράφω, να βάζω χρονόμετρο, να φτιάχνω τεστ και άλλα.',

  // Phase 13 tools
  'No students are connected.': 'Δεν είναι συνδεδεμένος κανένας μαθητής.',
  'There has been no quiz yet.': 'Δεν έχει γίνει τεστ ακόμα.',
  'Nobody has said they are lost.': 'Κανείς δεν έχει δηλώσει ότι χάθηκε.',
  'Everyone has answered.': 'Όλοι έχουν απαντήσει.',
  'Nobody got it wrong.': 'Κανείς δεν έκανε λάθος.',
  'Everyone has taken part.': 'Όλοι έχουν συμμετάσχει.',
  'Groups need at least two students.': 'Χρειάζονται τουλάχιστον δύο μαθητές για ομάδες.',
  'Which problem should I solve?': 'Ποιο πρόβλημα να λύσω;',
  'I couldn’t write a program that runs. Say it in other words.': 'Δεν κατάφερα να γράψω πρόγραμμα που εκτελείται. Πείτε το με άλλα λόγια.',
  'I couldn’t tell what the program should do.': 'Δεν κατάλαβα τι πρέπει να κάνει το πρόγραμμα.',
  'This program has too many variables for one table.': 'Το πρόγραμμα έχει πάρα πολλές μεταβλητές για έναν πίνακα.',
  'There is no program on this slide yet.': 'Δεν υπάρχει ακόμη πρόγραμμα σε αυτή τη διαφάνεια.',
  'What should the program do?': 'Τι θα κάνει το πρόγραμμα;',
  'What should I work out?': 'Τι να υπολογίσω;',
  'Give me numbers to work out, not a function of x.': 'Πείτε μου αριθμούς να υπολογίσω, όχι συνάρτηση του x.',
  'That doesn’t give a number (a division by zero?).': 'Αυτό δεν βγάζει αριθμό (διαίρεση με το μηδέν;).',
  'An exercise like which one?': 'Παρόμοια με ποια άσκηση;',
  'A hint for which problem?': 'Υπόδειξη για ποιο πρόβλημα;',
  'This needs an AI key.': 'Αυτό χρειάζεται κλειδί AI.',
  'Which item should I mark?': 'Ποιο στοιχείο να σημειώσω;',
  'Which part of the drawing do you mean?': 'Ποιο μέρος του σχεδίου εννοείτε;',
  'Solving step by step needs an AI key.': 'Η λύση βήμα βήμα χρειάζεται κλειδί AI.',
  'I couldn’t tell which problem you meant.': 'Δεν κατάλαβα ποιο πρόβλημα εννοείτε.',
  'I couldn’t tell which two items to connect.': 'Δεν κατάλαβα ποια δύο στοιχεία να ενώσω.',
  'I couldn’t tell which item on the slide you meant.': 'Δεν κατάλαβα ποιο στοιχείο της διαφάνειας εννοείτε.',
  'That item is no longer on the board.': 'Αυτό το στοιχείο δεν υπάρχει πια στον πίνακα.',
  'I looked it up but couldn’t finish. Try again.': 'Το έψαξα αλλά δεν ολοκλήρωσα. Δοκιμάστε ξανά.',
  'What should the slide be called?': 'Πώς να ονομάσω τη διαφάνεια;',
  'Which item, and where to?': 'Ποιο στοιχείο, και πού να πάει;',
  'Which number should I animate?': 'Ποια τιμή να μεταβάλλω;',
  'Which number should I change, and to what?': 'Ποια τιμή να αλλάξω, και σε τι;',
  'What should I do with the experiment?': 'Τι να κάνω με το πείραμα;',
  'Which question?': 'Ποια ερώτηση;',
  'Which student?': 'Ποιον μαθητή ή ποια μαθήτρια;',
  'Which item, and to which slide?': 'Ποιο στοιχείο, και σε ποια διαφάνεια;',
  'Which item should I remove?': 'Ποιο στοιχείο να αφαιρέσω;',
  'That text is too long to be written again without losing some of it. Tell me which line to change.': 'Αυτό το κείμενο είναι πολύ μεγάλο για να το ξαναγράψω χωρίς να χαθεί κάτι. Πείτε μου ποια γραμμή να αλλάξω.',
  'I could only find the same exercise again. Tell me the numbers you want.': 'Βρήκα μόνο την ίδια άσκηση. Πείτε μου ποιους αριθμούς θέλετε.',
  'Which item should I change?': 'Ποιο στοιχείο να αλλάξω;',
  'Which item should I highlight?': 'Ποιο στοιχείο να τονίσω;',
  'Which two items should I connect?': 'Ποια δύο στοιχεία να ενώσω;',
  'A table for which function?': 'Πίνακα τιμών για ποια συνάρτηση;',
  'What should the message say?': 'Τι να λέει το μήνυμα;',
  'Which exercise? I have none of the experiment’s on this slide.': 'Ποια άσκηση; Δεν έχω καμία του πειράματος σε αυτή τη διαφάνεια.',
  'What should I remember?': 'Τι να θυμάμαι;',
  'What should I add to the notes?': 'Τι να προσθέσω στις σημειώσεις;',

  // School memory
  'Sign in to see what Lumina remembers. Memory is kept per school account.':
    'Συνδεθείτε για να δείτε τι θυμάται η Lumina. Η μνήμη κρατιέται ανά σχολικό λογαριασμό.',
  'Only teachers can see school memory.': 'Μόνο οι καθηγητές βλέπουν τη μνήμη του σχολείου.',
  'This account can’t keep school memory.': 'Αυτός ο λογαριασμός δεν μπορεί να κρατήσει μνήμη σχολείου.',
  'Choose curriculum, preference or misconception.': 'Διαλέξτε ύλη, προτίμηση ή συχνό λάθος.',
  'Write at least a few words.': 'Γράψτε τουλάχιστον λίγες λέξεις.',
  'That note could not be saved.': 'Η σημείωση δεν αποθηκεύτηκε.',
  'That note is already gone.': 'Η σημείωση έχει ήδη διαγραφεί.',
  'The questions of this part are being corrected, so they are not given now.': 'Οι ερωτήσεις αυτού του μέρους διορθώνονται, γι’ αυτό δεν δίνονται τώρα.',
  'Could not make the plan. Try again.': 'Δεν έγινε το πλάνο. Δοκιμάστε ξανά.',
  'Could not give the questions. Try again.': 'Δεν δόθηκαν οι ερωτήσεις. Δοκιμάστε ξανά.',
  'Only the teacher of this classroom can do this.': 'Αυτό μπορεί να το κάνει μόνο ο εκπαιδευτικός της τάξης.',
  'Only the teacher who owns this classroom can save it to school memory.':
    'Μόνο ο καθηγητής της τάξης μπορεί να την αποθηκεύσει στη μνήμη του σχολείου.',
  'Demo lessons aren’t saved to school memory.': 'Τα δοκιμαστικά μαθήματα δεν αποθηκεύονται στη μνήμη του σχολείου.',
  'Lumina couldn’t save this lesson. Try again in a moment.': 'Η Lumina δεν μπόρεσε να αποθηκεύσει το μάθημα. Δοκιμάστε ξανά σε λίγο.',
  'Sign in to keep school memory. Classrooms without an account don’t keep notes.':
    'Συνδεθείτε για να κρατάτε μνήμη σχολείου. Οι τάξεις χωρίς λογαριασμό δεν κρατούν σημειώσεις.',
  // Phase 15
  'Which value, and from which unit to which?': 'Ποια τιμή, και από ποια μονάδα σε ποια;',
  'There is nothing to sum up yet: turn on Live lesson so I can hear the lesson.':
    'Δεν υπάρχει ακόμα κάτι για σύνοψη: ενεργοποιήστε το Ζωντανό μάθημα για να ακούω το μάθημα.',
  'There is too little to sum up yet.': 'Είναι ακόμα πολύ λίγα για σύνοψη.',
  'Which background?': 'Ποιο φόντο;',
  'Which template?': 'Ποιο πρότυπο;',
  'Which experiment?': 'Ποιο πείραμα;',
  'Which part of the book? Say the class and the topic.':
    'Ποιο μέρος του βιβλίου; Πείτε την τάξη και το θέμα.',
  'There is no more of this book on that side.':
    'Το βιβλίο δεν έχει άλλη ενότητα προς τα εκεί.',
  'I couldn’t find that in the school books’ contents. Say it as the book’s title has it, or its number.':
    'Δεν το βρήκα στα περιεχόμενα των σχολικών βιβλίων. Πείτε το όπως το λέει ο τίτλος του βιβλίου, ή τον αριθμό του.',
  'No other experiment of the laboratory belongs to this unit. Name one, or describe it and I will build it.':
    'Κανένα άλλο πείραμα του εργαστηρίου δεν ανήκει σε αυτή την ενότητα. Πείτε ποιο θέλετε, ή περιγράψτε το και θα το φτιάξω.',
  'When the unit is chosen I will suggest its experiment.':
    'Μόλις διαλέξετε ενότητα, θα σας προτείνω το πείραμά της.',
  'Which experiment? Name it, or open a unit of the book first.':
    'Ποιο πείραμα; Πείτε το όνομά του, ή ανοίξτε πρώτα μια ενότητα του βιβλίου.',
  'Which shape?': 'Ποιο σχήμα;',
  'What should the note say?': 'Τι να γράφει το αυτοκόλλητο;',
  'Which item should I copy?': 'Ποιο στοιχείο να αντιγράψω;',
  'What should I throw: dice, a coin, or a number?': 'Τι να ρίξω: ζάρια, νόμισμα ή έναν αριθμό;',
  'Which tool should I open?': 'Ποιο εργαλείο να ανοίξω;',
  'How should I line them up?': 'Πώς να τα στοιχίσω;',
  'What should I do with the lines?': 'Τι να κάνω με τις γραμμές;',
  'What should I do with the sticky notes?': 'Τι να κάνω με τα αυτοκόλλητα;',
  'Which instrument: ruler, protractor or compass?': 'Ποιο όργανο: χάρακας, μοιρογνωμόνιο ή διαβήτης;',
  'What should the poll ask?': 'Τι να ρωτά η ψηφοφορία;',
  'What should the students do?': 'Τι να κάνουν οι μαθητές;',
  'What should I do with the plan?': 'Τι να κάνω με το σχέδιο;',
  'I can’t do that from the board yet.': 'Αυτό δεν μπορώ να το κάνω ακόμη στον πίνακα.',
  'I need a bit more detail for that.': 'Χρειάζομαι λίγες ακόμη λεπτομέρειες.',
  'I didn’t catch a command.': 'Δεν κατάλαβα κάποια εντολή.',
  'Which row or column should I colour?': 'Ποια γραμμή ή στήλη να χρωματίσω;',
  'I couldn’t tell which table or chart to change.': 'Δεν κατάλαβα ποιον πίνακα ή ποιο γράφημα να αλλάξω.',
  'That left it as it was, so nothing was changed. Say it another way.': 'Έμεινε όπως ήταν, οπότε δεν άλλαξε τίποτα. Πείτε το αλλιώς.',
  'What should go in it?': 'Τι να γράψω μέσα;',
  'I couldn’t lay that out. A chart needs a number for every label.': 'Δεν μπόρεσα να το στήσω. Ένα γράφημα θέλει έναν αριθμό για κάθε όνομα.',
};

/** Messages with numbers or names in them: {x} matches any text and is carried over. */
const EL_TEMPLATES: Array<[string, string]> = [
  ['Spots on the board still unclear: {n}', 'Σημεία του πίνακα που μένουν ασαφή: {n}'],
  ['Students wrote: "{notes}".', 'Οι μαθητές έγραψαν: «{notes}».'],
  ['They were marked on "{slide}".', 'Σημειώθηκαν στη διαφάνεια «{slide}».'],
  ['Students who say they cannot keep up: {n}', 'Μαθητές που λένε ότι δεν προλαβαίνουν: {n}'],
  ['{names}: an example may help before the next slide.', '{names}: ίσως βοηθήσει ένα παράδειγμα πριν από την επόμενη διαφάνεια.'],
  ['Low score ({pct}%) on "{quiz}"', 'Χαμηλή επίδοση ({pct}%) στο «{quiz}»'],
  ['Average {n} out of {all}. Look at the explanations together.', 'Μέσος όρος {n} στα {all}. Δείτε μαζί τις εξηγήσεις.'],
  ['Spots on the board that were unclear: {n}', 'Σημεία του πίνακα που ήταν ασαφή: {n}'],
  ['5-min warm-up review on: "{q}" ({n}% of the class right).', 'Πέντε λεπτά επανάληψη στο: «{q}» (το βρήκε το {n}% της τάξης).'],
  ['Revisit "{slide}" (students who were lost there: {n}).', 'Ξαναδείτε τη διαφάνεια «{slide}» (μαθητές που χάθηκαν εκεί: {n}).'],
  ['Quick check on what you stressed for the exam: "{what}".', 'Γρήγορος έλεγχος σε αυτό που τονίσατε για τις εξετάσεις: «{what}».'],
  ['Open the next lesson with two quick questions on the basics of {subject}.', 'Αρχίστε το επόμενο μάθημα με δύο γρήγορες ερωτήσεις στα βασικά: {subject}.'],
  ['I did the first {n} steps. Say the rest again.', 'Έκανα τα πρώτα {n} βήματα. Πες ξανά τα υπόλοιπα.'],
  ['I couldn’t read the function “{f}”.', 'Δεν κατάλαβα τη συνάρτηση «{f}».'],
  ['I couldn’t read “{f}”.', 'Δεν κατάλαβα το «{f}».'],
  ['Failed to fetch URL (HTTP {n}).', 'Η σελίδα δεν άνοιξε (HTTP {n}).'],
  ['Could not resolve hostname "{host}".', 'Δεν υπάρχει ιστότοπος «{host}».'],
  ['Could not fetch the URL ({why}).', 'Η σελίδα δεν άνοιξε ({why}).'],
  ['Connected cleanly to {model}', 'Συνδέθηκε με το {model}'],
  ['Connected to {model}', 'Συνδέθηκε με το {model}'],
  ['No student called “{name}” is connected.', 'Δεν είναι συνδεδεμένος μαθητής με όνομα «{name}».'],
  ['Nobody called “{name}” is waiting to come in.', 'Δεν περιμένει κανείς με όνομα «{name}».'],
  ['Lesson room "{code}" not found.', 'Η τάξη «{code}» δεν βρέθηκε.'],
  ['Classroom "{code}" not found.', 'Η τάξη «{code}» δεν βρέθηκε.'],
  ['Keep it under {n} characters.', 'Κρατήστε το κάτω από {n} χαρακτήρες.'],
  ['API rate limit reached ({n} req/min). Please retry in {s}s.', 'Πάρα πολλά αιτήματα ({n} το λεπτό). Δοκιμάστε ξανά σε {s} δευτ.'],
  ['AI rate limit reached ({n} requests/min). Please wait {s}s.', 'Πάρα πολλά αιτήματα AI ({n} το λεπτό). Περιμένετε {s} δευτ.'],
  [
    'Daily server AI quota reached ({n}/day). Add your own API key in AI Settings to continue without limits.',
    'Εξαντλήθηκε το ημερήσιο όριο AI ({n}/ημέρα). Προσθέστε δικό σας κλειδί στις Ρυθμίσεις AI για να συνεχίσετε χωρίς όριο.',
  ],
  [
    "Lumina's AI isn't available right now, so it couldn't {feature}. Try again in a moment.",
    'Το AI της Lumina δεν είναι διαθέσιμο αυτή τη στιγμή. Δοκιμάστε ξανά σε λίγο.',
  ],
  [
    'Your account has used today’s AI allowance. It resets at midnight UTC. Board tools keep working; AI features return tomorrow.',
    'Ο λογαριασμός σας εξάντλησε το σημερινό όριο AI. Ανανεώνεται τα μεσάνυχτα (UTC). Τα εργαλεία του πίνακα συνεχίζουν να λειτουργούν· το AI επιστρέφει αύριο.',
  ],
  [
    'This classroom has used today’s AI allowance. It resets at midnight UTC. Board tools keep working; AI features return tomorrow.',
    'Η τάξη εξάντλησε το σημερινό όριο AI. Ανανεώνεται τα μεσάνυχτα (UTC). Τα εργαλεία του πίνακα συνεχίζουν να λειτουργούν· το AI επιστρέφει αύριο.',
  ],
  [
    '{school} has used today’s AI allowance. It resets at midnight UTC. Board tools keep working; AI features return tomorrow.',
    'Το {school} εξάντλησε το σημερινό όριο AI. Ανανεώνεται τα μεσάνυχτα (UTC). Τα εργαλεία του πίνακα συνεχίζουν να λειτουργούν· το AI επιστρέφει αύριο.',
  ],
  ['No triangle has sides {sides}: two sides together must be longer than the third.', 'Δεν υπάρχει τρίγωνο με πλευρές {sides}: δύο πλευρές μαζί πρέπει να ξεπερνούν την τρίτη.'],
  // Notes grouped without AI
  ['Biggest theme: {theme} ({a} of {b} notes).', 'Μεγαλύτερο θέμα: {theme} ({a} από τα {b} σημειώματα).'],
  ['Notes without a theme: {n}.', 'Σημειώματα χωρίς θέμα: {n}.'],
  ['Words in common: {words}.', 'Κοινές λέξεις: {words}.'],
  // Phase 15
  ['I don’t know the unit “{u}”.', 'Δεν γνωρίζω τη μονάδα «{u}».'],
  ['“{a}” and “{b}” measure different things.', 'Τα «{a}» και «{b}» μετρούν διαφορετικά μεγέθη.'],
];

interface CompiledTemplate {
  re: RegExp;
  names: string[];
  out: string;
}

function compile(templates: Array<[string, string]>): CompiledTemplate[] {
  return templates.map(([src, out]) => {
    const names: string[] = [];
    const pattern = src
      .split(/(\{\w+\})/)
      .map((part) => {
        const m = part.match(/^\{(\w+)\}$/);
        if (m) {
          names.push(m[1]);
          return '(.+?)';
        }
        return part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      })
      .join('');
    return { re: new RegExp(`^${pattern}$`), names, out };
  });
}

const EL_COMPILED = compile(EL_TEMPLATES);

/** A server message in the given language (English when there is no translation). */
export function translate(language: LessonLanguage | undefined, text: string): string {
  if (language !== 'el' || typeof text !== 'string' || !text) return text;
  const exact = EL_EXACT[text];
  if (exact) return exact;
  for (const tpl of EL_COMPILED) {
    const m = text.match(tpl.re);
    if (!m) continue;
    let out = tpl.out;
    tpl.names.forEach((name, i) => {
      out = out.split(`{${name}}`).join(m[i + 1]);
    });
    return out;
  }
  return text;
}

/** The language the app asked for on this request. */
export function requestLanguage(req: Request): LessonLanguage | undefined {
  return normalizeLessonLanguage(req.get('x-lumina-lang'));
}

const MESSAGE_FIELDS = ['error', 'note', 'message', 'reply', 'lastError'] as const;

/** Translates the reader-facing fields of a response or socket message, a level or two deep. */
export function translateFields<T>(language: LessonLanguage | undefined, value: T, depth = 0): T {
  if (language !== 'el' || !value || typeof value !== 'object' || depth > 2) return value;
  if (Array.isArray(value)) return value;
  const src = value as Record<string, unknown>;
  let out: Record<string, unknown> | null = null;
  for (const key of MESSAGE_FIELDS) {
    const v = src[key];
    if (typeof v === 'string') {
      const tr = translate(language, v);
      if (tr !== v) {
        out = out ?? { ...src };
        out[key] = tr;
      }
    }
  }
  for (const key of ['action', 'result', 'liveNotes', 'state'] as const) {
    const v = src[key];
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      const tr = translateFields(language, v, depth + 1);
      if (tr !== v) {
        out = out ?? { ...src };
        out[key] = tr;
      }
    }
  }
  return (out ?? value) as T;
}

/** Express middleware: translates error/note/message fields of JSON responses. */
export function translateResponses(req: Request, res: Response, next: NextFunction): void {
  const language = requestLanguage(req);
  if (language && language !== 'en') {
    const json = res.json.bind(res);
    res.json = ((body: unknown) => json(translateFields(language, body))) as Response['json'];
  }
  next();
}
