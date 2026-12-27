interface TabsProps<T extends string> {
  tabs: readonly { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
}

export function Tabs<T extends string>({ tabs, value, onChange }: TabsProps<T>) {
  return (
    <div className="mt-4 flex w-fit max-w-full gap-1 overflow-x-auto rounded-xl border border-stone-200 bg-white p-1 shadow-xs">
      {tabs.map((tab) => (
        <button
          key={tab.value}
          type="button"
          aria-pressed={value === tab.value}
          onClick={() => onChange(tab.value)}
          className="shrink-0 rounded-lg px-3 font-medium text-stone-600 hover:bg-stone-50 aria-pressed:bg-brand aria-pressed:text-white"
        >
          {tab.label}
        </button>
      ))}
    </div>
  )
}
