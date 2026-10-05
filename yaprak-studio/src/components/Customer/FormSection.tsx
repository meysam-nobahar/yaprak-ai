import type { ReactNode } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

interface FormSectionProps {
  title: string
  description?: string
  children: ReactNode
  anim?: boolean
}

/** One card per topic; fields inside stack with a steady 24px rhythm. */
export function FormSection({ title, description, children, anim = true }: FormSectionProps) {
  return (
    <Card data-anim={anim ? 'block' : undefined} className="gap-5 py-5 sm:py-6">
      <CardHeader className="px-5 sm:px-6">
        <CardTitle className="text-h3">{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent className="flex flex-col gap-6 px-5 sm:px-6">{children}</CardContent>
    </Card>
  )
}
