import React from 'react';
import { PrimaryButton, type ButtonProps } from './PrimaryButton';
import { SecondaryButton } from './SecondaryButton';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

interface CompatButtonProps extends ButtonProps {
  variant?: ButtonVariant;
}

export function Button({ variant = 'primary', ...rest }: CompatButtonProps) {
  if (variant === 'primary') {
    return <PrimaryButton {...rest} />;
  }
  if (variant === 'danger') {
    return <SecondaryButton tone="danger" {...rest} />;
  }
  if (variant === 'ghost') {
    return <SecondaryButton tone="neutral" {...rest} />;
  }
  return <SecondaryButton tone="wine" {...rest} />;
}
