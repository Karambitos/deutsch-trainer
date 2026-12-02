import { describe, expect, it } from 'vitest';
import { createSession } from '../src/quiz';
import { schedule } from '../src/review';
import { vocabulary, type Entry, type Example } from '../src/vocabulary';

const authoredFiles = import.meta.glob<Record<string, Example[]>>('../vocabulary/examples/*.json', { eager: true, import: 'default' });
const baseFiles = import.meta.glob<{ entries: Entry[] }>('../vocabulary/{A1,A2,B1,B2,C1,C2,unclassified}.json', { eager: true, import: 'default' });
const byId = new Map(vocabulary.map(entry => [entry.id, entry]));

describe('authored vocabulary examples', () => {
  it('covers every entry in its original level and validates all 567 unique IDs and fields', () => {
    const ids = new Set<string>();
    for (const [file, groups] of Object.entries(authoredFiles)) {
      const base = baseFiles[file.replace('/examples/', '/')].entries;
      expect(Object.keys(groups).sort()).toEqual(base.map(entry => entry.id).sort());
      for (const [entryId, examples] of Object.entries(groups)) {
        expect(examples.map(example => example.tense).sort()).toEqual(['perfekt', 'praesens', 'praeteritum']);
        for (const example of examples) {
          expect(example.id).toBe(`${entryId}-authored-${example.tense}`);
          expect(ids.has(example.id)).toBe(false);
          ids.add(example.id);
          expect(example).toMatchObject({ origin: 'generated', senseId: null });
          expect(example.de.trim()).not.toBe('');
          expect(example.uk.trim()).not.toBe('');
          expect(example.category.trim()).not.toBe('');
        }
      }
    }
    expect(Object.keys(authoredFiles)).toHaveLength(7);
    expect(ids.size).toBe(567);
  });

  it('keeps the original source metadata and prefers it when an authored sentence duplicates it', () => {
    const allExamples = vocabulary.flatMap(entry => entry.examples);
    for (const { entries } of Object.values(baseFiles)) {
      for (const entry of entries) expect(byId.get(entry.id)?.examples.slice(0, entry.examples.length)).toEqual(entry.examples);
    }
    expect(allExamples).toHaveLength(589);
    expect(new Set(allExamples.map(example => example.id)).size).toBe(589);
    const surfen = byId.get('verb-surfen')!;
    expect(surfen.examples.filter(example => example.de === 'Ich habe im Internet gesurft.')).toEqual([
      expect.objectContaining({ origin: 'source' }),
    ]);
    expect(allExamples.some(example => example.id === 'verb-surfen-authored-perfekt')).toBe(false);
  });

  it('keeps 3rd-person separable forms and source usage examples independent', () => {
    for (const entry of vocabulary.filter(item => item.separablePrefix)) {
      const authored = entry.examples.filter(example => example.origin === 'generated');
      for (const example of authored) {
        const text = example.de.toLocaleLowerCase('de').replace(/[.!?]+$/, '');
        if (example.tense === 'perfekt') {
          expect(entry.forms.partizipII.some(form => text.endsWith(' ' + form))).toBe(true);
        } else {
          expect(text.endsWith(' ' + entry.separablePrefix)).toBe(true);
        }
      }
    }
  });

  it('rotates quiz feedback through merged examples based on attempts per exercise', () => {
    const entry = byId.get('verb-spielen')!;
    let progress;
    for (const example of entry.examples) {
      const [question] = createSession([entry], 1, 'de-uk', 'all', progress ? [progress] : []);
      expect(question.example).toEqual(example);
      progress = schedule(entry.id, 'de-uk', false, 0, progress);
    }
    expect(createSession([entry], 1, 'de-uk', 'all', [progress!])[0].example).toEqual(entry.examples[0]);
    expect(createSession([entry], 4, 'mixed', 'all', [progress!])[0].example).toEqual(entry.examples[0]);
  });
});
