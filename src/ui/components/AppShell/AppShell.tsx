/** Page frame: header (logo + nav), MIDI banner, page content, and the piano dock. */
import { NavLink, Outlet } from 'react-router';
import logoLight from '../../../../docs/assets/logo-light.svg';
import logoDark from '../../../../docs/assets/logo-dark.svg';
import { useInputStore } from '../../../state/inputStore';
import { useTheme } from '../../useTheme';
import { KeyboardDock } from '../KeyboardDock/KeyboardDock';
import { MidiBanner } from '../MidiBanner/MidiBanner';
import styles from './AppShell.module.css';

const NAV = [
  { to: '/', label: 'Home', end: true },
  { to: '/practice', label: 'Practice', end: false },
  { to: '/drills', label: 'Drills', end: false },
  { to: '/weak-spots', label: 'Weak spots', end: false },
  { to: '/course', label: 'Course', end: false },
  { to: '/sandbox', label: 'Sandbox', end: false },
  { to: '/settings', label: 'Settings', end: false },
];

export function AppShell() {
  const theme = useTheme();
  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <NavLink to="/" className={styles.brand} aria-label="Undertone home">
          <img src={theme === 'dark' ? logoDark : logoLight} alt="Undertone" height={40} />
        </NavLink>
        <nav aria-label="Main">
          <ul className={styles.nav}>
            {NAV.map(({ to, label, end }) => (
              <li key={to}>
                <NavLink
                  to={to}
                  end={end}
                  className={({ isActive }) => (isActive ? styles.active : styles.link)}
                >
                  {label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <MidiIndicator />
      </header>
      <MidiBanner />
      <main className={styles.main} id="main">
        <Outlet />
      </main>
      <KeyboardDock />
    </div>
  );
}

function MidiIndicator() {
  const status = useInputStore((s) => s.midiStatus);
  const count = useInputStore((s) => s.devices.filter((d) => d.state === 'connected').length);
  const text =
    status === 'ready'
      ? count > 0
        ? `● MIDI: ${count} device${count === 1 ? '' : 's'}`
        : '○ MIDI: no devices'
      : status === 'pending'
        ? '… MIDI'
        : '✕ No MIDI';
  return (
    <NavLink to="/settings" className={styles.indicator} title="MIDI settings">
      {text}
    </NavLink>
  );
}
