export function SettingsCard({
  id,
  title,
  description,
  children,
}: {
  id?: string;
  title: string;
  description?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <section id={id} className='scroll-mt-6 rounded-xl border bg-card p-5' aria-label={title}>
      <h2 className='text-sm font-semibold'>{title}</h2>
      {description && <div className='mt-1 text-[13px] text-muted-foreground'>{description}</div>}
      {children && <div className='mt-4'>{children}</div>}
    </section>
  );
}

export function Toggle({
  label,
  hint,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className='flex cursor-pointer items-start gap-2.5 text-[13px]'>
      <input
        type='checkbox'
        className='mt-0.5 size-4 accent-foreground'
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span>
        <span className='block font-medium'>{label}</span>
        {hint && <span className='block text-muted-foreground'>{hint}</span>}
      </span>
    </label>
  );
}
