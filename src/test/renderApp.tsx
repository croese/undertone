/** Render the app (or one route) with fake services, a memory router and real stores. */
import { render } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { routes } from '../app/router';
import { ServicesProvider } from '../app/ServicesProvider';
import type { Services } from '../app/wiring';
import { AudioService } from '../io/audio/AudioService';
import { MidiService } from '../io/midi/MidiService';
import { FakeMidiAccess, fakeNavigator } from './fakeMidi';
import { manualTimers } from './manualTimers';

export function testServices(access: FakeMidiAccess | 'deny' | 'none' = new FakeMidiAccess()) {
  const timers = manualTimers();
  const midi = new MidiService(timers, access === 'none' ? undefined : fakeNavigator(access));
  const audio = new AudioService(() => Promise.reject(new Error('no audio in tests')), '/');
  return { midi, audio, timers };
}

export function renderApp(path = '/', services: Services = testServices()) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const utils = render(
    <ServicesProvider services={services}>
      <RouterProvider router={router} />
    </ServicesProvider>,
  );
  return { ...utils, router, services };
}
