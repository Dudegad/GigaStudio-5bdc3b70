import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-[2px] border border-foreground/80 text-sm font-bold uppercase tracking-wide transition-[background-color,box-shadow,transform] duration-75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-60 disabled:shadow-none [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none",
  {
    variants: {
      variant: {
        default:
          "border-primary/80 bg-primary text-primary-foreground shadow-retro hover:bg-primary/90",
        destructive:
          "border-destructive/80 bg-destructive text-destructive-foreground shadow-retro hover:bg-destructive/90",
        outline:
          "border-foreground/60 bg-card text-foreground shadow-retro hover:bg-secondary hover:text-secondary-foreground",
        secondary:
          "border-foreground/50 bg-secondary text-secondary-foreground shadow-retro hover:bg-secondary/70",
        ghost:
          "border-transparent bg-transparent text-foreground shadow-none hover:bg-secondary hover:text-secondary-foreground",
        link: "border-transparent bg-transparent text-primary underline underline-offset-4 shadow-none hover:text-primary/80",
      },
      size: {
        default: "h-9 px-4 py-2",
        sm: "h-8 px-3 text-xs",
        lg: "h-11 px-8 text-base",
        icon: "h-9 w-9 p-0",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button"
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    )
  }
)
Button.displayName = "Button"

export { Button, buttonVariants }
