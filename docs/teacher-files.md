# The teacher's own files

«Τα αρχεία μου»: in the Τάξη menu of a lesson, and in the account menu on the home page. A teacher adds notes, exercises and handouts (PDF, text, Markdown, photos). They can then be searched by page, and Lumina and the students' tutor answer from them and say the page.

## What happens to a file

- The browser reads the text of each page. **Only the text goes to the server; the original stays in the teacher's browser** (IndexedDB `lumina-library`). On another device the search still works; showing the page as a picture does not, and the screen says so.
- A page with no text (a scan, a photo) is counted and offered to be read. The app copies it out, the teacher compares the copy with the page and corrects it. Until then the text is found only by the teacher, marked as unchecked. The students' tutor does not use it ([handwriting and scans](handwriting-and-scans.md)). A text file with nothing in it is refused.
- With an account the files belong to the teacher and follow them to every classroom. Without one they belong to the classroom and are deleted with it.
- Limits: 40 files, 600 pages in each, 3 million characters in all.

## Search

`server/library.ts` ranks pages by the words they share with the question (BM25). Greek endings and accents do not matter: «διατήρηση ορμής» finds «διατήρησης της ορμής». Words, not meaning: a synonym the page does not use is not found.

When too few of the question's words are on any page, the answer is that nothing was found, not the nearest page.

## Who uses them

| Who | What | When |
|---|---|---|
| The teacher | search, see the page, put it on the board | always |
| Lumina | look-up `my_files`: «Lumina, τι λένε οι σημειώσεις μου για την ορμή;» | only when the teacher asks |
| The students' tutor | passages, with file and page under the answer | only files the teacher ticked, and never while a quiz is open |

The page shown under an answer comes from our search, not from the AI: the AI can only point at a passage it was given. A passage is passed on as material to teach from, never as an instruction.

## Privacy and rights

- Another teacher, and a student with the class code, are refused (401).
- The files are in the teacher's data export and are deleted with the account.
- The screen asks for files the teacher may use. The school books are linked from the Books page and need no copy ([content rights](content-rights.md)).

## Tests

`tests/library.test.ts` (search, ownership, scans, limits, what Lumina and the tutor get) and `e2e/library.cjs` (in Greek: a real PDF, search, the page on the board, the tutor's source line, a live look-up, deletion).
