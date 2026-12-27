import { NextResponse, type NextRequest } from "next/server";
import { assertOrderNumberFree, fail, isUuid, parseOrder, saveOrder, withOperator } from "../../../lib/server";

export async function POST(request: NextRequest) {
  return withOperator(request, async (session) => {
    const data = await request.json().catch(() => ({}));
    if (!isUuid(data.movement_id)) return fail("Saída inválida.");
    const order = parseOrder(data);
    await assertOrderNumberFree(session, order, data.movement_id);
    const saved = await saveOrder(session, data.movement_id, order);
    return saved ? NextResponse.json({ order: saved }) : fail("Não foi possível salvar a ordem. Tente novamente.");
  });
}
