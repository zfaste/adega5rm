"use client";

import { Camera, ImageUp, Loader2, Wine as WineIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button, buttonClass, cx, Modal } from "../../components/ui";
import { errorMessage } from "../../lib/api-client";
import { prepareBottlePhoto } from "../../lib/photo";

export function PhotoField({ current, onChange, onBusy }: { current: string | null; onChange: (photo: Blob) => void; onBusy: (busy: boolean) => void }) {
  const [preview, setPreview] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const [message, setMessage] = useState("");
  const [camera, setCamera] = useState<MediaStream | null>(null);
  const video = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (camera && video.current) video.current.srcObject = camera;
    return () => camera?.getTracks().forEach((track) => track.stop());
  }, [camera]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const use = async (source: Blob) => {
    setProcessing(true);
    onBusy(true);
    setMessage("Removendo o fundo. Na primeira foto pode demorar um pouco.");
    try {
      const { photo, cutout } = await prepareBottlePhoto(source);
      onChange(photo);
      setPreview(URL.createObjectURL(photo));
      setMessage(cutout ? "Foto pronta, com o fundo removido." : "Não deu para remover o fundo. A foto será salva como está.");
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setProcessing(false);
      onBusy(false);
    }
  };
  const openCamera = async () => {
    setMessage("");
    try {
      setCamera(await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false }));
    } catch {
      setMessage("Não foi possível abrir a câmera. Confira a permissão do navegador ou envie um arquivo.");
    }
  };
  const capture = () => {
    const source = video.current;
    if (!source?.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = source.videoWidth;
    canvas.height = source.videoHeight;
    canvas.getContext("2d")!.drawImage(source, 0, 0);
    canvas.toBlob((blob) => {
      setCamera(null);
      if (blob) void use(blob);
    }, "image/jpeg", 0.94);
  };

  const image = preview ?? current;
  return (
    <div className="flex items-center gap-4">
      <span className="flex h-28 w-20 shrink-0 items-center justify-center rounded-lg bg-muted">
        {processing ? <Loader2 className="size-6 animate-spin text-primary" aria-label="Preparando a foto" /> : image ? <img src={image} alt="Foto da garrafa" className="size-full object-contain p-1 mix-blend-multiply" /> : <WineIcon className="size-8 text-muted-foreground/50" aria-hidden />}
      </span>
      <div className="min-w-0 space-y-2">
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={openCamera} disabled={processing}>
            <Camera />
            Tirar foto
          </Button>
          <label className={cx(buttonClass("outline"), "cursor-pointer focus-within:ring-2 focus-within:ring-ring", processing && "pointer-events-none opacity-50")}>
            <ImageUp />
            Enviar arquivo
            <input type="file" accept="image/*" className="sr-only" disabled={processing} onChange={(event) => { const file = event.target.files?.[0]; if (file) void use(file); event.target.value = ""; }} />
          </label>
        </div>
        <p role="status" className="text-xs text-muted-foreground">{message || "O fundo é removido automaticamente."}</p>
      </div>
      {camera && (
        <Modal title="Foto da garrafa" description="Centralize a garrafa inteira dentro da silhueta." onClose={() => setCamera(null)} footer={<Button onClick={capture}><Camera />Capturar</Button>}>
          <div className="relative overflow-hidden rounded-xl bg-black">
            <video ref={video} autoPlay playsInline muted className="max-h-[60dvh] w-full object-contain" />
            <svg viewBox="0 0 120 280" aria-hidden className="pointer-events-none absolute inset-0 m-auto h-[90%] fill-none stroke-white/80 stroke-2 [stroke-dasharray:6_5]">
              <path d="M49 10h22v42c0 12 8 22 18 32 13 13 17 31 17 60v109c0 12-8 17-18 17H32c-10 0-18-5-18-17V144c0-29 4-47 17-60 10-10 18-20 18-32V10Z" />
            </svg>
          </div>
        </Modal>
      )}
    </div>
  );
}
