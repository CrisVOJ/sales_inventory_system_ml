import { CommonModule } from "@angular/common";
import {
  Component,
  DestroyRef,
  EventEmitter,
  inject,
  Input,
  OnChanges,
  OnInit,
  Output,
  SimpleChanges
} from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import {
  FormArray,
  FormControl,
  FormGroup,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators
} from "@angular/forms";
import { MessageService } from "primeng/api";
import { ButtonModule } from "primeng/button";
import { DatePickerModule } from "primeng/datepicker";
import { FloatLabelModule } from "primeng/floatlabel";
import { InputNumberModule } from "primeng/inputnumber";
import { MessageModule } from "primeng/message";
import { SelectModule } from "primeng/select";
import { TableModule } from "primeng/table";

import { CustomersService } from "../../customers/customers.service";
import { CustomerSummary } from "../../customers/customers.types";
import { InventoriesService } from "../../inventories/inventories.service";
import { Inventory } from "../../inventories/inventories.types";
import { LocationsService } from "../../locations/locations.service";
import { LocationSummary } from "../../locations/locations.types";
import { SaleStatusSummary } from "../sale-statuses/sale-statuses.types";
import { SaleStatusesService } from "../sale-statuses/sale-statuses.service";
import { Sale } from "../sales.types";

// Representa el tipo de salida del formulario al emitir la venta guardada.
export interface CreateSaleItemDto {
  saleDetailId: number;
  inventory: number;
  productQuantity: number;
  unitPrice: number;
}

export interface SaleFormValue {
  registrationDate: string;
  customer: number;
  saleStatus: number;
  saleItems: CreateSaleItemDto[];
}

/** ID de estado por defecto para una nueva venta (por ejemplo, 'REGISTRADO' o 'PENDIENTE') */
const DEFAULT_SALE_STATUS_ID = 2;

// Tipado estricto para cada fila de detalle de la venta en el FormArray.
export interface SaleItemForm {
  saleDetailId: FormControl<number>;
  inventory: FormControl<number | null>;
  productId: FormControl<number | null>;
  productQuantity: FormControl<number>;
  unitPrice: FormControl<number>;
  subTotal: FormControl<number>;
}

// Tipado estricto para el formulario principal.
export interface SaleMainForm {
  registrationDate: FormControl<Date | null>;
  customer: FormControl<number | null>;
  saleStatus: FormControl<number | null>;
  location: FormControl<number | null>;
  saleItems: FormArray<FormGroup<SaleItemForm>>;
}

/** Tipo enriquecido para las opciones con etiqueta de presentación y estado deshabilitado */
type CustomerOption = CustomerSummary & { displayLabel: string };
type LocationOption = LocationSummary & { displayLabel: string };
type InventoryOption = Inventory & { displayLabel: string; disabled?: boolean };

