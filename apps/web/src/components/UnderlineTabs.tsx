import React from 'react';

export interface UnderlineTabItem<T extends string> {
  id: T;
  label: React.ReactNode;
}

export function underlineTabClass(active: boolean): string {
  return `-mb-px border-b-2 px-0.5 pb-2 text-[13px] transition-colors ${
    active
      ? 'border-[#2563EB] font-medium text-[#111827]'
      : 'border-transparent text-[#6B7280] hover:text-[#111827]'
  }`;
}

export function UnderlineTabs<T extends string>({
  value,
  onChange,
  items,
  className = '',
  bordered = true,
}: {
  value: T;
  onChange: (value: T) => void;
  items: Array<UnderlineTabItem<T>>;
  className?: string;
  bordered?: boolean;
}) {
  return (
    <div
      role="tablist"
      className={`flex items-end gap-5 ${
        bordered ? 'border-b border-[#E5E7EB]' : ''
      } ${className}`}
    >
      {items.map((item) => {
        const active = item.id === value;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.id)}
            className={underlineTabClass(active)}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}
