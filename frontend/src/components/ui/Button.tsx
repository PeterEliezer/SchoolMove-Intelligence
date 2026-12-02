import type { ButtonHTMLAttributes } from 'react'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'
type Size = 'sm' | 'md'

export function buttonClasses(variant: Variant = 'primary', size: Size = 'md'): string {
  const base =
    'inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition-[background-color,border-color,color,box-shadow,transform] duration-200 ease-out active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-teal/50 disabled:cursor-not-allowed disabled:opacity-60 disabled:active:scale-100'
  const variants: Record<Variant, string> = {
    primary: 'bg-navy text-white hover:bg-navy/90',
    secondary: 'border border-slate-300 bg-white text-navy hover:bg-slate-50',
    ghost: 'text-slate-600 hover:bg-slate-100 hover:text-navy',
    danger: 'bg-brand-red text-white hover:bg-brand-red/90',
  }
  const sizes: Record<Size, string> = {
    sm: 'px-3 py-1.5 text-xs',
    md: 'px-4 py-2.5 text-sm',
  }
  return `${base} ${variants[variant]} ${sizes[size]}`
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: Size
}

export function Button({ variant = 'primary', size = 'md', className = '', ...props }: ButtonProps) {
  return <button className={`${buttonClasses(variant, size)} ${className}`} {...props} />
}
