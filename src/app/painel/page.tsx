import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { groupMovements } from "../../lib/movements";
import { getSession } from "../../lib/server";
import { ACCESS_COOKIE } from "../../lib/session-cookies";
import type { MovementRecord, Shipment, ShipmentUpdate, SupplyOrder, Wine } from "../../lib/types";
import { Shell } from "./shell";

export default async function Painel() {
  const session = await getSession((await cookies()).get(ACCESS_COOKIE)?.value);
  if (!session) redirect("/?expirada=1");

  const own = `institution_id=eq.${session.institutionId}`;
  // Uma consulta que falha precisa virar erro: mostrar lista vazia faria parecer que o estoque zerou.
  const load = async <T,>(path: string): Promise<T[]> => {
    const response = await session.rest(path);
    if (!response.ok) throw new Error(`Falha ao carregar ${path.split("?")[0]}: ${response.status}`);
    return response.json();
  };
  const [allWines, movements, orders, shipments, updates] = await Promise.all([
    load<Wine>(`wines?select=id,name,vintage,wine_type,volume_ml,reference_price,unit_value,location,minimum_stock,current_stock,history_notes,image_url,image_path,archived_at&${own}&order=name.asc,vintage.asc`),
    load<MovementRecord>(`wine_movements?select=id,wine_id,kind,quantity,note,guide_reference,occurred_at&${own}&order=occurred_at.desc,id.asc`),
    load<SupplyOrder>(`supply_orders?select=movement_id,order_number,order_year,request_date,requesting_unit,destination_unit,transport_unit,destination_ug,reference,observations,model&${own}&order=updated_at.desc`),
    load<Shipment>(`shipment_followups?select=id,destination,contact,wine_quantity,spirit_quantity,status,transport,notes&deleted_at=is.null&${own}&order=created_at.desc`),
    load<ShipmentUpdate>(`shipment_updates?select=id,shipment_id,occurred_on,description&${own}&order=occurred_on.desc,created_at.desc`),
  ]);

  // Um cadastro novo nasce bloqueado; a primeira decisão de um administrador atualiza o updated_at.
  const blocked = session.role === "admin" ? await load<{ user_id: string; created_at: string; updated_at: string }>(`institution_members?select=user_id,created_at,updated_at&is_active=eq.false&${own}`) : [];

  return (
    <Shell
      userId={session.userId}
      pendingAccess={blocked.filter((member) => member.updated_at === member.created_at).map((member) => member.user_id)}
      role={session.role}
      wines={allWines.filter((wine) => !wine.archived_at)}
      entries={groupMovements(movements, allWines, orders)}
      orders={orders}
      shipments={shipments}
      shipmentUpdates={updates}
    />
  );
}
