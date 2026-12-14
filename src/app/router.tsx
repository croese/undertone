/** Routes (React Router, data mode: a plain SPA router, no framework plugin). */
import { createBrowserRouter, type RouteObject } from 'react-router';
import { AppShell } from '../ui/components/AppShell/AppShell';
import { CoursePage } from '../pages/CoursePage';
import { DrillPage } from '../pages/DrillPage';
import { DrillsPage } from '../pages/DrillsPage';
import { HomePage } from '../pages/HomePage';
import { LessonPage } from '../pages/LessonPage';
import { NotFoundPage } from '../pages/NotFoundPage';
import { PracticePage } from '../pages/PracticePage';
import { CustomSetEditPage } from '../pages/CustomSetEditPage';
import { CustomSetRunPage } from '../pages/CustomSetRunPage';
import { CustomSetsPage } from '../pages/CustomSetsPage';
import { PlacementPage } from '../pages/PlacementPage';
import { SandboxPage } from '../pages/SandboxPage';
import { SettingsPage } from '../pages/SettingsPage';
import { WeakSpotsPage } from '../pages/WeakSpotsPage';

export const routes: RouteObject[] = [
  {
    path: '/',
    element: <AppShell />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'practice', element: <PracticePage /> },
      { path: 'placement', element: <PlacementPage /> },
      { path: 'drills', element: <DrillsPage /> },
      { path: 'drills/:id', element: <DrillPage /> },
      { path: 'sets', element: <CustomSetsPage /> },
      { path: 'sets/new', element: <CustomSetEditPage /> },
      { path: 'sets/:id', element: <CustomSetRunPage /> },
      { path: 'sets/:id/edit', element: <CustomSetEditPage /> },
      { path: 'weak-spots', element: <WeakSpotsPage /> },
      { path: 'course', element: <CoursePage /> },
      { path: 'course/:id', element: <LessonPage /> },
      { path: 'sandbox', element: <SandboxPage /> },
      { path: 'settings', element: <SettingsPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];

export function createRouter() {
  return createBrowserRouter(routes);
}
