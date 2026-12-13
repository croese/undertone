/** Shared button. `pressed` makes it a toggle button (aria-pressed). */
import type { ComponentProps } from 'react';
import styles from './Button.module.css';

/** React 19: `ref` is an ordinary prop, so it passes through `rest` to the <button>. */
interface ButtonProps extends ComponentProps<'button'> {
  variant?: 'default' | 'primary';
  pressed?: boolean;
}

export function Button({ variant = 'default', pressed, className, ...rest }: ButtonProps) {
  const classes = [
    styles.button,
    variant === 'primary' ? styles.primary : '',
    pressed ? styles.pressed : '',
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ');
  return <button type="button" className={classes} aria-pressed={pressed} {...rest} />;
}
