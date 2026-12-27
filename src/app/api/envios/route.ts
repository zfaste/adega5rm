import { NextResponse, type NextRequest } from "next/server";
import { fail, isUuid, parseShipment, text, withOperator } from "../../../lib/server";

export async function POST(request: NextRequest) {
  return withOperator(request, async (session) => {
    const data = await request.json().catch(() => ({}));
    const own = `institution_id=eq.${session.institutionId}`;
    if (data.action !== "create" && !isUuid(data.id)) return fail("Envio inválido.");

    let path = `shipment_followups?id=eq.${data.id}&deleted_at=is.null&${own}`;
    let method = "PATCH";
    let body: object;
    if (data.action === "create") {
      path = "shipment_followups";
      method = "POST";
      body = { ...parseShipment(data), institution_id: session.institutionId };
    } else if (data.action === "update") {
      body = parseShipment(data);
    } else if (data.action === "delete") {
      body = { deleted_at: new Date().toISOString() };
    } else if (data.action === "event") {
      const description = text(data.description);
      const date = text(data.occurred_on);
      if (!description || description.length > 3000 || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return fail("Informe a data e a descrição da tratativa.");
      path = "shipment_updates";
      method = "POST";
      body = { institution_id: session.institutionId, shipment_id: data.id, occurred_on: date, description };
    } else return fail("Solicitação inválida.");

    const response = await session.rest(path, { method, headers: { Prefer: "return=representation" }, body: JSON.stringify(body) });
    const [record] = response.ok ? await response.json() : [];
    return record ? NextResponse.json({ ok: true, record }) : fail("Não foi possível salvar. Confira as informações e tente novamente.");
  });
}
