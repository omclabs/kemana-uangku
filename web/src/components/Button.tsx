import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Link, type LinkProps } from 'react-router-dom';
import { buttonClass, type ButtonVariant } from './buttonClass';

/**
 * The one call-to-action button. Always a text label (Simpan, Tambah, Ubah, Hapus, Batal),
 * never an icon alone. Icon-only buttons are for utilities only: back, close, theme,
 * hide amounts, month steppers.
 */
type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  block?: boolean;
  children: ReactNode;
};

export default function Button({ variant = 'primary', block = false, className = '', type = 'button', children, ...rest }: ButtonProps) {
  return (
    <button type={type} className={buttonClass(variant, block, className)} {...rest}>
      {children}
    </button>
  );
}

type LinkButtonProps = LinkProps & { variant?: ButtonVariant; block?: boolean; children: ReactNode };

export function LinkButton({ variant = 'primary', block = false, className = '', children, ...rest }: LinkButtonProps) {
  return (
    <Link className={buttonClass(variant, block, className)} {...rest}>
      {children}
    </Link>
  );
}
