import { useEffect, useRef, type ReactNode } from 'react';
import { X, Minus, Plus } from 'lucide-react';
export function Modal({
  title,
  subtitle,
  children,
  onClose,
  wide = false,
  closable = true,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  onClose: () => void;
  wide?: boolean;
  closable?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={`modal ${wide ? 'wide' : ''}`}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      aria-label={title}
    >
      <header className="modal-head">
        <div>
          <h2>{title}</h2>
          {subtitle && <p>{subtitle}</p>}
        </div>
        {closable && <button className="icon-button" aria-label="Fermer" onClick={onClose}><X size={21} /></button>}
      </header>
      {children}
    </dialog>
  );
}
export function Counter({
  value,
  onChange,
  max = 20,
  min = 0,
  label,
}: {
  value: number;
  onChange: (n: number) => void;
  max?: number;
  min?: number;
  label: string;
}) {
  return (
    <div className="counter">
      <button
        type="button"
        aria-label={`Retirer ${label}`}
        disabled={value <= min}
        onClick={() => onChange(value - 1)}
      >
        <Minus size={14} />
      </button>
      <span>{value}</span>
      <button
        type="button"
        aria-label={`Ajouter ${label}`}
        disabled={value >= max}
        onClick={() => onChange(value + 1)}
      >
        <Plus size={14} />
      </button>
    </div>
  );
}
export function ErrorMessage({ error }: { error: string }) {
  return error ? (
    <div role="alert" className="error-message">
      {error}
    </div>
  ) : null;
}
