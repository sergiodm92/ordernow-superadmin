"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RowActionButton } from "@/components/common/DataTable";
import { useUpdatePricingFeature } from "../../hooks/usePlatformSettings";
import type { PricingFeature, UpdatePricingFeaturePayload } from "../../types/platformSettings";
import { pricingFeatureLabelError } from "../../utils/pricingFeatures";
import { FeatureLabelInput } from "./FeatureLabelInput";

/** What changed in a row, ready for the PUT: only the lines that differ from what the backend has. */
const changesOf = (feature: PricingFeature, labelEs: string, labelEn: string): UpdatePricingFeaturePayload => ({
  ...(labelEs.trim() !== feature.labelEs ? { labelEs: labelEs.trim() } : {}),
  ...(labelEn.trim() !== feature.labelEn ? { labelEn: labelEn.trim() } : {}),
});

/**
 * One feature of the catalog: its two lines to edit (saved with the "Guardar" button or Enter, sending only
 * what changed), the buttons to move it up or down and the one that deletes it. The parent keys the row by
 * what the backend has, so after a save (or a change from somewhere else) the boxes start from the saved text.
 */
export function PricingFeatureRow({
  feature,
  canMoveUp,
  canMoveDown,
  moveDisabled,
  onMove,
  onDelete,
}: {
  feature: PricingFeature;
  canMoveUp: boolean;
  canMoveDown: boolean;
  /** A move (or any other write that reorders) is still on its way: another one now would start from an old order. */
  moveDisabled: boolean;
  onMove: (step: -1 | 1) => void;
  onDelete: () => void;
}) {
  const update = useUpdatePricingFeature();
  const [labelEs, setLabelEs] = useState(feature.labelEs);
  const [labelEn, setLabelEn] = useState(feature.labelEn);

  const errorEs = pricingFeatureLabelError(labelEs);
  const errorEn = pricingFeatureLabelError(labelEn);
  const changes = changesOf(feature, labelEs, labelEn);
  const canSave = Object.keys(changes).length > 0 && !errorEs && !errorEn && !update.isPending;

  const save = async () => {
    if (!canSave) return;
    try {
      await update.mutateAsync({ code: feature.code, payload: changes });
    } catch {
      // The interceptor already toasted the backend's message: the boxes keep what was typed to fix it and save again.
    }
  };

  const idPrefix = `pricing-feature-${feature.code}`;
  return (
    <li className="space-y-3 rounded-lg border border-zinc-200/60 p-3 dark:border-white/10">
      <div className="grid gap-3 sm:grid-cols-2">
        <FeatureLabelInput
          id={`${idPrefix}-es`}
          label="Español"
          ariaLabel={`Texto en español de «${feature.labelEs}»`}
          value={labelEs}
          error={errorEs}
          onChange={setLabelEs}
          onEnter={save}
        />
        <FeatureLabelInput
          id={`${idPrefix}-en`}
          label="Inglés"
          ariaLabel={`Texto en inglés de «${feature.labelEs}»`}
          value={labelEn}
          error={errorEn}
          onChange={setLabelEn}
          onEnter={save}
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-mono text-xs text-zinc-500 dark:text-zinc-400">Código: {feature.code}</span>
        <div className="flex items-center gap-1">
          <RowActionButton
            label={`Subir «${feature.labelEs}»`}
            icon={ArrowUp}
            disabled={!canMoveUp || moveDisabled}
            onClick={() => onMove(-1)}
          />
          <RowActionButton
            label={`Bajar «${feature.labelEs}»`}
            icon={ArrowDown}
            disabled={!canMoveDown || moveDisabled}
            onClick={() => onMove(1)}
          />
          <Button
            type="button"
            variant="brand"
            size="sm"
            aria-label={`Guardar cambios de «${feature.labelEs}»`}
            disabled={!canSave}
            onClick={save}
          >
            {update.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
            Guardar
          </Button>
          <RowActionButton label={`Eliminar «${feature.labelEs}»`} icon={Trash2} tone="danger" onClick={onDelete} />
        </div>
      </div>
    </li>
  );
}
