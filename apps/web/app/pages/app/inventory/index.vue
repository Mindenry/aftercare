<script setup lang="ts">
import { Plus, RefreshCw } from '@lucide/vue'
import type {
  InventoryBalanceRow,
  InventoryMovementRow,
  PartRow,
  ReorderSuggestionRow,
  ReservationRow,
  TransferRow,
  WarehouseLocationRow,
  WarehouseRow,
  WorkOrderRow,
} from '~/types/api'
import { ApiClientError } from '~/composables/useApi'

definePageMeta({ layout: 'app', requiresAuth: true, surface: 'console' })
useHead({ title: 'Inventory' })

const api = useApi()
const auth = useAuthStore()
const toasts = useToasts()

const tab = ref('stock')
const warehouseFilter = ref('')
const page = ref(1)
const pageSize = ref(25)
const timezone = computed(() => auth.user?.timezone ?? 'Asia/Bangkok')

const warehouses = usePagedList<WarehouseRow>({
  path: () => '/inventory/warehouses',
  query: () => ({ page: 1, pageSize: 100, sort: 'name', order: 'asc' }),
})
const parts = usePagedList<PartRow>({
  path: () => '/inventory/parts',
  query: () => ({ page: 1, pageSize: 100, sort: 'name', order: 'asc' }),
})
const balances = usePagedList<InventoryBalanceRow>({
  path: () => '/inventory/balances',
  query: () => ({
    page: page.value,
    pageSize: pageSize.value,
    ...(warehouseFilter.value ? { warehouseId: warehouseFilter.value } : {}),
  }),
})
const movements = usePagedList<InventoryMovementRow>({
  path: () => '/inventory/movements',
  query: () => ({
    page: page.value,
    pageSize: pageSize.value,
    ...(warehouseFilter.value ? { warehouseId: warehouseFilter.value } : {}),
  }),
})
const reservations = usePagedList<ReservationRow>({
  path: () => '/inventory/reservations',
  query: () => ({
    page: page.value,
    pageSize: pageSize.value,
    ...(warehouseFilter.value ? { warehouseId: warehouseFilter.value } : {}),
  }),
})
const transfers = usePagedList<TransferRow>({
  path: () => '/inventory/transfers',
  query: () => ({ page: page.value, pageSize: pageSize.value }),
})
const reorder = usePagedList<ReorderSuggestionRow>({
  path: () => '/inventory/reorder-suggestions',
  query: () => ({ page: 1, pageSize: 100, ...(warehouseFilter.value ? { warehouseId: warehouseFilter.value } : {}) }),
})
const orders = usePagedList<WorkOrderRow>({
  path: () => '/work-orders',
  query: () => ({ page: 1, pageSize: 100 }),
})
const locations = usePagedList<WarehouseLocationRow>({
  path: () => (warehouseFilter.value ? `/inventory/warehouses/${warehouseFilter.value}/locations` : '/inventory/warehouses'),
  query: () => ({ page: 1, pageSize: 100 }),
  enabled: () => Boolean(warehouseFilter.value),
})

const warehouseMap = computed(() => new Map(warehouses.rows.value.map((row) => [row.id, row])))
const partMap = computed(() => new Map(parts.rows.value.map((row) => [row.id, row])))
const orderMap = computed(() => new Map(orders.rows.value.map((row) => [row.id, row])))

const warehouseOptions = computed(() =>
  warehouses.rows.value.map((row) => ({ value: row.id, label: `${row.code} · ${row.name}` })),
)
const partOptions = computed(() =>
  parts.rows.value.map((row) => ({ value: row.id, label: `${row.sku} · ${row.name}` })),
)
const orderOptions = computed(() =>
  orders.rows.value.map((row) => ({ value: row.id, label: `${row.woNumber} · ${row.title}` })),
)

const tabItems = [
  { key: 'stock', label: 'Stock' },
  { key: 'ledger', label: 'Ledger' },
  { key: 'reservations', label: 'Reservations' },
  { key: 'transfers', label: 'Transfers' },
  { key: 'locations', label: 'Locations' },
  { key: 'reorder', label: 'Reorder' },
]

const activeList = computed(() => {
  if (tab.value === 'ledger') return movements
  if (tab.value === 'reservations') return reservations
  if (tab.value === 'transfers') return transfers
  if (tab.value === 'reorder') return reorder
  return balances
})

function reloadActive(): void {
  void warehouses.load()
  void parts.load()
  void activeList.value.load()
}

