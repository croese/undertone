// The M6b lesson widgets: the borrow palette, the Neapolitan in a cadence, the augmented-sixth builder.
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { ServicesProvider } from '../../../app/ServicesProvider';
import { testServices } from '../../../test/renderApp';
import { AugmentedSixthBuilder } from './AugmentedSixthBuilder';
import { MixturePalette } from './MixturePalette';
import { NeapolitanExplorer } from './NeapolitanExplorer';
import { voicedProgression } from './voicedProgression';
import { key } from '../../../engine/key';

const withServices = (ui: ReactNode) => {
  const services = testServices('none');
  render(<ServicesProvider services={services}>{ui}</ServicesProvider>);
  return services;
};

describe('voicedProgression', () => {
  it('voices chromatic chords with their tendencies and labels them', () => {
    const p = voicedProgression(['i', 'N6', 'V', 'i'], key('A', 'minor'));
    expect(p?.labels).toEqual(['i', 'N⁶', 'V', 'i']);
    expect(p?.voiced).toHaveLength(4);
    expect(voicedProgression(['I', 'nonsense'], key('C', 'major'))).toBeNull();
  });
});

describe('MixturePalette', () => {
  it('sets each borrowed chord beside the key’s own and names the notes from the minor', async () => {
    const user = userEvent.setup();
    const services = withServices(<MixturePalette keySig="C-major" />);
    const play = vi.spyOn(services.audio, 'playSteps');
    const borrowed = within(screen.getByRole('group', { name: 'Borrowed from c minor' }));
    await user.click(borrowed.getByRole('button', { name: '♭VI (A♭)' }));
    expect(play).toHaveBeenCalled();
    const facts = screen.getByRole('list', { name: 'Where it comes from' });
    expect(facts).toHaveTextContent('A♭ is ♭VI in C major.');
    expect(facts).toHaveTextContent("in c minor it's VI");
    expect(facts).toHaveTextContent('From c minor: A♭ (♭6̂), E♭ (♭3̂).');
    const own = within(screen.getByRole('group', { name: 'Chords of C major' }));
    await user.click(own.getByRole('button', { name: 'IV (F)' }));
    expect(facts).toHaveTextContent("it's the key's own chord");
  });
});

describe('NeapolitanExplorer', () => {
  it('builds N6 on ♭2̂ with 4̂ in the bass, and compares it with the diatonic pre-dominant', async () => {
    const user = userEvent.setup();
    withServices(<NeapolitanExplorer keySig="A-minor" />);
    const facts = screen.getByRole('list', { name: "How it's built" });
    expect(facts).toHaveTextContent('N⁶ is a major triad on B♭ (♭2̂): B♭ D F');
    expect(facts).toHaveTextContent('with D (4̂) in the bass');
    expect(facts).toHaveTextContent('B♭ falls to the leading tone, G♯');
    await user.click(screen.getByRole('button', { name: 'Through the cadential ⁶₄' }));
    expect(
      screen.getByRole('img', { name: /i – N6 – i6\/4 – V – i in a minor/ }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'ii°6 (B°/D)' }));
    expect(facts).toHaveTextContent('N⁶ keeps its bass, D, and brings in B♭ (♭2̂).');
  });
});

describe('AugmentedSixthBuilder', () => {
  it('adds the note that makes each kind, and hears the German sixth as V7 of ♭II', async () => {
    const user = userEvent.setup();
    withServices(<AugmentedSixthBuilder keySig="C-major" />);
    const facts = screen.getByRole('list', { name: "How it's built" });
    expect(facts).toHaveTextContent('A♭ (♭6̂) in the bass and F♯ (♯4̂) above it');
    expect(facts).toHaveTextContent('Add C (1̂): the Italian sixth');
    await user.click(screen.getByRole('button', { name: 'French (Fr+6)' }));
    expect(facts).toHaveTextContent('Add C (1̂) and D (2̂)');
    await user.click(screen.getByRole('button', { name: 'German (Ger+6)' }));
    expect(facts).toHaveTextContent('Add C (1̂) and E♭ (♭3̂)');
    expect(facts).toHaveTextContent('It sounds just like A♭7');
    expect(facts).toHaveTextContent("that's V⁷ of D♭");
    expect(screen.getByRole('img', { name: /Ger\+6 in C major/ })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Hear it as V⁷ of ♭II' }));
    expect(
      screen.getByRole('img', { name: /A♭7 as V7 of ♭II \(D♭\) in C major/ }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Enharmonic German (EnGer+6)' }));
    expect(facts).toHaveTextContent('Add C (1̂) and D♯ (♯2̂)');
  });

  it('leaves out the enharmonic German in minor and counts degrees from the parallel major', () => {
    withServices(<AugmentedSixthBuilder keySig="A-minor" />);
    expect(screen.queryByRole('button', { name: /Enharmonic/ })).toBeNull();
    expect(screen.getByRole('list', { name: "How it's built" })).toHaveTextContent(
      'F (♭6̂) in the bass and D♯ (♯4̂) above it',
    );
  });
});
