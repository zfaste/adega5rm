"use client";

import { CloudOff } from "lucide-react";
import { Button, Empty } from "../../components/ui";

export default function PanelError({ reset }: { reset: () => void }) {
  return (
    <main className="mx-auto max-w-lg px-4 py-24">
      <Empty icon={CloudOff} title="Não foi possível carregar a adega">
        <p>Seus dados estão guardados. Confira a conexão e tente de novo.</p>
        <Button className="mt-4" onClick={() => { reset(); window.location.reload(); }}>Tentar de novo</Button>
      </Empty>
    </main>
  );
}
