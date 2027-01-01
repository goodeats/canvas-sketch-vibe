import { DesignRowNumberValue } from './design-row-fields';
import { SidebarNumberField, type SidebarNumberFieldProps } from './sidebar-number-field';

export function opacityPercent(value: number) {
  return Number((value * 100).toFixed(10));
}

export function SidebarOpacityField({
  id,
  label,
  value,
  onValueChange,
  inline
}: Pick<SidebarNumberFieldProps, 'id' | 'label' | 'value' | 'onValueChange'> & { inline?: boolean }) {
  const props = {
    id,
    value: opacityPercent(value),
    onValueChange: (percent: number) => onValueChange(percent / 100),
    inputProps: { min: 0, max: 100, step: 1 }
  };
  return inline ? (
    <DesignRowNumberValue {...props} prefix={label} suffix="%" />
  ) : (
    <SidebarNumberField {...props} label={`${label} (%)`} />
  );
}