@Component({
  selector: "sale-form",
  standalone: true,
  templateUrl: "./sale-form.component.html",
  styleUrls: ["./sale-form.component.scss"],
  imports: [
    CommonModule,
    ReactiveFormsModule,
    InputNumberModule,
    FloatLabelModule,
    SelectModule,
    DatePickerModule,
    TableModule,
    ButtonModule,
    MessageModule
  ]
})
export class SaleFormComponent implements OnInit, OnChanges {
  // ==========================================
  // INYECCIÓN DE DEPENDENCIAS (Inyección moderna con inject())
  // ==========================================
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly customersService = inject(CustomersService);
  private readonly locationsService = inject(LocationsService);
  private readonly saleStatusesService = inject(SaleStatusesService);
  private readonly inventoriesService = inject(InventoriesService);
  private readonly messageService = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);

  // ==========================================
  // ENTRADAS Y SALIDAS (Inputs / Outputs)
  // ==========================================
  @Input() value: Partial<Sale> | null = null;
  @Output() submit = new EventEmitter<SaleFormValue>();
  @Output() cancel = new EventEmitter<void>();

  // ==========================================
  // ESTADO DEL COMPONENTE
  // ==========================================
  form!: FormGroup<SaleMainForm>;
  formSubmitted = false;
  editing = false;
  registrationMinDate: Date | null = null;

  customerOptions: CustomerOption[] = [];
  locationOptions: LocationOption[] = [];
  saleStatusOptions: SaleStatusSummary[] = [];
  inventoryProductsOptions: InventoryOption[] = [];

  isLoading: boolean = false;

  /**
   * Opciones de productos calculadas por fila.
   * Permite deshabilitar en una fila los productos que ya fueron elegidos en otras filas.
   */
  rowOptions: InventoryOption[][] = [];

  /**
   * Metadatos de cada fila sincronizados por posición con el FormArray.
   * Usar un array en lugar de un Record numérico previene desincronizaciones
   * cuando se eliminan filas intermedias (splice mantiene los índices en orden).
   */
  meta: Array<{ stock?: number }> = [];

  // ==========================================
  // GETTERS DE CONVENIENCIA
  // ==========================================
  get saleItems(): FormArray<FormGroup<SaleItemForm>> {
    return this.form.controls.saleItems;
  }

  // ==========================================
  // CICLO DE VIDA (Lifecycle Hooks)
  // ==========================================
  ngOnInit(): void {
    this.initForm();
    this.loadCatalogOptions();
    this.syncFormWithValue();
  }

  ngOnChanges(changes: SimpleChanges): void {
    // Si el formulario aún no fue inicializado en ngOnInit, no hacemos nada
    if (!this.form) return;

    if (changes["value"]) {
      this.syncFormWithValue();
    }
  }

  // ==========================================
  // INICIALIZACIÓN Y CONFIGURACIÓN DEL FORMULARIO
  // ==========================================
  private initForm(): void {
    const today = this.today();
    this.registrationMinDate = today;

    this.form = this.fb.group<SaleMainForm>({
      registrationDate: this.fb.control<Date | null>(today, {
        validators: [Validators.required]
      }),
      customer: this.fb.control<number | null>(null, {
        validators: [Validators.required]
      }),
      saleStatus: this.fb.control<number | null>(DEFAULT_SALE_STATUS_ID, {
        validators: [Validators.required]
      }),
      location: this.fb.control<number | null>(null, {
        validators: [Validators.required]
      }),
      saleItems: this.fb.array<FormGroup<SaleItemForm>>([])
    });
  }

  /**
   * Sincroniza el estado del formulario cuando cambia `this.value`.
   * Unifica la lógica repetida que existía entre ngOnInit y ngOnChanges.
   */
  private syncFormWithValue(): void {
    if (this.value?.saleId) {
      this.editing = true;
      this.populateFormFromSale(this.value as Sale);
    } else {
      this.editing = false;
      this.reset();
    }
  }

  private populateFormFromSale(sale: Sale): void {
    this.form.patchValue(
      {
        registrationDate: this.toLocalDate(sale.registrationDate),
        customer: sale.customer?.customerId ?? null,
        saleStatus: sale.saleStatus?.saleStatusId ?? DEFAULT_SALE_STATUS_ID
      },
      { emitEvent: false }
    );

    const items = sale.saleItems || [];
    const firstInventory = items[0]?.inventory;
    const locationId = firstInventory?.location?.locationId ?? null;

    this.form.controls.location.setValue(locationId, { emitEvent: false });

    if (locationId) {
      // Cargamos el catálogo de productos de esa sucursal y luego hidratamos las filas
      this.loadInventoryProductsOptions(locationId, () => this.hydrateItems(sale));
    } else {
      this.hydrateItems(sale);
    }
  }

  private hydrateItems(sale: Sale): void {
    this.saleItems.clear();
    this.meta = [];

    // Compatibilidad con items o saleItems según respuesta del backend
    const items = (sale.saleItems ?? (sale as any).items) || [];

    items.forEach((item: any) => {
      const inventoryId = item.inventory?.inventoryId ?? null;
      const productId = item.inventory?.product?.productId ?? item.product?.productId ?? null;
      const unitPrice = Number(item.unitPrice ?? 0);
      const quantity = Number(item.productQuantity ?? item.qty ?? 0);
      const stock = Number(item.inventory?.currentStock ?? item.currentStock ?? 0);

      const group = this.createSaleItemGroup({
        saleDetailId: item.saleDetailId ?? 0,
        inventoryId,
        productId,
        quantity,
        unitPrice
      });

      this.saleItems.push(group);
      this.meta.push({ stock });
    });

    this.refreshDuplicateErrors();
    this.updateRowOptions();
  }

  private createSaleItemGroup(initial?: {
    saleDetailId?: number;
    inventoryId?: number | null;
    productId?: number | null;
    quantity?: number;
    unitPrice?: number;
  }): FormGroup<SaleItemForm> {
    const qty = initial?.quantity ?? 1;
    const price = initial?.unitPrice ?? 0;

    const group = this.fb.group<SaleItemForm>({
      saleDetailId: this.fb.control<number>(initial?.saleDetailId ?? 0),
      inventory: this.fb.control<number | null>(initial?.inventoryId ?? null, {
        validators: [Validators.required]
      }),
      productId: this.fb.control<number | null>(initial?.productId ?? null, {
        validators: [Validators.required]
      }),
      productQuantity: this.fb.control<number>(qty, {
        validators: [Validators.required, Validators.min(1)]
      }),
      unitPrice: this.fb.control<number>(price, {
        validators: [Validators.required, Validators.min(0)]
      }),
      subTotal: this.fb.control<number>({ value: qty * price, disabled: true })
    });

    // Mantenemos sincronizado el subtotal cuando cambian cantidad o precio unitario
    group.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.updateSubtotal(group));

    return group;
  }

  // ==========================================
  // CARGA DE CATÁLOGOS ASÍNCRONOS
  // ==========================================
  private loadCatalogOptions(): void {
    this.loadCustomerOptions();
    this.loadLocationOptions();
    this.loadSaleStatusOptions();
  }

  private loadCustomerOptions(): void {
    this.customersService
      .customerSummayList()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (data) => {
          this.customerOptions = (data || []).map((c) => ({
            ...c,
            displayLabel: `${c.name} ${c.paternalSurname ?? ""} ${c.maternalSurname ?? ""}`.trim()
          }));
        },
        error: (err) => {
          console.error("Error al cargar clientes:", err);
          this.customerOptions = [];
        }
      });
  }

  private loadLocationOptions(): void {
    this.locationsService
      .locationsSummaryList()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (data) => {
          this.locationOptions = (data || []).map((l) => ({
            ...l,
            displayLabel: `${l.code} - ${l.name}`
          }));
        },
        error: (err) => {
          console.error("Error al cargar el resumen de ubicaciones:", err);
          this.locationOptions = [];
        }
      });
  }

  private loadSaleStatusOptions(): void {
    this.saleStatusesService
      .saleStatusesList()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (data) => {
          this.saleStatusOptions = data || [];
        },
        error: (err) => {
          console.error("Error al cargar estados de venta:", err);
          this.saleStatusOptions = [];
        }
      });
  }

  /**
   * Carga los productos disponibles según la ubicación seleccionada.
   * Permite recibir un callback opcional para ejecutar después de que las opciones estén listas.
   */
  private loadInventoryProductsOptions(locationId: number, onComplete?: () => void): void {
    this.inventoriesService
      .inventoryByLocation(locationId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (data) => {
          this.inventoryProductsOptions = (data || []).map((i) => ({
            ...i,
            displayLabel: `${i.product?.name ?? ""}`
          }));
          this.updateRowOptions();
          onComplete?.();
        },
        error: () => {
          this.inventoryProductsOptions = [];
        }
      });
  }

  // ==========================================
  // CONTROLADORES DE EVENTOS DE USUARIO
  // ==========================================
  handleLocationChange(locationId: number): void {
    this.onLocationChange();
    if (locationId) {
      this.loadInventoryProductsOptions(locationId);
    } else {
      this.inventoryProductsOptions = [];
    }
  }

  handleInventoryChange(inventoryId: number, rowIndex: number): void {
    const group = this.saleItems.at(rowIndex);
    const inventory = this.inventoryProductsOptions.find((x) => x.inventoryId === inventoryId);
    if (!inventory || !group) return;

    // Actualizamos el precio sugerido y el productId
    group.patchValue(
      {
        unitPrice: Number(inventory.product?.suggestedPrice) || 0,
        productId: inventory.product?.productId ?? null
      },
      { emitEvent: true }
    );

    // Actualizamos el stock disponible en la posición correspondiente
    this.meta[rowIndex] = { stock: Number(inventory.currentStock) || 0 };

    // Validamos si hay duplicados en todas las filas y actualizamos opciones deshabilitadas
    this.refreshDuplicateErrors();
    this.updateRowOptions();

    if (this.hasInventoryDuplicate(inventoryId, rowIndex)) {
      this.messageService.add({
        severity: "warn",
        summary: "Producto repetido",
        detail: "Este producto ya fue agregado a la venta."
      });
    }
  }

  onLocationChange(): void {
    if (this.saleItems.length) {
      this.saleItems.clear();
      this.meta = [];
      this.rowOptions = [];
    }
  }

  addItem(): void {
    this.saleItems.push(this.createSaleItemGroup());
    this.meta.push({});
    this.updateRowOptions();
  }

  removeRow(i: number): void {
    // splice asegura que meta se desplace en perfecto orden con removeAt
    this.meta.splice(i, 1);
    this.saleItems.removeAt(i);
    // Al remover una fila duplicada, reevaluamos los errores de duplicados restantes
    this.refreshDuplicateErrors();
    this.updateRowOptions();
  }

  recalcRow(i: number): void {
    const group = this.saleItems.at(i);
    if (group) {
      this.updateSubtotal(group);
    }
  }

  // ==========================================
  // CÁLCULOS Y VALIDACIONES
  // ==========================================
  private updateSubtotal(group: FormGroup<SaleItemForm>): void {
    const qty = Number(group.controls.productQuantity.value) || 0;
    const price = Number(group.controls.unitPrice.value) || 0;
    group.controls.subTotal.setValue(qty * price, { emitEvent: false });
  }

  subtotalOf(i: number): number {
    return Number(this.saleItems.at(i)?.controls.subTotal.value || 0);
  }

  total(): number {
    return this.saleItems.controls.reduce(
      (acc, group) => acc + (Number(group.controls.subTotal.value) || 0),
      0
    );
  }

  stockError(i: number): boolean {
    const stock = this.meta[i]?.stock;
    if (stock === undefined || stock === null) return false;
    const qty = Number(this.saleItems.at(i)?.controls.productQuantity.value || 0);
    return Number.isFinite(stock) && qty > stock;
  }

  anyStockError(): boolean {
    return this.saleItems.controls.some((_, i) => this.stockError(i));
  }

  formatMoney(n: number): string {
    return `Bs. ${(n || 0).toFixed(2)}`;
  }

  private hasInventoryDuplicate(inventoryId: number, rowIndex: number): boolean {
    return this.saleItems.controls.some(
      (ctrl, i) => i !== rowIndex && ctrl.controls.inventory.value === inventoryId
    );
  }

  /**
   * Reevalúa globalmente si hay productos repetidos en el formulario
   * y ajusta o limpia el error `duplicate` en cada control individual.
   */
  private refreshDuplicateErrors(): void {
    const counts = new Map<number, number>();

    // Contamos repeticiones de cada inventoryId
    for (const group of this.saleItems.controls) {
      const invId = group.controls.inventory.value;
      if (invId) {
        counts.set(invId, (counts.get(invId) || 0) + 1);
      }
    }

    // Aplicamos o removemos el error en cada fila
    for (const group of this.saleItems.controls) {
      const control = group.controls.inventory;
      const invId = control.value;
      const isDuplicate = invId ? (counts.get(invId) || 0) > 1 : false;

      const currentErrors = control.errors ? { ...control.errors } : null;

      if (isDuplicate) {
        control.setErrors({ ...currentErrors, duplicate: true });
      } else if (currentErrors?.["duplicate"]) {
        delete currentErrors["duplicate"];
        const remainingKeys = Object.keys(currentErrors);
        control.setErrors(remainingKeys.length > 0 ? currentErrors : null);
      }
    }
  }

  /**
   * Genera y actualiza la lista de opciones para cada fila del formulario.
   * Marca con `disabled: true` aquellos productos que ya han sido seleccionados
   * en OTRAS filas de la misma venta, permitiendo que la fila actual mantenga
   * habilitado su propio producto seleccionado.
   */
  private updateRowOptions(): void {
    if (!this.inventoryProductsOptions.length) {
      this.rowOptions = [];
      return;
    }

    // Recolectamos los IDs de inventario seleccionados en todas las filas
    const selectedIds = this.saleItems.controls
      .map((row) => row.controls.inventory.value)
      .filter((id): id is number => id !== null && id !== undefined);

    // Mapeamos para cada fila una lista donde se deshabilitan los seleccionados en OTRAS filas
    this.rowOptions = this.saleItems.controls.map((row) => {
      const currentSelectedId = row.controls.inventory.value;

      return this.inventoryProductsOptions.map((option) => {
        const isSelectedInOtherRow =
          option.inventoryId !== currentSelectedId &&
          selectedIds.includes(option.inventoryId);

        return {
          ...option,
          disabled: isSelectedInOtherRow
        };
      });
    });
  }

  // ==========================================
  // HELPERS DE PLANTILLA (Validación de vista)
  // ==========================================
  isInvalid(controlName: string): boolean {
    const control = this.form.get(controlName);
    return !!(control?.invalid && (control.touched || this.formSubmitted));
  }

  isRowInvalid(index: number, controlName: string): boolean {
    const control = this.saleItems.at(index)?.get(controlName);
    return !!(control?.invalid && (control.touched || this.formSubmitted));
  }

  getRowErrors(index: number, controlName: string): ValidationErrors | null {
    const control = this.saleItems.at(index)?.get(controlName);
    return control?.errors || null;
  }

  // ==========================================
  // ACCIONES PRINCIPALES (Guardar / Reset)
  // ==========================================
  save(): void {
    this.isLoading = true;
    this.formSubmitted = true;
    this.form.markAllAsTouched();

    const hasItems = this.saleItems.length > 0;
    const hasStockErr = this.anyStockError();

    if (this.form.invalid || !hasItems || hasStockErr) {
      this.messageService.add({
        severity: "info",
        summary: "Completar Campos",
        detail: !hasItems
          ? "Debe agregar al menos un producto."
          : hasStockErr
            ? "Hay cantidades que superan el stock disponible."
            : "Debe completar todos los campos correctamente."
      });
      return;
    }

    const raw = this.form.getRawValue();

    const dto: SaleFormValue = {
      registrationDate: this.formatDateToYmd(raw.registrationDate),
      customer: raw.customer!,
      saleStatus: raw.saleStatus!,
      saleItems: raw.saleItems.map((item) => ({
        saleDetailId: item.saleDetailId,
        inventory: item.inventory!,
        productQuantity: item.productQuantity,
        unitPrice: item.unitPrice
      }))
    };

    this.submit.emit(dto);
    this.formSubmitted = false;
  }

  private formatDateToYmd(date: Date | null): string {
    const d = date ?? new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  reset(): void {
    this.saleItems.clear();
    this.meta = [];
    this.rowOptions = [];
    this.form.reset({
      registrationDate: this.registrationMinDate ?? this.today(),
      saleStatus: DEFAULT_SALE_STATUS_ID
    });
    this.formSubmitted = false;
  }

  // ==========================================
  // UTILIDADES DE FECHA
  // ==========================================
  private today(): Date {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }

  /**
   * Convierte un valor de fecha ISO o Date a un Date local sin desfase de zona horaria.
   * Maneja tanto fechas en formato "YYYY-MM-DD" como strings ISO completos con "T".
   */
  private toLocalDate(iso: string | Date | null): Date | null {
    if (!iso) return null;
    if (iso instanceof Date) return iso;

    const datePart = typeof iso === "string" && iso.includes("T") ? iso.split("T")[0] : String(iso);
    const [year, month, day] = datePart.split("-").map(Number);
    if (!year || !month || !day) return null;

    return new Date(year, month - 1, day);
  }
}