watch(tab, () => {
  page.value = 1
})
watch([warehouseFilter, pageSize], () => {
  page.value = 1
})

// ---- stock movement --------------------------------------------------------
const movementOpen = ref(false)
const movementType = ref<'RECEIPT' | 'ISSUE' | 'ADJUSTMENT' | 'RETURN'>('RECEIPT')
const movementForm = reactive({ warehouseId: '', partId: '', quantity: '', unitCost: '', note: '' })
const savingMovement = ref(false)
const movementError = ref('')

function openMovement(type: typeof movementType.value): void {
  movementType.value = type
  movementForm.warehouseId = warehouseFilter.value || ''
  movementForm.partId = ''
  movementForm.quantity = ''
  movementForm.unitCost = ''
  movementForm.note = ''
  movementError.value = ''
  movementOpen.value = true
}

async function submitMovement(): Promise<void> {
  const quantity = Number(movementForm.quantity)
  movementError.value = ''
  if (!movementForm.warehouseId || !movementForm.partId) {
    movementError.value = 'Choose a warehouse and a part.'
    return
  }
  if (!Number.isInteger(quantity) || quantity === 0) {
    movementError.value = 'Enter a whole number. Adjustment quantities may be negative.'
    return
  }
  if (movementType.value === 'ADJUSTMENT' && !movementForm.note.trim()) {
    movementError.value = 'An adjustment needs a note.'
    return
  }
  savingMovement.value = true
  try {
    await api.post(
      '/inventory/movements',
      {
        warehouseId: movementForm.warehouseId,
        partId: movementForm.partId,
        type: movementType.value,
        quantity,
        ...(movementForm.unitCost ? { unitCost: movementForm.unitCost } : {}),
        ...(movementForm.note ? { note: movementForm.note } : {}),
      },
      { headers: { 'Idempotency-Key': crypto.randomUUID() } },
    )
    toasts.push({ tone: 'success', title: `${statusLabel(movementType.value)} recorded` })
    movementOpen.value = false
    reloadActive()
  } catch (caught) {
    movementError.value = caught instanceof ApiClientError ? caught.message : 'The movement was not saved.'
  } finally {
    savingMovement.value = false
  }
}

// ---- transfer --------------------------------------------------------------
const transferOpen = ref(false)
const transferForm = reactive({ fromWarehouseId: '', toWarehouseId: '', partId: '', quantity: '1' })
const savingTransfer = ref(false)
const transferError = ref('')

function openTransfer(): void {
  transferForm.fromWarehouseId = warehouseFilter.value || warehouses.rows.value[0]?.id || ''
  transferForm.toWarehouseId = warehouses.rows.value.find((row) => row.id !== transferForm.fromWarehouseId)?.id || ''
  transferForm.partId = ''
  transferForm.quantity = '1'
  transferError.value = ''
  transferOpen.value = true
}

async function submitTransfer(): Promise<void> {
  const quantity = Number(transferForm.quantity)
  transferError.value = ''
  if (!transferForm.fromWarehouseId || !transferForm.toWarehouseId || !transferForm.partId) {
    transferError.value = 'Choose both warehouses and a part.'
    return
  }
  if (transferForm.fromWarehouseId === transferForm.toWarehouseId) {
    transferError.value = 'Choose two different warehouses.'
    return
  }
  if (!Number.isInteger(quantity) || quantity < 1) {
    transferError.value = 'Quantity must be at least 1.'
    return
  }
  savingTransfer.value = true
  try {
    await api.post(
      '/inventory/transfers',
      {
        fromWarehouseId: transferForm.fromWarehouseId,
        toWarehouseId: transferForm.toWarehouseId,
        items: [{ partId: transferForm.partId, quantity }],
      },
      { headers: { 'Idempotency-Key': crypto.randomUUID() } },
    )
    toasts.push({ tone: 'success', title: 'Transfer created in transit' })
    transferOpen.value = false
    void transfers.load()
  } catch (caught) {
    transferError.value = caught instanceof ApiClientError ? caught.message : 'The transfer was not created.'
  } finally {
    savingTransfer.value = false
  }
}

async function receiveTransfer(transfer: TransferRow): Promise<void> {
  try {
    await api.post(`/inventory/transfers/${transfer.id}/receive`, {}, { headers: { 'Idempotency-Key': crypto.randomUUID() } })
    toasts.push({ tone: 'success', title: 'Transfer received' })
    await transfers.load()
    await balances.load()
  } catch (caught) {
    toasts.push({ tone: 'danger', title: 'Could not receive transfer', message: caught instanceof ApiClientError ? caught.message : undefined })
  }
}

