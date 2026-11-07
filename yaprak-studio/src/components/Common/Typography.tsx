import type { ReactNode } from 'react';
import { cn } from '../../utils/cn';

/**
 * YAPRAK Typography Components
 * Based on MASTER DESIGN SYSTEM
 * All use the Yekan Bakh font (the `font-sans` token in src/index.css)
 */

interface TypographyProps {
  children: ReactNode;
  className?: string;
  as?: React.ElementType;
}

export function H1({ children, className, as: Component = 'h1' }: TypographyProps) {
  return (
    <Component className={cn('text-h1 font-bold text-text-primary', className)}>
      {children}
    </Component>
  );
}

export function H2({ children, className, as: Component = 'h2' }: TypographyProps) {
  return (
    <Component className={cn('text-h2 font-bold text-text-primary', className)}>
      {children}
    </Component>
  );
}

export function H3({ children, className, as: Component = 'h3' }: TypographyProps) {
  return (
    <Component className={cn('text-h3 font-bold text-text-primary', className)}>
      {children}
    </Component>
  );
}

export function BodyLg({ children, className, as: Component = 'p' }: TypographyProps) {
  return (
    <Component className={cn('text-body-lg font-normal text-text-primary', className)}>
      {children}
    </Component>
  );
}

export function Body({ children, className, as: Component = 'p' }: TypographyProps) {
  return (
    <Component className={cn('text-body font-normal text-text-primary', className)}>
      {children}
    </Component>
  );
}

export function Label({ children, className, as: Component = 'label' }: TypographyProps) {
  return (
    <Component className={cn('text-label font-semibold text-text-primary', className)}>
      {children}
    </Component>
  );
}

export function Caption({ children, className, as: Component = 'span' }: TypographyProps) {
  return (
    <Component className={cn('text-caption font-normal text-text-muted', className)}>
      {children}
    </Component>
  );
}

export function Muted({ children, className, as: Component = 'span' }: TypographyProps) {
  return (
    <Component className={cn('text-body font-normal text-text-muted', className)}>
      {children}
    </Component>
  );
}
