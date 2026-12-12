import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

interface QrCodeBoxProps {
  url: string;
}

export function QrCodeBox({ url }: QrCodeBoxProps) {
  const [dataUrl, setDataUrl] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(url, {
      width: 320,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#111111',
        light: '#FFFFFF',
      },
    })
      .then((src) => {
        if (!cancelled) setDataUrl(src);
      })
      .catch(() => {
        if (!cancelled) setDataUrl(null);
      });

    return () => {
      cancelled = true;
    };
  }, [url]);

  return (
    <div className="bg-cream-dim border-[3px] border-ink shadow-brutal-sm rounded-2xl p-3.5 flex flex-col items-center">
      <div className="w-full max-w-[230px] aspect-square bg-white border-[3px] border-ink rounded-xl p-2.5 flex items-center justify-center">
        {dataUrl ? (
          <img
            src={dataUrl}
            alt={`QR code untuk gabung ke ${url}`}
            className="w-full h-full object-contain"
          />
        ) : (
          <div className="text-sm font-extrabold text-muted">Memuat QR...</div>
        )}
      </div>
      <p className="text-xs sm:text-sm font-extrabold text-muted text-center mt-2.5 break-all leading-snug">
        Scan pakai kamera HP atau buka:{' '}
        <span className="block font-display text-base text-coral-ink mt-0.5">{url}</span>
      </p>
    </div>
  );
}
