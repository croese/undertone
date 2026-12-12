/**
 * Gives components access to the service singletons (MidiService, AudioService) for *actions*:
 * pressing on-screen keys, retrying MIDI access, playing a test sound. Reading live state goes
 * through the Zustand stores instead, so components re-render only on the slices they select.
 */
import { createContext, useContext } from 'react';
import type { Services } from './wiring';

export const ServicesContext = createContext<Services | null>(null);

export function useServices(): Services {
  const services = useContext(ServicesContext);
  if (!services) throw new Error('useServices() must be used inside <ServicesProvider>');
  return services;
}
