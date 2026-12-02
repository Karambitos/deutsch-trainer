# Deutsch Trainer

Deutsch Trainer is a Ukrainian-language learning app for German verbs, vocabulary cards, and verb–preposition constructions. Both trainers offer six activities without unlock requirements. The vocabulary, exercises, and statistics work locally once the application has been cached.

[Vocabulary index](vocabulary/index.json) and [audit](vocabulary/vocabulary-audit.md) document the seven source sets and 23 original source examples. The seven authored files provide 567 bilingual examples across all 189 entries. The app preserves the source version of the single duplicate for `surfen`, leaving 589 distinct examples available offline. The app preserves dataset IDs. It uses corrected translations and variant forms, while the dictionary exposes source translations and page references. The raw transcription and audit stay out of the application bundle.

## Local Development

Node.js 24 and npm are required.

```sh
npm ci
npm run dev
npm run typecheck
npm test
npm run build
npm run preview
```

Open `/deutsch-trainer/` on the local Vite address. To test the service worker, use the production build via `npm run preview`. The `npm run build` command also checks the manifest, base path, and contents of the Workbox precache.

## Modules

- **Vocabulary flashcards** supports German to Ukrainian, Ukrainian to German, and mixed practice. Choose a CEFR level, personal words, or all words and set a session length of 5, 10, 20, or all. Filter by due or difficult cards. “I don’t know” schedules the card in 10 minutes and adds at most one retry to the current session. “Hard” schedules it in one day and preserves the streak. “I don’t know” resets the streak. “I know” schedules the card in 1, 2, 4, 8, 16, 32, or 60 days according to the streak. Due and difficult cards take precedence over new cards. Quiz feedback and revealed cards show an example and its Ukrainian translation, while the dictionary and mistake review list every example for the word. In each direction, completed presentations advance through the existing translations and examples. An in-session retry keeps the original prompt and example.
- **Irregular verbs** uses the CEFR dataset and its conjugation fields.
- **Verbs with prepositions** uses the original 114 constructions, including 31 priority items, with the original six activities, dictionary, and mistake review.

The dashboard links to dictionary, progress, and settings. Add, edit, or delete local words in the personal dictionary. Personal words appear in the All and Personal flashcard sets. A personal word can include a German example and an optional Ukrainian translation, both included in backups.

## Exercises

The irregular verb filter selects all entries, a CEFR level (A1–C2), or unclassified entries. It applies to the dictionary, practice, and mistake review.

1. **Meaning** supports German to Ukrainian, Ukrainian to German, and mixed practice. A complete session asks one question per selected word, or two with both directions. Each attempt advances the translation for that direction when alternatives exist. Reverse questions accept all matching options recorded in the dataset, including known equivalents from a different CEFR level.
2. **Präsens** and 3. **Präteritum** ask for the third-person singular form.
4. **Perfekt** asks for the auxiliary infinitive plus Partizip II. Accepted pairs keep the auxiliary and participle from the same recorded variant.
5. **Sentences** uses the merged examples and gives learners a reference and self-assessment. This activity is unavailable for scopes with no examples.
6. **Automatic practice** mixes applicable translation, verb-form, reflexive, completion, and sentence exercises.

The separate verb–preposition module provides preposition and case exercises.

## Progress and Review

Each IndexedDB record is identified by a pair: **vocabulary ID + exercise type**. Dexie updates the counters, current streak of correct answers, last attempt, next review date, and priority in a single transaction.

- An incorrect answer resets the streak, adds 2 to the priority, and schedules a review in 10 minutes.
- A correct answer increases the streak by 1 and decreases the priority by 1, to a minimum of 0. Review intervals are 1, 2, 4, 8, 16, and 32 days, followed by 60 days.
- For short sessions and Level 6, an entry's weight is 1 plus three times its total priority, plus 1 for each record whose review is due. Selection is weighted without replacement. Given a fixed time and random number generator, the result is reproducible.
- **My Mistakes** displays entries that have a record with at least one incorrect answer and a nonzero priority. Review sessions favor the corresponding exercise type.

In Settings, **Export Progress** downloads a JSON file containing results and the vocabulary selection. Import validates the version, records, and IDs, then merges records in one transaction after confirmation. Incoming records replace matching keys. Reset deletes exercise or card progress for the selected module after confirmation. Exporting is useful for transferring data to another device or between application URLs.

IndexedDB schema v6 stores flashcard progress separately for each vocabulary ID and direction. Migration copies every directionless flashcard record into both directions as an initial baseline, preserving its due date, streak, and last rating. The two directions evolve independently thereafter. Version 4 exports retain both directions and the presentation counters. Version 1–3 backups remain importable. Imports of directionless version 3 flashcard records fill missing directions without overwriting existing directional progress. Importing a version 1 backup restores the original module’s priority selection and leaves the CEFR and card progress in place. The standalone HTML keeps its results in its own local storage.

## GitHub Pages

1. In the repository, open `Settings → Pages` and select `GitHub Actions` as the source.
2. After a push to `main`, the workflow builds the PWA, runs tests, and publishes `dist`. You can also start the workflow manually from the Actions tab.
3. After deployment, the URL should look like `https://<username>.github.io/deutsch-trainer/`.

Vite uses `/deutsch-trainer/`, and the manifest and service worker are scoped to the application's path.

## iPhone and Offline Testing

1. Open the published site in Safari while connected to the internet.
2. Open the trainer's Settings and wait for the **Ready for Offline Use** status.
3. In Safari, select **Share → Add to Home Screen**. Open the installed app and check the status again.
4. Enable Airplane Mode and turn off Wi-Fi if it remains enabled. Close and reopen the app. Open the dictionary, complete an exercise, restart the app, and verify the counters.
5. When Settings indicates that a new version is available, finish your current session and tap **Update**.
