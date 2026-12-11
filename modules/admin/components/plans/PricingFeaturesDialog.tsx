"use client";

import { useRef, useState, type ReactNode } from "react";
import { Info, Loader2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { ErrorState } from "@/components/common/ErrorState";
import { InlineNotice } from "@/components/common/InlineNotice";
import {
  useCreatePricingFeature,
  useDeletePricingFeature,
  usePricingFeatures,
  useReorderPricingFeatures,
} from "../../hooks/usePlatformSettings";
import type { PricingFeature } from "../../types/platformSettings";
import {
  moveFeatureCode,
  pricingFeatureCodes,
  pricingFeatureLabelError,
  removedFromPlansMessage,
} from "../../utils/pricingFeatures";
import { FeatureLabelInput } from "./FeatureLabelInput";
import { PricingFeatureRow } from "./PricingFeatureRow";

const CHANGES_NOTE = "Los cambios de texto se ven en todos los planes y en la página de precios al instante.";

/** The form that adds a line to the catalog. Not a `<form>`: see `PricingFeaturesDialog`. */
function AddFeature() {
  const create = useCreatePricingFeature();
  const [labelEs, setLabelEs] = useState("");
  const [labelEn, setLabelEn] = useState("");
  const spanishRef = useRef<HTMLDivElement>(null);

  const canAdd =
    !pricingFeatureLabelError(labelEs) && !pricingFeatureLabelError(labelEn) && !create.isPending;

  const add = async () => {
    if (!canAdd) return;
    try {
      await create.mutateAsync({ labelEs: labelEs.trim(), labelEn: labelEn.trim() });
    } catch {
      // The interceptor already toasted the backend's message: what was typed stays, to fix it and add again.
      return;
    }
    setLabelEs("");
    setLabelEn("");
    spanishRef.current?.querySelector("input")?.focus();
  };

  return (
    <section aria-labelledby="add-pricing-feature-title" className="space-y-3 rounded-lg border border-dashed border-zinc-300 p-3 dark:border-white/20">
      <h3 id="add-pricing-feature-title" className="text-sm font-medium text-zinc-900 dark:text-white">
        Agregar función
      </h3>
      <div className="grid gap-3 sm:grid-cols-2">
        <div ref={spanishRef}>
          <FeatureLabelInput
            id="new-pricing-feature-es"
            label="Español"
            ariaLabel="Nueva función en español"
            placeholder="Ej: Reportes de ventas"
            value={labelEs}
            onChange={setLabelEs}
            onEnter={add}
          />
        </div>
        <FeatureLabelInput
          id="new-pricing-feature-en"
          label="Inglés"
          ariaLabel="Nueva función en inglés"
          placeholder="Ej: Sales reports"
          value={labelEn}
          onChange={setLabelEn}
          onEnter={add}
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          Las dos líneas son obligatorias. La función va al final de la lista y ningún plan la tiene hasta que la tildes al editarlo.
        </p>
        <Button type="button" variant="brand" size="sm" disabled={!canAdd} onClick={add}>
          {create.isPending ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
          )}
          Agregar
        </Button>
      </div>
    </section>
  );
}

/** What the dialog shows once the catalog is there: the rows, the delete confirmation and the form to add. */
function FeatureList({ catalog }: { catalog: PricingFeature[] }) {
  const reorder = useReorderPricingFeatures();
  const remove = useDeletePricingFeature();
  const [toDelete, setToDelete] = useState<PricingFeature | null>(null);
  const [removedNotice, setRemovedNotice] = useState<string | null>(null);
  const codes = pricingFeatureCodes(catalog);

  const move = (code: string, step: -1 | 1) => {
    const next = moveFeatureCode(codes, code, step);
    if (next) reorder.mutate(next);
  };

  const confirmDelete = async () => {
    if (!toDelete) return;
    try {
      const { removedFromPlans } = await remove.mutateAsync(toDelete.code);
      setRemovedNotice(removedFromPlansMessage(toDelete.labelEs, removedFromPlans));
    } catch {
      return; // The interceptor already toasted the reason: the confirmation stays open.
    }
    setToDelete(null);
  };

  return (
    <>
      {removedNotice && (
        <InlineNotice tone="info" icon={Info}>
          {removedNotice}
        </InlineNotice>
      )}

      {catalog.length === 0 ? (
        <p className="rounded-lg border border-dashed border-zinc-300 p-4 text-center text-sm text-zinc-500 dark:border-white/20 dark:text-zinc-400">
          Todavía no hay funciones. Agregá la primera acá abajo.
        </p>
      ) : (
        <ul className="space-y-3">
          {catalog.map((feature, index) => (
            <PricingFeatureRow
              // What the backend has is part of the key: after a save the boxes start again from the saved text.
              key={`${feature.code}|${feature.labelEs}|${feature.labelEn}`}
              feature={feature}
              canMoveUp={index > 0}
              canMoveDown={index < catalog.length - 1}
              moveDisabled={reorder.isPending}
              onMove={(step) => move(feature.code, step)}
              onDelete={() => setToDelete(feature)}
            />
          ))}
        </ul>
      )}

      <AddFeature />

      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(open) => !open && setToDelete(null)}
        title="Eliminar función"
        description={`Se quita «${toDelete?.labelEs ?? ""}» de todos los planes que la tengan y no se puede deshacer.`}
        confirmLabel="Eliminar"
        destructive
        isLoading={remove.isPending}
        onConfirm={confirmDelete}
      />
    </>
  );
}

/** The catalog read, with its three states. It is mounted only while the dialog is open, so a closed one asks for nothing. */
function CatalogBody() {
  const { data, isLoading, isError, refetch } = usePricingFeatures();

  if (isLoading) {
    return (
      <div role="status" aria-label="Cargando las funciones" className="space-y-3">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    );
  }
  if (isError || !data) {
    return (
      <ErrorState
        size="card"
        message="No se pudieron cargar las funciones de la página de precios."
        onRetry={() => refetch()}
      />
    );
  }
  return <FeatureList catalog={data} />;
}

/**
 * The catalog of what a plan can list on the pricing page: edit the two lines of each feature, put them in
 * order, delete them and add new ones. Reusable: it brings its own state, `trigger` is the button that opens it.
 *
 * It is opened from inside the plan form (a `<form>`), and React events bubble through portals: a `<form>` here
 * would send its `submit` up to the PLAN form and save the plan. So nothing in here is a form: every button is
 * `type="button"` and Enter is handled by the text boxes themselves (`FeatureLabelInput`).
 */
export function PricingFeaturesDialog({ trigger }: { trigger: ReactNode }) {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Funciones de la página de precios</DialogTitle>
          <DialogDescription>
            Es la lista de lo que cada plan puede decir que incluye. Cada plan tilda cuáles tiene al editarlo.
          </DialogDescription>
        </DialogHeader>
        <InlineNotice tone="info" role="note" icon={Info}>
          {CHANGES_NOTE}
        </InlineNotice>
        <CatalogBody />
      </DialogContent>
    </Dialog>
  );
}
