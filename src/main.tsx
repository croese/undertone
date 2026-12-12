/** Entry point: create services, wire them to the stores, render the app. */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router/dom';
import { ServicesProvider } from './app/ServicesProvider';
import { createRouter } from './app/router';
import { connectServices, createServices } from './app/wiring';
import './ui/styles/global.css';

const services = createServices();
const disconnect = connectServices(services);
const router = createRouter();

const root = document.getElementById('root');
if (!root) throw new Error('#root element missing from index.html');

createRoot(root).render(
  <StrictMode>
    <ServicesProvider services={services}>
      <RouterProvider router={router} />
    </ServicesProvider>
  </StrictMode>,
);

// On hot reload of this module, tear down listeners so they don't stack up.
import.meta.hot?.dispose(disconnect);
