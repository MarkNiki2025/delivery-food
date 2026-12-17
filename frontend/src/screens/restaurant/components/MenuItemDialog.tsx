'use client';

import { MinusIcon, PlusIcon, XIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import type { MenuItem, OptionGroup } from '@/entities/restaurant/restaurant.types';
import type { CartLineDraft } from '@/features/cart/cart.types';
import { useMoney } from '@/features/currency/hooks/useMoney';

const MAX_QUANTITY = 50;

type Selection = Record<string, string[]>;

function initialSelection(groups: OptionGroup[]): Selection {
  return Object.fromEntries(
    groups.map((group) => [
      group.id,
      group.maxSelect === 1 && group.minSelect >= 1 && group.options[0] ? [group.options[0].id] : [],
    ]),
  );
}

function isValid(groups: OptionGroup[], selection: Selection) {
  return groups.every((group) => {
    const count = selection[group.id]?.length ?? 0;
    return count >= group.minSelect && count <= group.maxSelect;
  });
}

type MenuItemDialogProps = {
  item: MenuItem | null;
  onClose: () => void;
  onAdd: (draft: CartLineDraft) => void;
};

export function MenuItemDialog({ item, onClose, onAdd }: MenuItemDialogProps) {
  return (
    <Dialog open={item !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent showCloseButton={false} className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
        {item && <MenuItemForm key={item.id} item={item} onAdd={onAdd} />}
      </DialogContent>
    </Dialog>
  );
}

function MenuItemForm({ item, onAdd }: { item: MenuItem; onAdd: (draft: CartLineDraft) => void }) {
  const t = useTranslations('restaurant');
  const money = useMoney();
  const [selection, setSelection] = useState<Selection>(() => initialSelection(item.optionGroups));
  const [quantity, setQuantity] = useState(1);

  const chosen = item.optionGroups.flatMap((group) =>
    group.options.filter((option) => selection[group.id]?.includes(option.id)),
  );
  const unitPrice = item.price + chosen.reduce((sum, option) => sum + option.priceDelta, 0);
  const valid = isValid(item.optionGroups, selection);

  const toggle = (group: OptionGroup, optionId: string, checked: boolean) =>
    setSelection((current) => {
      const selected = current[group.id] ?? [];
      const next = checked ? [...selected, optionId] : selected.filter((id) => id !== optionId);
      return { ...current, [group.id]: next };
    });

  const submit = () =>
    onAdd({
      menuItemId: item.id,
      name: item.name,
      unitPrice,
      options: chosen.map((option) => ({ id: option.id, name: option.name })),
      quantity,
    });

  return (
    <>
      <DialogHeader className="flex-row items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <DialogTitle className="text-lg font-bold">{item.name}</DialogTitle>
          {item.description && <DialogDescription>{item.description}</DialogDescription>}
        </div>
        <DialogClose render={<Button variant="ghost" size="icon-sm" />}>
          <XIcon aria-hidden />
          <span className="sr-only">{t('closeDialog')}</span>
        </DialogClose>
      </DialogHeader>

      {item.optionGroups.map((group) => {
        const selected = selection[group.id] ?? [];
        const hint = group.isRequired ? t('required') : t('upTo', { count: group.maxSelect });
        const legendId = `group-${group.id}`;
        return (
          <fieldset key={group.id} className="flex flex-col gap-2">
            <legend id={legendId} className="mb-2 font-semibold">
              {group.name} <span className="font-normal text-muted-foreground">({hint})</span>
            </legend>
            {group.maxSelect === 1 ? (
              <RadioGroup
                aria-labelledby={legendId}
                value={selected[0] ?? null}
                onValueChange={(value: string) => setSelection((current) => ({ ...current, [group.id]: [value] }))}
              >
                {group.options.map((option) => (
                  <Label key={option.id} className="flex items-center justify-between gap-3 rounded-xl border p-3 font-normal">
                    <span className="flex items-center gap-3">
                      <RadioGroupItem value={option.id} />
                      {option.name}
                    </span>
                    <span className="text-muted-foreground">
                      {option.priceDelta > 0 ? `+ ${money(option.priceDelta)}` : money(item.price)}
                    </span>
                  </Label>
                ))}
              </RadioGroup>
            ) : (
              group.options.map((option) => {
                const checked = selected.includes(option.id);
                const limitReached = !checked && selected.length >= group.maxSelect;
                return (
                  <Label
                    key={option.id}
                    className="flex items-center justify-between gap-3 rounded-xl border p-3 font-normal has-disabled:opacity-50"
                  >
                    <span className="flex items-center gap-3">
                      <Checkbox
                        checked={checked}
                        disabled={limitReached}
                        onCheckedChange={(value) => toggle(group, option.id, value === true)}
                      />
                      {option.name}
                    </span>
                    <span className="text-muted-foreground">+ {money(option.priceDelta)}</span>
                  </Label>
                );
              })
            )}
          </fieldset>
        );
      })}

      <DialogFooter className="flex-row items-center gap-3 sm:justify-between">
        <div role="group" aria-label={t('quantity')} className="flex items-center gap-2">
          <Button
            variant="outline"
            size="icon-sm"
            aria-label={t('decrease')}
            disabled={quantity <= 1}
            onClick={() => setQuantity((value) => value - 1)}
          >
            <MinusIcon aria-hidden />
          </Button>
          <output aria-live="polite" className="w-6 text-center font-semibold">
            {quantity}
          </output>
          <Button
            variant="outline"
            size="icon-sm"
            aria-label={t('increase')}
            disabled={quantity >= MAX_QUANTITY}
            onClick={() => setQuantity((value) => value + 1)}
          >
            <PlusIcon aria-hidden />
          </Button>
        </div>
        <Button className="flex-1 sm:flex-none" disabled={!valid} onClick={submit}>
          {t('addWithPrice', { price: money(unitPrice * quantity) })}
        </Button>
      </DialogFooter>
    </>
  );
}
