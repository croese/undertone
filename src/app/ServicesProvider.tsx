/** Provides the services to the component tree. See useServices.ts. */
import type { ReactNode } from 'react';
import { ServicesContext } from './useServices';
import type { Services } from './wiring';

export function ServicesProvider({
  services,
  children,
}: {
  services: Services;
  children: ReactNode;
}) {
  return <ServicesContext.Provider value={services}>{children}</ServicesContext.Provider>;
}
