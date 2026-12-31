import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AlertCircle, HelpCircle, Pencil, Trash2, X } from 'lucide-react';

const DialogContext = createContext(null);

export function DialogProvider({ children }) {
  const [dialog, setDialog] = useState(null);
  const [inputValue, setInputValue] = useState('');
  const [validationError, setValidationError] = useState('');
  const inputRef = useRef(null);
  const resolverRef = useRef(null);

  const closeWith = useCallback((result) => {
    const resolve = resolverRef.current;
    resolverRef.current = null;
    setDialog(null);
    setInputValue('');
    setValidationError('');
    if (resolve) resolve(result);
  }, []);

  const openDialog = useCallback((config) => {
    return new Promise((resolve) => {
      if (resolverRef.current) {
        resolverRef.current(config.type === 'confirm' ? false : config.type === 'prompt' ? null : undefined);
      }
      resolverRef.current = resolve;
      setInputValue(config.defaultValue ?? '');
      setValidationError('');
      setDialog(config);
    });
  }, []);

  const showPrompt = useCallback(
    (options) => {
      const cfg = typeof options === 'string' ? { message: options } : options || {};
      return openDialog({
        type: 'prompt',
        title: cfg.title || 'Enter Value',
        message: cfg.message || '',
        placeholder: cfg.placeholder || '',
        defaultValue: cfg.defaultValue || '',
        confirmText: cfg.confirmText || 'Save',
        cancelText: cfg.cancelText || 'Cancel',
        required: cfg.required ?? true,
        inputLabel: cfg.inputLabel || '',
      });
    },
    [openDialog]
  );

  const showConfirm = useCallback(
    (options) => {
      const cfg = typeof options === 'string' ? { message: options } : options || {};
      return openDialog({
        type: 'confirm',
        title: cfg.title || 'Confirm Action',
        message: cfg.message || '',
        confirmText: cfg.confirmText || (cfg.danger ? 'Delete' : 'Confirm'),
        cancelText: cfg.cancelText || 'Cancel',
        danger: Boolean(cfg.danger),
      });
    },
    [openDialog]
  );

  const showAlert = useCallback(
    (options) => {
      const cfg = typeof options === 'string' ? { message: options } : options || {};
      return openDialog({
        type: 'alert',
        title: cfg.title || 'Notice',
        message: cfg.message || '',
        confirmText: cfg.confirmText || 'OK',
        tone: cfg.tone || 'info',
      });
    },
    [openDialog]
  );

  useEffect(() => {
    if (!dialog) return;
    if (dialog.type === 'prompt') {
      const id = requestAnimationFrame(() => inputRef.current?.focus());
      return () => cancelAnimationFrame(id);
    }
  }, [dialog]);

  useEffect(() => {
    if (!dialog) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeWith(dialog.type === 'confirm' ? false : dialog.type === 'prompt' ? null : undefined);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [dialog, closeWith]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!dialog) return;
    if (dialog.type === 'prompt') {
      const trimmed = inputValue.trim();
      if (dialog.required && !trimmed) {
        setValidationError('Please enter a value before continuing.');
        inputRef.current?.focus();
        return;
      }
      closeWith(trimmed);
    } else if (dialog.type === 'confirm') {
      closeWith(true);
    } else {
      closeWith(undefined);
    }
  };

  const handleCancel = () => {
    if (!dialog) return;
    closeWith(dialog.type === 'confirm' ? false : dialog.type === 'prompt' ? null : undefined);
  };

  const iconBg =
    dialog?.danger || dialog?.tone === 'error'
      ? '#fdeceb'
      : dialog?.type === 'prompt'
      ? '#eeeafd'
      : '#e8f0fd';
  const iconColor =
    dialog?.danger || dialog?.tone === 'error'
      ? '#dc2626'
      : dialog?.type === 'prompt'
      ? '#5b3fe0'
      : '#2563eb';

  return (
    <DialogContext.Provider value={{ prompt: showPrompt, confirm: showConfirm, alert: showAlert }}>
      {children}
      {dialog && (
        <div
          className="ac-dlg-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ac-dlg-title"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) handleCancel();
          }}
        >
          <form className="ac-dlg-card" onSubmit={handleSubmit}>
            <button
              type="button"
              className="ac-dlg-close"
              onClick={handleCancel}
              aria-label="Close dialog"
            >
              <X size={16} />
            </button>

            <div className="ac-dlg-head">
              <span className="ac-dlg-icon" style={{ background: iconBg, color: iconColor }}>
                {dialog.danger ? (
                  <Trash2 size={20} />
                ) : dialog.type === 'prompt' ? (
                  <Pencil size={20} />
                ) : dialog.type === 'alert' ? (
                  <AlertCircle size={20} />
                ) : (
                  <HelpCircle size={20} />
                )}
              </span>
              <div style={{ minWidth: 0, flex: 1, paddingRight: 24 }}>
                <h3 id="ac-dlg-title" className="ac-dlg-title">
                  {dialog.title}
                </h3>
                {dialog.message && <p className="ac-dlg-msg">{dialog.message}</p>}
              </div>
            </div>

            {dialog.type === 'prompt' && (
              <div className="ac-dlg-field">
                {dialog.inputLabel && <label className="ac-dlg-label">{dialog.inputLabel}</label>}
                <input
                  ref={inputRef}
                  type="text"
                  className="ac-dlg-input"
                  value={inputValue}
                  placeholder={dialog.placeholder}
                  onChange={(e) => {
                    setInputValue(e.target.value);
                    if (validationError) setValidationError('');
                  }}
                />
                {validationError && <p className="ac-dlg-err">{validationError}</p>}
              </div>
            )}

            <div className="ac-dlg-actions">
              {dialog.type !== 'alert' && (
                <button type="button" className="ac-dlg-btn ghost" onClick={handleCancel}>
                  {dialog.cancelText}
                </button>
              )}
              <button
                type="submit"
                className={`ac-dlg-btn ${dialog.danger ? 'danger' : 'primary'}`}
                autoFocus={dialog.type !== 'prompt'}
              >
                {dialog.confirmText}
              </button>
            </div>
          </form>
        </div>
      )}
    </DialogContext.Provider>
  );
}

export function useDialog() {
  const ctx = useContext(DialogContext);
  if (!ctx) {
    throw new Error('useDialog must be used inside DialogProvider');
  }
  return ctx;
}
