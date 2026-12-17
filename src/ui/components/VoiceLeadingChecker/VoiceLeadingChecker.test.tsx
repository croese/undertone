import { act, render, screen } from '@testing-library/react';
import { ServicesProvider } from '../../../app/ServicesProvider';
import { key } from '../../../engine/key';
import { parsePitch } from '../../../engine/pitch';
import { testServices } from '../../../test/renderApp';
import type { Slots } from '../SatbEntry/satbModel';
import { VoiceLeadingChecker } from './VoiceLeadingChecker';

const col = (text: string) => text.split(' ').map(parsePitch) as unknown as Slots;

describe('VoiceLeadingChecker', () => {
  it('lists the errors in what is written, in words', () => {
    render(
      <ServicesProvider services={testServices('none')}>
        <VoiceLeadingChecker
          keyContext={key('C', 'major')}
          initial={[col('C3 G3 E4 C5'), col('D3 A3 F4 D5')]}
        />
      </ServicesProvider>,
    );
    expect(screen.getByText(/2 errors/)).toBeInTheDocument();
    expect(screen.getByText(/Parallel 5ths between the bass and tenor/)).toBeInTheDocument();
    expect(screen.getByText(/Parallel octaves between the bass and soprano/)).toBeInTheDocument();
  });

  it('reports a clean progression, and checks as notes are played in', () => {
    const services = testServices('none');
    render(
      <ServicesProvider services={services}>
        <VoiceLeadingChecker keyContext={key('C', 'major')} onKeyChange={() => undefined} />
      </ServicesProvider>,
    );
    expect(screen.getByText('Write a chord in all four voices to check it.')).toBeInTheDocument();
    act(() => {
      screen.getByRole('group', { name: 'Four-part writing' }).focus();
      for (const m of [48, 55, 64, 72]) services.midi.press(m, 'onscreen');
      for (const m of [48, 55, 64, 72]) services.midi.release(m, 'onscreen');
    });
    expect(screen.getByText('No errors or warnings in 1 chord.')).toBeInTheDocument();
    expect(screen.getByLabelText('Key')).toBeInTheDocument();
  });
});
