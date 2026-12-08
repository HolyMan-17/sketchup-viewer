import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { Link, type LinkProps } from 'react-router-dom';
import { buttonClassName, type ButtonStyleOptions } from './buttonStyles';

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>,
    ButtonStyleOptions {}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant, size, tone, className, type = 'button', ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      className={buttonClassName({ variant, size, tone, className })}
      {...props}
    />
  ),
);
Button.displayName = 'Button';

export interface ButtonLinkProps extends LinkProps, ButtonStyleOptions {}

export const ButtonLink = forwardRef<HTMLAnchorElement, ButtonLinkProps>(
  ({ variant, size, tone, className, ...props }, ref) => (
    <Link
      ref={ref}
      className={buttonClassName({ variant, size, tone, className })}
      {...props}
    />
  ),
);
ButtonLink.displayName = 'ButtonLink';
