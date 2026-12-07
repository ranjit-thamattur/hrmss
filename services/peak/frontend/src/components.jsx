import { X } from 'lucide-react';
import { useEffect, useRef } from 'react';

export function Button({ children, primary, icon: Icon, className = '', ...props }) {
  return <button type="button" className={`pc-button ${primary ? 'pc-button--primary' : ''} ${className}`} {...props}>{Icon && <Icon size={16} />}{children}</button>;
}
export function Brand({ client, size = '' }) {
  return <span className={`pc-client-logo ${size}`} style={{ background: `${client.accent || '#4c665b'}16`, color: client.accent || '#4c665b' }}>{client.logo ? <img src={client.logo} alt="" /> : (client.code || 'PK').slice(0, 3)}</span>;
}
export function Field({ label, value, onChange, options, hint, required, className = '', ...props }) {
  return <label className={`pc-field ${className}`}><span>{label}{required && <em> *</em>}</span>{options ? <select value={value} onChange={event => onChange(event.target.value)}>{options.map(option => <option key={option}>{option}</option>)}</select> : <input {...props} required={required} value={value} onChange={event => onChange(event.target.value)} />}{hint && <small>{hint}</small>}</label>;
}
export function Status({ children }) {
  return <span className={`status status--${String(children).toLowerCase().replaceAll(' ', '-')}`}><i />{children}</span>;
}
export function Modal({ title, children, onClose, wide = false }) {
  const dialog = useRef(null);
  useEffect(() => {
    const previous = document.activeElement;
    dialog.current.showModal();
    return () => { dialog.current?.close(); previous?.focus?.(); };
  }, []);
  return <dialog ref={dialog} className={`dialog ${wide ? 'dialog--wide' : ''}`} onCancel={event => { event.preventDefault(); onClose(); }} onClick={event => { if (event.target === dialog.current) onClose(); }}><header><h2>{title}</h2><button className="icon-button" aria-label="Close dialog" onClick={onClose}><X size={18} /></button></header>{children}</dialog>;
}
