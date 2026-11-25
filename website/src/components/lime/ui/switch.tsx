'use client';

import {Switch as SwitchPrimitive} from '@base-ui/react/switch';
import {cn, mergeClass} from '@/lib/lime/utils';

const switchTrackClass = cn(
  'group/switch inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-control border border-line-strong bg-surface-3 p-0.5 select-none',
  'transition-[background-color,border-color,transform] duration-(--dur-fast) ease-(--ease-out) [-webkit-tap-highlight-color:transparent]',
  'hover:not-data-disabled:border-fg-3 active:not-data-disabled:scale-(--scale-press)',
  'data-checked:border-accent-line data-checked:bg-accent',
  'data-disabled:cursor-not-allowed data-disabled:opacity-50',
);

const switchThumbClass = cn(
  'block size-5.5 rounded-full bg-page shadow-card',
  'transition-transform duration-(--dur-fast) ease-(--ease-out) motion-reduce:transition-none',
  'translate-x-0 group-data-checked/switch:translate-x-5',
);

type SwitchProps = SwitchPrimitive.Root.Props;

function Switch({className, ...props}: SwitchProps) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      className={mergeClass([switchTrackClass], className)}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className={switchThumbClass}
      />
    </SwitchPrimitive.Root>
  );
}

export {Switch, switchTrackClass, type SwitchProps};
