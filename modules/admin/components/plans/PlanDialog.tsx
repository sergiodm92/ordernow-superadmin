"use client";

import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Plan, type CreatePlanDto, type UpdatePlanPayload } from "../../types/plan";
import { type ChangeEvent, type ReactNode, useState, useEffect, useMemo, useId, useRef } from "react";
import { type Control, type UseFormReturn, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { AlertTriangle, Info } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { FormDialog } from "@/components/common/FormDialog";
import { FORM_INPUT_CLASS, SWITCH_ROW_CLASS } from "@/components/common/formStyles";
import { InlineNotice } from "@/components/common/InlineNotice";
import {
  PLAN_DESCRIPTION_MAX_LENGTH,
  PLAN_TYPES,
  type PlanFormValues,
  buildCreatePlanPayload,
  buildUpdatePlanPayload,
  getPlanFormDefaults,
  getPlanFormSchema,
  haveModulesChanged,
} from "../../validations/planValidation";
import { usePricingFeatures } from "../../hooks/usePlatformSettings";
import { getApiFieldError } from "../../utils/apiError";
import { codesListedBy, plansBelow } from "../../utils/planChain";
import { pricingFeatureCodes } from "../../utils/pricingFeatures";
import {
  PLAN_MANUAL_ORDERS_ONLY_HINT,
  PLAN_MANUAL_ORDERS_ONLY_LABEL,
  PLAN_MANUAL_ORDERS_ONLY_MODULES_WARNING,
  PLAN_MODULES,
  PLAN_MODULE_INFO,
  PLAN_MODULES_NOT_INCLUDED_NOTE,
  PLAN_NO_MODULES_NOTE,
  type PlanModule,
  hasOrdersDependentModules,
  normalizePlanModules,
  setPlanModule,
} from "../../utils/planModules";
import { ArsPriceField } from "./PlanArsPriceField";
import { PlanPricingSection } from "./PlanPricingSection";

/** How the backend's refusals of the module list start ("Included modules must include ORDERS when..."). */
const MODULES_REFUSAL_MESSAGE_PREFIX = "Included modules";

/**
 * Props de un `<Input type="number">` ligado al formulario. Vacío = `null` (la validación lo rechaza
 * con un mensaje), nunca `|| 0`: el navegador lee "9." como vacío y, si el estado pasara a 0, React
 * reescribiría lo que se está escribiendo ("9." -> "0") y se perderían los dígitos siguientes.
 */
function numberInputProps<F extends { value: number | null; onChange: (...event: any[]) => void }>(
  field: F
) {
  return {
    ...field,
    value: field.value ?? "",
    onChange: (e: ChangeEvent<HTMLInputElement>) =>
      field.onChange(e.target.value === "" ? null : Number(e.target.value)),
  };
}

type LimitName =
  | "maxMenuItems"
  | "maxTables"
  | "maxEmployees"
  | "maxCategories"
  | "maxMenus"
  | "maxOptionGroups"
  | "maxPromotions";
type UnlimitedName =
  | "unlimitedMenuItems"
  | "unlimitedTables"
  | "unlimitedEmployees"
  | "unlimitedCategories"
  | "unlimitedMenus"
  | "unlimitedOptionGroups"
  | "unlimitedPromotions";

/** Un límite: el nombre, el tilde "Ilimitado" y, si no está tildado, el número. */
function LimitField({
  form,
  label,
  name,
  unlimitedName,
}: {
  form: UseFormReturn<PlanFormValues>;
  label: string;
  name: LimitName;
  unlimitedName: UnlimitedName;
}) {
  const unlimited = form.watch(unlimitedName);
  return (
    <div className="space-y-2 rounded-lg border border-zinc-200/60 p-3 dark:border-white/10">
      <div className="flex items-center justify-between">
        <span className="text-sm">{label}</span>
        <div className="flex items-center gap-2">
          <Checkbox
            aria-label={`${label}: ilimitado`}
            checked={unlimited}
            onCheckedChange={(checked) => form.setValue(unlimitedName, !!checked)}
          />
          <span className="text-xs text-zinc-500 dark:text-zinc-400">Ilimitado</span>
        </div>
      </div>
      {!unlimited && (
        <FormField
          control={form.control}
          name={name}
          render={({ field }) => (
            <FormItem>
              <FormControl>
                <Input type="number" min={0} aria-label={label} className={FORM_INPUT_CLASS} {...numberInputProps(field)} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      )}
    </div>
  );
}

/**
 * The modules the plan includes, one switch each. Any subset is valid, including none (a plan with no
 * modules: online menu only), except that KITCHEN, SALON and TABLES need ORDERS: while ORDERS is off
 * they cannot be turned on, and turning ORDERS off turns them off (see `setPlanModule`). `listMissing`
 * is a plan the backend sent without the list (an older backend): every module is then shown as
 * included, since that backend has no module gating. Saving an edit only sends the modules if one of
 * the switches was changed (see `buildUpdatePlanPayload`). The group takes the focus when the form
 * (or the backend) refuses the modules, so the message is not left out of sight in a long dialog.
 */
function PlanModulesField({
  control,
  listMissing,
}: {
  control: Control<PlanFormValues>;
  listMissing: boolean;
}) {
  const groupId = useId();
  const titleId = `${groupId}-title`;
  const noteId = `${groupId}-note`;
  const errorId = `${groupId}-error`;
  return (
    <FormField
      control={control}
      name="includedModules"
      render={({ field, fieldState }) => {
        const included: readonly PlanModule[] = field.value;
        const ordersIncluded = included.includes("ORDERS");
        return (
          <FormItem
            ref={field.ref}
            tabIndex={-1}
            role="group"
            aria-labelledby={titleId}
            aria-describedby={fieldState.error ? `${noteId} ${errorId}` : noteId}
            className="space-y-3 outline-none"
          >
            <div className="space-y-1">
              <h4 id={titleId} className="text-sm font-medium text-zinc-900 dark:text-white">
                Módulos incluidos
              </h4>
              <p id={noteId} className="text-sm text-muted-foreground">
                {PLAN_MODULES_NOT_INCLUDED_NOTE}
                {listMissing && (
                  <span className="block">
                    El backend no informó los módulos de este plan: se muestran todos como incluidos y se
                    conservan los actuales mientras no se cambie este grupo.
                  </span>
                )}
              </p>
            </div>
            <div className="space-y-2">
              {PLAN_MODULES.map((module) => {
                const switchId = `${groupId}-${module}`;
                const hintId = `${switchId}-hint`;
                const { label, hint } = PLAN_MODULE_INFO[module];
                const isIncluded = included.includes(module);
                // Cannot be turned on without ORDERS. One that is already on (a list the backend would
                // refuse) stays free to be turned off, so there is always a way out.
                const blockedByOrders = module !== "ORDERS" && !ordersIncluded && !isIncluded;
                return (
                  <div key={module} className={SWITCH_ROW_CLASS}>
                    <div className="space-y-0.5">
                      <Label htmlFor={switchId}>{label}</Label>
                      <div id={hintId} className="text-sm text-muted-foreground">
                        {hint}
                      </div>
                    </div>
                    <Switch
                      id={switchId}
                      aria-describedby={hintId}
                      checked={isIncluded}
                      disabled={blockedByOrders}
                      onCheckedChange={(on) => field.onChange(setPlanModule(included, module, on))}
                    />
                  </div>
                );
              })}
            </div>
            {included.length === 0 && (
              <InlineNotice tone="info" icon={Info}>
                {PLAN_NO_MODULES_NOTE}
              </InlineNotice>
            )}
            <FormMessage id={errorId} />
          </FormItem>
        );
      }}
    />
  );
}

/**
 * The "Solo pedidos manuales" switch: the restaurants on the plan load the orders by hand (browse-only public menu, no online
 * payments, no stock, suppliers, staff users, customers or statistics). It does not touch the module list, so a plan that
 * has KITCHEN, SALON or TABLES ticked together with it gets a warning (not an error: the plan can still be saved).
 */
function ManualOrdersOnlyField({ form }: { form: UseFormReturn<PlanFormValues> }) {
  const manualOrdersOnly = form.watch("manualOrdersOnly");
  const includedModules = form.watch("includedModules");
  return (
    <div className="space-y-3">
      <FormField
        control={form.control}
        name="manualOrdersOnly"
        render={({ field }) => (
          <FormItem className={SWITCH_ROW_CLASS}>
            <div className="space-y-0.5">
              <FormLabel>{PLAN_MANUAL_ORDERS_ONLY_LABEL}</FormLabel>
              <FormDescription>{PLAN_MANUAL_ORDERS_ONLY_HINT}</FormDescription>
            </div>
            <FormControl>
              <Switch checked={field.value} onCheckedChange={field.onChange} />
            </FormControl>
          </FormItem>
        )}
      />
      {manualOrdersOnly && hasOrdersDependentModules(includedModules) && (
        <InlineNotice tone="warning" role="note" icon={AlertTriangle}>
          {PLAN_MANUAL_ORDERS_ONLY_MODULES_WARNING}
        </InlineNotice>
      )}
    </div>
  );
}

type PlanDialogBaseProps = {
  /** Every plan: the ones below this one are already included in it, so its list of functions only offers what they lack. */
  plans?: readonly Plan[];
  trigger?: ReactNode;
  title: string;
  onClose?: () => void;
};

type PlanDialogProps = PlanDialogBaseProps &
  (
    | {
        /** Editar: el plan a editar. El guardado recibe el cuerpo de PUT /plans/:id (nunca lleva `planType`). */
        plan: Plan;
        onSubmit: (payload: UpdatePlanPayload) => Promise<void>;
      }
    | {
        /** Alta. El guardado recibe el cuerpo de POST /plans. */
        plan?: undefined;
        onSubmit: (payload: CreatePlanDto) => Promise<void>;
      }
  );

export function PlanDialog(props: PlanDialogProps) {
  const { plan, trigger, title, onClose, plans = [] } = props;
  const [open, setOpen] = useState(!!plan);

  useEffect(() => {
    if (plan && !trigger) {
      setOpen(true);
    }
  }, [plan, trigger]);

  // Editar: el tipo de plan es de solo lectura (el backend no lo acepta en PUT /plans/:id).
  const isEditing = !!plan;
  const schema = useMemo(() => getPlanFormSchema(isEditing ? "edit" : "create"), [isEditing]);

  // The functions the pricing page can list come from an editable catalog the backend owns. `catalogCodes` is
  // undefined until it is read (or if it cannot be): then the payload leaves the list out (see `PlanPayloadOptions`).
  const { data: catalog } = usePricingFeatures();
  const catalogCodes = useMemo(() => (catalog ? pricingFeatureCodes(catalog) : undefined), [catalog]);

  const form = useForm<PlanFormValues>({
    resolver: zodResolver(schema),
    defaultValues: getPlanFormDefaults(plan, catalogCodes),
  });

  // The catalog usually arrives after the form was created: the list of ticked functions then starts from it
  // (a new plan with all of them, an existing one without the ones the catalog no longer has). Until then the
  // section shows a loading state instead of boxes, so there is nothing the person could have ticked meanwhile.
  const seededFromCatalog = useRef(catalogCodes !== undefined);
  useEffect(() => {
    if (!catalogCodes || seededFromCatalog.current) return;
    seededFromCatalog.current = true;
    form.setValue("pricingFeatures", getPlanFormDefaults(plan, catalogCodes).pricingFeatures);
  }, [catalogCodes, form, plan]);

  // Each plan stores only what it adds to the plan below ("Todo lo del plan anterior, más:"): the lines the lower plans
  // already list are not offered here and are not saved again
  const planType = form.watch("planType");
  const lowerPlans = useMemo(() => plansBelow(plans, planType, plan?.id), [plans, planType, plan?.id]);
  const coveredCodes = useMemo(() => codesListedBy(lowerPlans), [lowerPlans]);

  const handleSubmit = async (data: PlanFormValues) => {
    try {
      if (props.plan) {
        await props.onSubmit(
          buildUpdatePlanPayload(data, {
            modulesTouched: haveModulesChanged(data, props.plan),
            catalogCodes,
            coveredCodes,
          })
        );
      } else {
        await props.onSubmit(buildCreatePlanPayload(data, { catalogCodes, coveredCodes }));
      }
    } catch (error) {
      // The failure is already toasted (the axios interceptor shows the backend's message): the
      // dialog stays open so the form can be fixed and sent again. If the backend refused the module
      // list (the form checks the same rule, so this is a fallback), its message also goes on that field.
      // The backend names the field of that refusal after the first word of its message ("Included"),
      // not "includedModules", so the message prefix is what identifies it.
      const modulesError = getApiFieldError(error, "includedModules", {
        messagePrefix: MODULES_REFUSAL_MESSAGE_PREFIX,
      });
      if (modulesError) {
        form.setError("includedModules", { type: "server", message: modulesError }, { shouldFocus: true });
      }
      return;
    }
    setOpen(false);
    form.reset(getPlanFormDefaults(plan, catalogCodes));
    onClose?.();
  };

  const handleOpenChange = (newOpen: boolean) => {
    setOpen(newOpen);
    if (!newOpen) {
      onClose?.();
    }
  };

  const isSubmitting = form.formState.isSubmitting;
  const submitLabel = isSubmitting ? "Guardando..." : plan ? "Actualizar plan" : "Crear plan";

  return (
    <FormDialog
      open={open}
      onOpenChange={handleOpenChange}
      title={title}
      description={
        plan
          ? `Cambia los precios, los límites, los módulos, lo que dice la página de precios y el estado de ${plan.displayName}.`
          : "Define un plan de suscripción: su precio, sus límites, sus módulos, lo que dice la página de precios y si se puede contratar."
      }
      // noValidate: la validación es la de zod, con mensajes en español en cada campo; la nativa
      // (min/step de los inputs numéricos) mostraría un globito del navegador en su lugar.
      noValidate
      onSubmit={form.handleSubmit(handleSubmit)}
      submitLabel={submitLabel}
      isSubmitting={isSubmitting}
      trigger={trigger}
      className="sm:max-w-2xl"
    >
      <Form {...form}>
        <div className="space-y-4">
          {!isEditing && (
            <InlineNotice tone="info" icon={Info}>
              Cada tipo de plan existe una sola vez y el backend ya trae los cinco: crear uno solo funciona si
              antes eliminaste el plan de ese tipo.
            </InlineNotice>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              control={form.control}
              name="planType"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Tipo de plan</FormLabel>
                  {isEditing ? (
                    <>
                      <FormControl>
                        <Input value={field.value} disabled className={FORM_INPUT_CLASS} />
                      </FormControl>
                      <FormDescription>El tipo de un plan no se puede cambiar.</FormDescription>
                    </>
                  ) : (
                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                      <FormControl>
                        <SelectTrigger className={FORM_INPUT_CLASS}>
                          <SelectValue placeholder="Seleccionar tipo" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {PLAN_TYPES.map((type) => (
                          <SelectItem key={type} value={type}>
                            {type}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="displayName"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Nombre</FormLabel>
                  <FormControl>
                    <Input placeholder="Nombre del plan" className={FORM_INPUT_CLASS} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          <FormField
            control={form.control}
            name="description"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Descripción</FormLabel>
                <FormControl>
                  <Textarea placeholder="Descripción del plan" className={FORM_INPUT_CLASS} {...field} rows={2} />
                </FormControl>
                <FormDescription
                  className={cn(
                    "text-right text-xs",
                    field.value.length > PLAN_DESCRIPTION_MAX_LENGTH && "text-destructive"
                  )}
                >
                  {field.value.length}/{PLAN_DESCRIPTION_MAX_LENGTH}
                </FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <ArsPriceField control={form.control} name="monthlyPriceArs" label="Precio mensual (ARS)" />
            <ArsPriceField control={form.control} name="yearlyPriceArs" label="Precio anual (ARS)" />
          </div>

          <InlineNotice tone="info" role="note" icon={Info}>
            Los precios nuevos rigen para las suscripciones nuevas: las suscripciones activas conservan el monto con
            el que se crearon. Un plan sin precio en ARS para un ciclo no se puede comprar con Mercado Pago.
          </InlineNotice>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              control={form.control}
              name="monthlyPriceUsd"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Precio mensual (USD, referencia)</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      step="0.01"
                      placeholder="0.00"
                      className={FORM_INPUT_CLASS}
                      {...numberInputProps(field)}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="yearlyPriceUsd"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Precio anual (USD, referencia)</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      step="0.01"
                      placeholder="0.00"
                      className={FORM_INPUT_CLASS}
                      {...numberInputProps(field)}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          <div className="space-y-3">
            <h4 className="text-sm font-medium text-zinc-900 dark:text-white">Límites</h4>
            <div className="grid gap-3 sm:grid-cols-2">
              <LimitField form={form} label="Ítems del menú" name="maxMenuItems" unlimitedName="unlimitedMenuItems" />
              <LimitField form={form} label="Mesas" name="maxTables" unlimitedName="unlimitedTables" />
              <LimitField form={form} label="Empleados" name="maxEmployees" unlimitedName="unlimitedEmployees" />
              <LimitField form={form} label="Categorías" name="maxCategories" unlimitedName="unlimitedCategories" />
              <LimitField form={form} label="Cartas" name="maxMenus" unlimitedName="unlimitedMenus" />
              <LimitField
                form={form}
                label="Grupos de opciones"
                name="maxOptionGroups"
                unlimitedName="unlimitedOptionGroups"
              />
              <LimitField form={form} label="Promociones" name="maxPromotions" unlimitedName="unlimitedPromotions" />
            </div>
          </div>

          <PlanModulesField
            control={form.control}
            listMissing={!!plan && normalizePlanModules(plan.includedModules) === undefined}
          />

          <ManualOrdersOnlyField form={form} />

          <FormField
            control={form.control}
            name="deliveryEnabled"
            render={({ field }) => (
              <FormItem className={SWITCH_ROW_CLASS}>
                <div className="space-y-0.5">
                  <FormLabel>Delivery</FormLabel>
                  <div className="text-sm text-muted-foreground">Habilitar servicio de delivery</div>
                </div>
                <FormControl>
                  <Switch checked={field.value} onCheckedChange={field.onChange} />
                </FormControl>
              </FormItem>
            )}
          />

          <PlanPricingSection form={form} isEditing={isEditing} coveredCodes={coveredCodes} lowerPlans={lowerPlans} />

          <FormField
            control={form.control}
            name="active"
            render={({ field }) => (
              <FormItem className={SWITCH_ROW_CLASS}>
                <div className="space-y-0.5">
                  <FormLabel>Activo</FormLabel>
                  <div className="text-sm text-muted-foreground">
                    {field.value === undefined
                      ? "No se pudo leer el estado actual del plan: se conserva mientras no se cambie este interruptor."
                      : "Un plan inactivo sale del catálogo público y no se puede comprar con Mercado Pago. Las suscripciones que ya lo tienen lo conservan."}
                  </div>
                </div>
                <FormControl>
                  <Switch checked={field.value === true} onCheckedChange={field.onChange} />
                </FormControl>
              </FormItem>
            )}
          />
        </div>
      </Form>
    </FormDialog>
  );
}
