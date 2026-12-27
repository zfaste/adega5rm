export type Role = "admin" | "operator" | "viewer";
export const ROLE_LABEL: Record<Role, string> = { admin: "Administrador", operator: "Operador", viewer: "Consulta" };

export type Wine = {
  id: string;
  name: string;
  vintage: number | null;
  wine_type: string | null;
  volume_ml: number | null;
  reference_price: number | null;
  unit_value: number | null;
  location: string;
  minimum_stock: number;
  current_stock: number;
  history_notes: string | null;
  image_url: string | null;
  image_path: string | null;
  archived_at: string | null;
};

export type MovementRecord = {
  id: string;
  wine_id: string;
  kind: "entrada" | "saida";
  quantity: number;
  note: string | null;
  guide_reference: string | null;
  occurred_at: string;
};

export type OrderFields = {
  order_number: string;
  order_year: number;
  request_date: string;
  requesting_unit: string;
  destination_unit: string;
  transport_unit: string;
  destination_ug: string;
  reference: string;
  observations: string;
  model: "one" | "two";
};
export type SupplyOrder = OrderFields & { movement_id: string };

export const SHIPMENT_STATUSES = ["Em tratativas", "Aguardando transporte", "Transporte confirmado", "Enviado", "Entregue", "Cancelado"] as const;
export type ShipmentStatus = (typeof SHIPMENT_STATUSES)[number];
export type ShipmentFields = {
  destination: string;
  contact: string;
  wine_quantity: number;
  spirit_quantity: number;
  status: ShipmentStatus;
  transport: string;
  notes: string;
};
export type Shipment = ShipmentFields & { id: string };
export type ShipmentUpdate = { id: string; shipment_id: string; occurred_on: string; description: string };

/** Marcas gravadas em guide_reference para distinguir movimentos internos de saídas reais. */
export const TRANSFER_PREFIX = "Transferência: ";
export const COUNT_REFERENCE = "Ajuste de conferência";