// ---- reservation -----------------------------------------------------------
const reservationOpen = ref(false)
const reservationForm = reactive({ warehouseId: '', partId: '', workOrderId: '', quantity: '1' })
const savingReservation = ref(false)
const reservationError = ref('')

function openReservation(): void {
  reservationForm.warehouseId = warehouseFilter.value || warehouses.rows.value[0]?.id || ''
  reservationForm.partId = ''
  reservationForm.workOrderId = ''
  reservationForm.quantity = '1'
  reservationError.value = ''
  reservationOpen.value = true
}

async function submitReservation(): Promise<void> {
  const quantity = Number(reservationForm.quantity)
  reservationError.value = ''
  if (!reservationForm.warehouseId || !reservationForm.partId || !reservationForm.workOrderId) {
    reservationError.value = 'Choose a warehouse, part and work order.'
    return
  }
  if (!Number.isInteger(quantity) || quantity < 1) {
    reservationError.value = 'Quantity must be at least 1.'
    return
  }
  savingReservation.value = true
  try {
    await api.post(
      '/inventory/reservations',
      {
        warehouseId: reservationForm.warehouseId,
        partId: reservationForm.partId,
        workOrderId: reservationForm.workOrderId,
        quantity,
      },
      { headers: { 'Idempotency-Key': crypto.randomUUID() } },
    )
    toasts.push({ tone: 'success', title: 'Stock reserved' })
    reservationOpen.value = false
    void reservations.load()
    void balances.load()
  } catch (caught) {
    reservationError.value = caught instanceof ApiClientError ? caught.message : 'The reservation was not created.'
  } finally {
    savingReservation.value = false
  }
}

async function releaseReservation(reservation: ReservationRow): Promise<void> {
  try {
    await api.post(`/inventory/reservations/${reservation.id}/release`, {})
    toasts.push({ tone: 'success', title: 'Reservation released' })
    await reservations.load()
    await balances.load()
  } catch (caught) {
    toasts.push({ tone: 'danger', title: 'Could not release', message: caught instanceof ApiClientError ? caught.message : undefined })
  }
}

const movementColumns = [
  { key: 'createdAt', label: 'When', width: '150px' },
  { key: 'type', label: 'Type', width: '120px' },
  { key: 'partId', label: 'Part' },
  { key: 'warehouseId', label: 'Warehouse', width: '190px' },
  { key: 'quantity', label: 'Qty', align: 'right' as const, width: '80px' },
  { key: 'balanceAfter', label: 'Balance', align: 'right' as const, width: '90px' },
]
</script>

