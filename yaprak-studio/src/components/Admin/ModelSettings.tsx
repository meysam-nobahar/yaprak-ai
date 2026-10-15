import { useCallback, useEffect, useRef, useState } from 'react'
import { Eye, RotateCcw, Save, ScrollText } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldLabel } from '@/components/ui/field'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Spinner } from '@/components/ui/spinner'
import { Textarea } from '@/components/ui/textarea'
import { OpenRouterSettings } from '@/components/Admin/OpenRouterSettings'
import { PromptHistory } from '@/components/Admin/PromptHistory'
import { adminSettingsService } from '@/services/adminSettings.service'
import type { AdminSettings, SettingsPatch } from '@/services/adminSettings.service'
import { toFa } from '@/utils/format'

const errorText = (e: unknown) => (e instanceof Error ? e.message : 'انجام نشد.')

/** Admin: the OpenRouter connection and models, and the editable image prompt. */
export function ModelSettings() {
  const [settings, setSettings] = useState<AdminSettings | null | undefined>(undefined)
  const [error, setError] = useState<string | null>(null)

  // editable copies
  const [template, setTemplate] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [preview, setPreview] = useState<{ text: string; version: string; characters: number } | null>(null)
  const [pv, setPv] = useState({ productId: '', fabricId: '' })
  const area = useRef<HTMLTextAreaElement>(null)

  const hydrate = useCallback((s: AdminSettings) => {
    setSettings(s)
    setTemplate(s.prompt.template)
    setPv((p) => ({ productId: p.productId || s.products[0]?.id || '', fabricId: p.fabricId || s.fabrics[0]?.id || '' }))
  }, [])

  useEffect(() => {
    adminSettingsService.load().then((s) => (s ? hydrate(s) : setSettings(null))).catch((e) => setError(errorText(e)))
  }, [hydrate])

  if (error) return <Card><CardContent className="px-6 text-error">{error}</CardContent></Card>
  if (settings === undefined) return <div className="grid gap-4"><Skeleton className="h-64" /><Skeleton className="h-64" /></div>
  if (settings === null) return <Card><CardContent className="px-6 text-text-muted">برای تنظیم مدل‌ها و پرامپت، برنامه باید به سرور وصل باشد.</CardContent></Card>

  const save = async (name: string, patch: SettingsPatch, done: string) => {
    setBusy(name)
    try {
      hydrate(await adminSettingsService.save(patch))
      toast.success(done)
    } catch (e) {
      toast.error('ذخیره نشد', { description: errorText(e) })
    } finally {
      setBusy(null)
    }
  }

  const insertVar = (name: string) => {
    const el = area.current
    const token = `{{${name}}}`
    if (!el) return setTemplate((t) => t + token)
    const [a, b] = [el.selectionStart, el.selectionEnd]
    setTemplate(template.slice(0, a) + token + template.slice(b))
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(a + token.length, a + token.length) })
  }

  const runPreview = async () => {
    setBusy('preview')
    try { setPreview(await adminSettingsService.preview({ ...pv, template })) } catch (e) { toast.error('پیش‌نمایش ساخته نشد', { description: errorText(e) }) } finally { setBusy(null) }
  }

  const templateChanged = template !== settings.prompt.template

  return (
    <div className="flex flex-col gap-4">
      <OpenRouterSettings settings={settings} onChange={hydrate} />

      <Card data-anim="block">
        <CardHeader className="px-6">
          <CardTitle className="flex flex-wrap items-center gap-2">
            <ScrollText className="size-5 text-brand-green" aria-hidden />پرامپت ساخت تصویر
            <Badge variant={settings.prompt.isDefault ? 'secondary' : 'default'}><bdi dir="ltr">{settings.prompt.version}</bdi></Badge>
            {!settings.prompt.isDefault && <Badge variant="outline">ویرایش‌شده</Badge>}
          </CardTitle>
          <CardDescription>متن انگلیسی که همراه عکس‌ها به مدل داده می‌شود (برای مدل‌های ویرایش تصویر بهینه شده است). جاهای <bdi dir="ltr">{'{{...}}'}</bdi> برای هر درخواست پر می‌شوند. هر ساخت با نسخه‌ی پرامپتش ثبت می‌شود تا نتیجه‌ها قابل مقایسه باشند.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4 px-6">
          <div className="flex flex-wrap gap-2" aria-label="متغیرها">
            {settings.templateVars.map((v) => (
              <button key={v.name} type="button" title={v.description} onClick={() => insertVar(v.name)} className="rounded-full border border-border-default bg-surface px-3 py-1.5 text-caption transition-colors hover:bg-surface-selected">
                <bdi dir="ltr">{`{{${v.name}}}`}</bdi>{v.required && <span className="text-error"> *</span>}
              </button>
            ))}
          </div>
          <Textarea ref={area} dir="ltr" lang="en" spellCheck={false} value={template} onChange={(e) => setTemplate(e.target.value)} rows={24} className="min-h-96 resize-y rounded-sm p-4 text-start font-mono text-[13px] leading-relaxed" aria-label="متن پرامپت" />
          <div className="flex flex-wrap items-center justify-between gap-3 text-caption text-text-muted">
            <span>{toFa(template.length)} نویسه از {toFa(8000)}</span>
            <span>متغیرهای ستاره‌دار (*) باید در متن باشند.</span>
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <Button type="button" onClick={() => save('prompt', { promptTemplate: template }, 'پرامپت ذخیره شد و از ساخت بعدی اعمال می‌شود')} disabled={busy === 'prompt' || !templateChanged}>
              {busy === 'prompt' ? <Spinner data-icon="inline-start" /> : <Save data-icon="inline-start" aria-hidden />} ذخیره‌ی پرامپت
            </Button>
            <Button type="button" variant="outline" disabled={settings.prompt.isDefault && !templateChanged} onClick={() => (settings.prompt.isDefault ? setTemplate(settings.prompt.defaultTemplate) : save('prompt', { promptTemplate: null }, 'به پرامپت پیش‌فرض برگشت'))}>
              <RotateCcw data-icon="inline-start" aria-hidden /> بازگشت به پیش‌فرض
            </Button>
          </div>
          <div className="grid gap-3 rounded-lg border border-border-soft bg-surface-soft p-4 md:grid-cols-[1fr_1fr_auto] md:items-end">
            <Field>
              <FieldLabel htmlFor="pv-product">مبل نمونه</FieldLabel>
              <Select value={pv.productId} onValueChange={(v) => setPv((p) => ({ ...p, productId: v }))} dir="rtl">
                <SelectTrigger id="pv-product" className="h-12"><SelectValue /></SelectTrigger>
                <SelectContent dir="rtl">{settings.products.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
            <Field>
              <FieldLabel htmlFor="pv-fabric">پارچه‌ی نمونه</FieldLabel>
              <Select value={pv.fabricId} onValueChange={(v) => setPv((p) => ({ ...p, fabricId: v }))} dir="rtl">
                <SelectTrigger id="pv-fabric" className="h-12"><SelectValue /></SelectTrigger>
                <SelectContent dir="rtl">{settings.fabrics.map((f) => <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
            <Button type="button" variant="outline" size="lg" onClick={runPreview} disabled={busy === 'preview'}>
              {busy === 'preview' ? <Spinner data-icon="inline-start" /> : <Eye data-icon="inline-start" aria-hidden />} پیش‌نمایش متن نهایی
            </Button>
          </div>
        </CardContent>
      </Card>

      <PromptHistory onRestored={() => adminSettingsService.load().then((s) => s && hydrate(s))} />

      <Dialog open={Boolean(preview)} onOpenChange={(o) => !o && setPreview(null)}>
        <DialogContent dir="rtl" className="max-w-3xl gap-4">
          <DialogTitle>متن نهایی ارسالی به مدل</DialogTitle>
          <DialogDescription>نمونه‌ی واقعی با مبل و پارچه‌ی انتخابی و یک تحلیل اتاق نمونه · نسخه <bdi dir="ltr">{preview?.version}</bdi> · {toFa(preview?.characters ?? 0)} نویسه</DialogDescription>
          <pre dir="ltr" className="max-h-[60dvh] overflow-auto whitespace-pre-wrap rounded-sm bg-surface-soft p-4 text-start font-mono text-[12.5px] leading-relaxed">{preview?.text}</pre>
        </DialogContent>
      </Dialog>
    </div>
  )
}
