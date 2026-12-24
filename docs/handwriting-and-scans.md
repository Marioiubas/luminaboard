# Handwriting and scans

Work on paper gets into the app by photograph. **The app copies what it sees; a person reads the copy against the photo, corrects it and decides.** It gives no marks from a photo.

## Where

| Who | What | What happens to the photo |
|---|---|---|
| A student in a class paper | photographs the page under each question answered on paper, while writing or up to 10 minutes after handing in | kept with the sheet for whoever marks, 90 days at most |
| Whoever marks | sees the pages beside the question, enlarges and turns them, can have one copied out | the copy is kept with the photo; the student is never shown it |
| A student on the practice page, or in homework | the page becomes text in the student's own answer, to correct before handing in | read once, not kept |
| A teacher, in «Τα αρχεία μου» | scanned PDF pages and photos of notes are read on request, a page at a time | read once, not kept; the original stays in the browser |

## Rules

- **The reader is told nothing about the question or its answer.** A reader who knows the answer sees it even where the student wrote something else.
- It copies mistakes as they are. Lines it is not sure about are named on the screen. It can also be wrong without saying so, so every screen asks for all lines to be compared.
- **A step check runs only on lines somebody selects**: one equation, inequality or simplification from its first line to its last. A whole page is never judged: «F = 10 N» under «F = m a» is right, and does not follow by algebra.
- A page of a scan that no teacher has checked is found in the teacher's own search, marked as unchecked. The students' tutor does not use it.
- Asking for a paper photo twice (the answer was lost on the way) stores it once.

## Privacy

- Students are asked to write the paper's number on the page, not their name.
- The page draws the photo again at 1600 pixels at most, and the server drops everything in the file that is not the picture: place, time, phone, comments (`server/jpeg.ts`).
- A photo has no public address. The student's own key, or the marker's link or sign-in, is asked for each time.
- Photos are in `lumina.photos` in the cloud database, written and read directly. They are not in the copy that a server reads whole at start (`server/photos.ts`). Without a cloud database they are in the local table `_photos`.
- They are deleted with the paper, the sheet, the classroom or the account, and after 90 days. If the photo store does not answer, nothing is deleted and the person is told, so that no photo is left without an owner.
- To be read, a photo goes to the AI provider. In class papers that happens only when the marker presses the button.
- All photos together may take `PHOTO_STORE_MB` (200 by default; the free database holds 500 in all). When it is full, students are told to hand in the paper itself.

## How well it reads

On four pages we made ourselves with a handwriting typeface (chemistry, history, maths, physics; 24 December 2026, the live server): 16 of 18 lines came out whole, and the reader itself marked the other two as unsure. In one of them it had corrected a spelling mistake. A page took 2 to 5 seconds. Such pages are much easier than a real one.

**Not known yet for real students' handwriting.** Measure it with pages people have allowed us to use:

`node e2e/measure-reading.cjs <folder> --site <address>`

The folder holds pairs: `a.jpg` and `a.txt` with what is really written, a line for each line. For each page it prints how many letters in a hundred are wrong, how many lines came out whole, and how many wrong lines the reader said nothing about. The last number matters most. Each page is one AI call.

## Tests

`tests/photos.test.ts`, `tests/library.test.ts`, `e2e/photos.cjs` (with a real Postgres and a server that restarts) and `e2e/library.cjs`. The AI in them is a stand-in: they show that the path works, not how well writing is read.