<template>
  <div>
    <UiPageHeader
      title="Inventory"
      eyebrow="Resources"
      description="Stock on hand, the append-only ledger, reservations, transfers and reorder suggestions."
    >
      <template #actions>
        <UiButton v-if="auth.hasPermission('inventory:write')" variant="secondary" @click="openMovement('RECEIPT')">
          <Plus class="size-4" aria-hidden="true" /> Receive
        </UiButton>
        <UiButton v-if="auth.hasPermission('inventory:write')" @click="openMovement('ISSUE')">Issue stock</UiButton>
      </template>
    </UiPageHeader>

    <div class="mb-4 flex flex-wrap items-end gap-2">
      <div class="w-full max-w-xs">
        <UiSelect v-model="warehouseFilter" :options="warehouseOptions" placeholder="All warehouses" aria-label="Warehouse filter" />
      </div>
      <UiButton variant="quiet" size="sm" @click="reloadActive"><RefreshCw class="size-3.5" aria-hidden="true" /> Refresh</UiButton>
    </div>

    <UiTabs v-model="tab" :tabs="tabItems" aria-label="Inventory sections" />

    <div class="pt-4">
      <UiErrorState v-if="activeList.error.value" title="Could not load inventory" :request-id="activeList.error.value.requestId" @retry="activeList.load" />

      <template v-else-if="tab === 'stock'">
        <UiTable
          :columns="[
            { key: 'partId', label: 'Part' },
            { key: 'warehouseId', label: 'Warehouse', width: '200px' },
            { key: 'quantityOnHand', label: 'On hand', align: 'right', width: '100px' },
            { key: 'quantityReserved', label: 'Reserved', align: 'right', width: '100px' },
            { key: 'available', label: 'Available', align: 'right', width: '100px' },
            { key: 'updatedAt', label: 'Updated', width: '140px' },
          ]"
          :rows="balances.rows.value"
          :row-key="(row: InventoryBalanceRow) => row.id"
          :loading="balances.loading.value"
          caption="Inventory balances"
          empty-title="No stock records yet"
        >
          <template #cell-partId="{ row }">
            <span class="text-ink">{{ partMap.get(row.partId)?.name ?? row.partId.slice(0, 8) + '…' }}</span>
            <span class="ac-mono block text-[12.5px] text-muted">{{ partMap.get(row.partId)?.sku }}</span>
          </template>
          <template #cell-warehouseId="{ value }">
            <span class="text-[12.5px] text-ink-2">{{ warehouseMap.get(String(value))?.name ?? String(value).slice(0, 8) + '…' }}</span>
          </template>
          <template #cell-available="{ row }">
            <span class="ac-mono" :class="row.quantityOnHand - row.quantityReserved <= 0 ? 'text-danger-fg' : 'text-ink'">{{ row.quantityOnHand - row.quantityReserved }}</span>
          </template>
          <template #cell-updatedAt="{ value }"><span class="text-[12.5px] text-muted">{{ relativeTime(String(value)) }}</span></template>
        </UiTable>
        <UiPagination v-model:page="page" v-model:page-size="pageSize" :total="balances.meta.value.total" />
        <div class="mt-3 flex flex-wrap gap-2">
          <UiButton v-if="auth.hasPermission('inventory:write')" variant="secondary" size="sm" @click="openMovement('ADJUSTMENT')">Adjust</UiButton>
          <UiButton v-if="auth.hasPermission('inventory:write')" variant="secondary" size="sm" @click="openMovement('RETURN')">Return</UiButton>
        </div>
      </template>

      <template v-else-if="tab === 'ledger'">
        <UiTable
          :columns="movementColumns"
          :rows="movements.rows.value"
          :row-key="(row: InventoryMovementRow) => row.id"
          :loading="movements.loading.value"
          caption="Inventory ledger"
          empty-title="No movements yet"
        >
          <template #cell-createdAt="{ value }"><span class="text-[12.5px] text-muted">{{ formatDateTime(String(value), timezone) }}</span></template>
          <template #cell-type="{ value }"><UiStatusPill :tone="statusTone(String(value))">{{ statusLabel(String(value)) }}</UiStatusPill></template>
          <template #cell-partId="{ value }">
            <span class="text-[12.5px] text-ink">{{ partMap.get(String(value))?.name ?? String(value).slice(0, 8) + '…' }}</span>
          </template>
          <template #cell-warehouseId="{ value }"><span class="text-[12.5px] text-ink-2">{{ warehouseMap.get(String(value))?.name ?? '—' }}</span></template>
          <template #cell-quantity="{ value }"><span class="ac-mono" :class="Number(value) < 0 ? 'text-danger-fg' : 'text-success-fg'">{{ Number(value) > 0 ? '+' : '' }}{{ value }}</span></template>
          <template #cell-balanceAfter="{ value }"><span class="ac-mono">{{ value }}</span></template>
        </UiTable>
        <UiPagination v-model:page="page" v-model:page-size="pageSize" :total="movements.meta.value.total" />
      </template>

      <template v-else-if="tab === 'reservations'">
        <div class="mb-3 flex justify-end">
          <UiButton v-if="auth.hasPermission('inventory:reserve')" size="sm" @click="openReservation">Reserve stock</UiButton>
        </div>
        <UiTable
          :columns="[
            { key: 'partId', label: 'Part' },
            { key: 'warehouseId', label: 'Warehouse', width: '180px' },
            { key: 'workOrderId', label: 'Work order', width: '180px' },
            { key: 'quantity', label: 'Qty', align: 'right', width: '80px' },
            { key: 'status', label: 'Status', width: '130px' },
            { key: 'createdAt', label: 'Created', width: '140px' },
            { key: 'actions', label: '', width: '100px' },
          ]"
          :rows="reservations.rows.value"
          :row-key="(row: ReservationRow) => row.id"
          :loading="reservations.loading.value"
          caption="Stock reservations"
          empty-title="No reservations"
        >
          <template #cell-partId="{ value }"><span class="text-[12.5px] text-ink">{{ partMap.get(String(value))?.name ?? String(value).slice(0, 8) + '…' }}</span></template>
          <template #cell-warehouseId="{ value }"><span class="text-[12.5px] text-ink-2">{{ warehouseMap.get(String(value))?.name ?? '—' }}</span></template>
          <template #cell-workOrderId="{ value }"><span class="ac-mono text-[12.5px] text-ink-2">{{ orderMap.get(String(value))?.woNumber ?? String(value).slice(0, 8) + '…' }}</span></template>
          <template #cell-status="{ value }"><UiStatusPill :tone="statusTone(String(value))">{{ statusLabel(String(value)) }}</UiStatusPill></template>
          <template #cell-createdAt="{ value }"><span class="text-[12.5px] text-muted">{{ formatDateTime(String(value), timezone) }}</span></template>
          <template #cell-actions="{ row }">
            <UiButton v-if="row.status === 'ACTIVE' && auth.hasPermission('inventory:reserve')" variant="quiet" size="sm" @click="releaseReservation(row)">Release</UiButton>
          </template>
        </UiTable>
        <UiPagination v-model:page="page" v-model:page-size="pageSize" :total="reservations.meta.value.total" />
      </template>

      <template v-else-if="tab === 'transfers'">
        <div class="mb-3 flex justify-end">
          <UiButton v-if="auth.hasPermission('inventory:write')" size="sm" @click="openTransfer">New transfer</UiButton>
        </div>
        <UiTable
          :columns="[
            { key: 'fromWarehouseId', label: 'From', width: '200px' },
            { key: 'toWarehouseId', label: 'To', width: '200px' },
            { key: 'status', label: 'Status', width: '130px' },
            { key: 'createdAt', label: 'Created', width: '160px' },
            { key: 'actions', label: '', width: '110px' },
          ]"
          :rows="transfers.rows.value"
          :row-key="(row: TransferRow) => row.id"
          :loading="transfers.loading.value"
          caption="Inventory transfers"
          empty-title="No transfers"
        >
          <template #cell-fromWarehouseId="{ value }"><span class="text-[12.5px] text-ink">{{ warehouseMap.get(String(value))?.name ?? '—' }}</span></template>
          <template #cell-toWarehouseId="{ value }"><span class="text-[12.5px] text-ink">{{ warehouseMap.get(String(value))?.name ?? '—' }}</span></template>
          <template #cell-status="{ value }"><UiStatusPill :tone="statusTone(String(value))">{{ statusLabel(String(value)) }}</UiStatusPill></template>
          <template #cell-createdAt="{ value }"><span class="text-[12.5px] text-muted">{{ formatDateTime(String(value), timezone) }}</span></template>
          <template #cell-actions="{ row }">
            <UiButton v-if="row.status === 'IN_TRANSIT' && auth.hasPermission('inventory:write')" variant="secondary" size="sm" @click="receiveTransfer(row)">Receive</UiButton>
          </template>
        </UiTable>
        <UiPagination v-model:page="page" v-model:page-size="pageSize" :total="transfers.meta.value.total" />
      </template>

      <template v-else-if="tab === 'locations'">
        <UiApiGap v-if="!warehouseFilter" feature="Warehouse locations" message="Choose a warehouse to see its shelves and locations." />
        <UiApiGap v-else-if="locations.unavailable.value" feature="Warehouse locations" />
        <UiErrorState v-else-if="locations.error.value" title="Could not load locations" :request-id="locations.error.value.requestId" @retry="locations.load" />
        <UiTable
          v-else
          :columns="[{ key: 'code', label: 'Code', width: '150px' }, { key: 'name', label: 'Location' }]"
          :rows="locations.rows.value"
          :row-key="(row: WarehouseLocationRow) => row.id"
          :loading="locations.loading.value"
          caption="Warehouse locations"
          empty-title="No locations in this warehouse"
        />
      </template>

      <template v-else-if="tab === 'reorder'">
        <UiTable
          :columns="[
            { key: 'part', label: 'Part' },
            { key: 'warehouse', label: 'Warehouse', width: '180px' },
            { key: 'onHand', label: 'On hand', align: 'right', width: '90px' },
            { key: 'reorderPoint', label: 'Reorder at', align: 'right', width: '100px' },
            { key: 'suggestedQuantity', label: 'Suggest', align: 'right', width: '90px' },
          ]"
          :rows="reorder.rows.value"
          :row-key="(row: ReorderSuggestionRow) => row.part.id + row.warehouse.id"
          :loading="reorder.loading.value"
          caption="Reorder suggestions"
          empty-title="Nothing needs reordering"
        >
          <template #cell-part="{ row }"><span class="text-[12.5px] text-ink">{{ row.part.name }}</span><span class="ac-mono block text-[12.5px] text-muted">{{ row.part.sku }}</span></template>
          <template #cell-warehouse="{ row }"><span class="text-[12.5px] text-ink-2">{{ row.warehouse.name }}</span></template>
          <template #cell-onHand="{ value }"><span class="ac-mono">{{ value }}</span></template>
          <template #cell-reorderPoint="{ value }"><span class="ac-mono">{{ value }}</span></template>
          <template #cell-suggestedQuantity="{ value }"><span class="ac-mono text-warning-fg">{{ value }}</span></template>
        </UiTable>
      </template>
    </div>

    <UiDialog v-model:open="movementOpen" :title="`${statusLabel(movementType)} stock`" description="Every change is a ledger movement; balances are derived.">
      <div v-if="movementError" class="mb-3 rounded-[var(--ac-radius-sm)] border border-danger-line bg-danger-bg px-3 py-2 text-[12.5px] text-danger-fg" role="alert">{{ movementError }}</div>
      <div class="space-y-3">
        <UiField label="Warehouse" required><UiSelect v-model="movementForm.warehouseId" :options="warehouseOptions" placeholder="Choose a warehouse" /></UiField>
        <UiField label="Part" required><UiSelect v-model="movementForm.partId" :options="partOptions" placeholder="Choose a part" /></UiField>
        <div class="grid gap-3 sm:grid-cols-2">
          <UiField :label="movementType === 'ADJUSTMENT' ? 'Signed quantity' : 'Quantity'" required hint="Whole units; adjustment may be negative.">
            <UiInput v-model="movementForm.quantity" inputmode="numeric" />
          </UiField>
          <UiField label="Unit cost" optional><UiInput v-model="movementForm.unitCost" placeholder="0.00" /></UiField>
        </div>
        <UiField label="Note" :required="movementType === 'ADJUSTMENT'" :optional="movementType !== 'ADJUSTMENT'">
          <UiTextarea v-model="movementForm.note" :rows="2" />
        </UiField>
      </div>
      <template #footer>
        <UiButton variant="secondary" @click="movementOpen = false">Cancel</UiButton>
        <UiButton :loading="savingMovement" @click="submitMovement">Save movement</UiButton>
      </template>
    </UiDialog>

    <UiDialog v-model:open="transferOpen" title="New transfer" description="Creates an in-transit transfer; receive it to add stock at the destination.">
      <div v-if="transferError" class="mb-3 text-[12.5px] text-danger-fg" role="alert">{{ transferError }}</div>
      <div class="space-y-3">
        <UiField label="From warehouse" required><UiSelect v-model="transferForm.fromWarehouseId" :options="warehouseOptions" placeholder="From" /></UiField>
        <UiField label="To warehouse" required><UiSelect v-model="transferForm.toWarehouseId" :options="warehouseOptions" placeholder="To" /></UiField>
        <UiField label="Part" required><UiSelect v-model="transferForm.partId" :options="partOptions" placeholder="Choose a part" /></UiField>
        <UiField label="Quantity" required><UiInput v-model="transferForm.quantity" inputmode="numeric" /></UiField>
      </div>
      <template #footer>
        <UiButton variant="secondary" @click="transferOpen = false">Cancel</UiButton>
        <UiButton :loading="savingTransfer" @click="submitTransfer">Create transfer</UiButton>
      </template>
    </UiDialog>

    <UiDialog v-model:open="reservationOpen" title="Reserve stock" description="Reservations hold stock for a work order without removing it from hand.">
      <div v-if="reservationError" class="mb-3 text-[12.5px] text-danger-fg" role="alert">{{ reservationError }}</div>
      <div class="space-y-3">
        <UiField label="Warehouse" required><UiSelect v-model="reservationForm.warehouseId" :options="warehouseOptions" placeholder="Choose a warehouse" /></UiField>
        <UiField label="Part" required><UiSelect v-model="reservationForm.partId" :options="partOptions" placeholder="Choose a part" /></UiField>
        <UiField label="Work order" required><UiSelect v-model="reservationForm.workOrderId" :options="orderOptions" placeholder="Choose a work order" /></UiField>
        <UiField label="Quantity" required><UiInput v-model="reservationForm.quantity" inputmode="numeric" /></UiField>
      </div>
      <template #footer>
        <UiButton variant="secondary" @click="reservationOpen = false">Cancel</UiButton>
        <UiButton :loading="savingReservation" @click="submitReservation">Reserve</UiButton>
      </template>
    </UiDialog>
  </div>
</template>
