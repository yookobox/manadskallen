import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

interface ImportDialogProps {
  open: boolean;
  fileName: string;
  entryCount: number;
  categoryCount: number;
  existingCount: number;
  onCancel: () => void;
  onMerge: () => void;
  onReplace: () => void;
}

export function ImportDialog({
  open,
  fileName,
  entryCount,
  categoryCount,
  existingCount,
  onCancel,
  onMerge,
  onReplace,
}: ImportDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (open && !dlg.open) dlg.showModal();
    if (!open && dlg.open) dlg.close();
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="import-dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        onCancel();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onCancel();
      }}
      className="m-auto w-[min(100%,28rem)] max-w-full p-0 bg-carta-light text-inchiostro border border-inchiostro rounded-sm overflow-hidden shadow-2xl max-sm:m-0 max-sm:mt-auto max-sm:w-full max-sm:border-x-0 max-sm:border-b-0 max-sm:border-t-2 max-sm:rounded-t-md max-sm:rounded-b-none"
    >
      <div className="flex flex-col">
        <div
          aria-hidden="true"
          className="sm:hidden flex justify-center pt-2.5 pb-1 shrink-0 bg-carta-light"
        >
          <span className="w-10 h-1 bg-seta rounded-full" />
        </div>

        <div className="flex items-start justify-between gap-4 border-b-2 border-inchiostro px-5 sm:px-6 pt-3 sm:pt-5 pb-3">
          <div className="min-w-0">
            <span className="block text-[10px] font-bold uppercase tracking-[0.12em] text-rosso-corsa">
              Säkerhetskopia
            </span>
            <h2
              id="import-dialog-title"
              className="font-editorial font-bold text-2xl text-inchiostro leading-tight mt-0.5"
            >
              Importera data
            </h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Avbryt"
            className="w-11 h-11 grid place-items-center border border-seta-strong rounded-sm text-inchiostro hover:bg-carta-classic transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 sm:px-6 py-5 space-y-4">
          <p className="text-sm text-inchiostro/90 leading-relaxed break-words">
            Filen <strong className="font-semibold text-inchiostro">{fileName}</strong> är redo att importeras.
          </p>

          <dl className="border-t border-b border-seta py-3 space-y-1.5 text-sm">
            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-grafite">Poster i filen</dt>
              <dd className="font-bold text-inchiostro tabular">{entryCount}</dd>
            </div>
            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-grafite">Egna kategorier i filen</dt>
              <dd className="font-bold text-inchiostro tabular">{categoryCount}</dd>
            </div>
            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-grafite">Nuvarande poster i webbläsaren</dt>
              <dd className="font-bold text-inchiostro tabular">{existingCount}</dd>
            </div>
          </dl>

          <p className="text-xs text-grafite leading-relaxed">
            <strong>Slå ihop</strong> behåller dina nuvarande poster och lägger till eller uppdaterar från filen.{' '}
            <strong>Ersätt allt</strong> byter ut all data i webbläsaren (du kan ångra direkt efteråt).
          </p>
        </div>

        <div
          className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2 px-5 sm:px-6 pt-3.5 border-t border-seta bg-carta-light"
          style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom, 0px))' }}
        >
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2.5 min-h-[46px] text-xs font-bold uppercase tracking-[0.08em] text-inchiostro border border-seta-strong hover:border-inchiostro rounded-sm transition-colors cursor-pointer"
          >
            Avbryt
          </button>
          <button
            type="button"
            onClick={onReplace}
            className="px-4 py-2.5 min-h-[46px] text-xs font-bold uppercase tracking-[0.08em] text-rosso-corsa border border-rosso-corsa/60 hover:bg-rosso-corsa/10 rounded-sm transition-colors cursor-pointer"
          >
            Ersätt allt
          </button>
          <button
            type="button"
            onClick={onMerge}
            className="px-5 py-2.5 min-h-[46px] text-xs font-bold uppercase tracking-[0.09em] bg-inchiostro hover:bg-rosso-btn text-carta-light rounded-sm transition-colors cursor-pointer"
          >
            Slå ihop
          </button>
        </div>
      </div>
    </dialog>
  );
}
