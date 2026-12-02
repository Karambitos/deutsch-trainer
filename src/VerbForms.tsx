import { Fragment } from 'react';
import { Box } from '@mui/material';
import { formAnswers, perfectAnswers, type Entry } from './vocabulary';

export default function VerbForms({ entry }: { entry: Entry }) {
  const reflexive = entry.reflexive === 'required' ? ' sich' : '';
  const preterite = formAnswers(entry, 'praeteritum3sg').map(form => form + reflexive);
  const present = formAnswers(entry, 'praesens3sg').map(form => form + reflexive);
  const perfect = perfectAnswers(entry).map(pair => {
    const [auxiliary, ...participle] = pair.split(' ');
    return `${auxiliary === 'sein' ? 'ist' : 'hat'}${reflexive} ${participle.join(' ')}`;
  });
  const rows = [
    ['Infinitiv', [entry.de]],
    ['Präteritum', preterite],
    ['Perfekt', perfect],
    ['Präsens (er/sie/es)', present],
  ] as const;

  return (
    <Box component="dl" aria-label="Форми дієслова"
      sx={{ display: 'grid', gridTemplateColumns: 'max-content minmax(0, 1fr)', columnGap: 1.5, rowGap: 0.25, my: 1, '& dd': { m: 0, overflowWrap: 'anywhere' } }}>
      {rows.map(([label, forms]) => (
        <Fragment key={label}>
          <dt lang="de">{label}</dt>
          <dd lang="de">{forms.join(' / ') || '—'}</dd>
        </Fragment>
      ))}
    </Box>
  );
}
