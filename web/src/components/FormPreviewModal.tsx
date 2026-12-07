import { useEffect, useState } from 'react';
import { Modal } from './Modal';
import { DownloadableForm, fetchFormPreview } from '../lib/formFiles';

interface Props {
  form: DownloadableForm;
  onClose: () => void;
}

/** Inline preview for PDF and image forms using an authenticated blob fetch. */
export function FormPreviewModal({ form, onClose }: Props) {
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    let objectUrl = '';
    fetchFormPreview(form)
      .then((nextUrl) => {
        objectUrl = nextUrl;
        if (active) setUrl(nextUrl);
        else URL.revokeObjectURL(nextUrl);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to preview this file');
      });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [form]);

  const isImage = ['JPG', 'JPEG', 'PNG'].includes(form.fileType.toUpperCase());

  return (
    <Modal title={`Preview: ${form.formName}`} onClose={onClose}>
      {error ? (
        <div className="alert alert-error">{error}</div>
      ) : !url ? (
        <div className="loading-box">
          <div className="spinner" />
        </div>
      ) : isImage ? (
        <img className="form-preview-image" src={url} alt={form.formName} />
      ) : (
        <iframe className="form-preview-frame" src={url} title={form.formName} />
      )}
    </Modal>
  );
}
