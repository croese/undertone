/** Routes (React Router, data mode: a plain SPA router, no framework plugin). */
import { createBrowserRouter, type RouteObject } from 'react-router';
import { AppShell } from '../ui/components/AppShell/AppShell';
import { CoursePage } from '../pages/CoursePage';
import { HomePage } from '../pages/HomePage';
import { NotFoundPage } from '../pages/NotFoundPage';
import { SandboxPage } from '../pages/SandboxPage';
import { SettingsPage } from '../pages/SettingsPage';

export const routes: RouteObject[] = [
  {
    path: '/',
    element: <AppShell />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'course', element: <CoursePage /> },
      { path: 'sandbox', element: <SandboxPage /> },
      { path: 'settings', element: <SettingsPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];

export function createRouter() {
  return createBrowserRouter(routes);
}
