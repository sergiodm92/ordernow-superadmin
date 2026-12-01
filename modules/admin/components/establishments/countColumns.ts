import { Armchair, BookOpen, Package, Tags, Users, type LucideIcon } from "lucide-react";
import type { CountKey } from "../../utils/establishmentGroups";

export interface CountColumn {
  key: CountKey;
  label: string;
  icon: LucideIcon;
  /** What the figure counts: the tooltip of the header (the backend's definition, in plain words). */
  definition: string;
}

/** The usage counts of an establishment: the title, icon and definition the table headers and the detail page share. */
export const COUNT_COLUMNS: Record<CountKey, CountColumn> = {
  users: {
    key: "users",
    label: "Usuarios",
    icon: Users,
    definition: "Empleados activos con cuenta de usuario. No se cuenta al propietario.",
  },
  tables: {
    key: "tables",
    label: "Mesas",
    icon: Armchair,
    definition: "Mesas del salón, de todos los pisos.",
  },
  products: {
    key: "products",
    label: "Productos",
    icon: Package,
    definition: "Productos del catálogo (simples y combos), estén disponibles o no.",
  },
  menus: {
    key: "menus",
    label: "Menús",
    icon: BookOpen,
    definition: "Menús del establecimiento, incluido el menú por defecto.",
  },
  categories: {
    key: "categories",
    label: "Categorías",
    icon: Tags,
    definition: "Categorías del establecimiento, incluida la categoría por defecto.",
  },
};
