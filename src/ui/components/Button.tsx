/** Shared button. `pressed` makes it a toggle button (aria-pressed). */
import type { ButtonHTMLAttributes } from 'react';
import styles from './Button.module.css';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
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
